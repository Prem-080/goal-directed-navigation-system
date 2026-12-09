"""Pretrained inference, document-scoped retrieval and grounded graph paths."""
from collections import Counter, defaultdict
from functools import lru_cache
import math
import re
from pathlib import Path

import networkx as nx
import numpy as np
from rank_bm25 import BM25Plus

MODEL_ID = "sentence-transformers/all-MiniLM-L6-v2"
STOP = set("the are was and for from you that this with what how when why into where can does should".split())


def tokens(text):
    return [word for word in re.findall(r"[^\W_]+", text.lower()) if len(word) > 1 and word not in STOP]


@lru_cache(maxsize=1)
def sentence_model():
    from onnxruntime import InferenceSession, SessionOptions
    from tokenizers import Tokenizer

    root = Path(__file__).resolve().parents[1] / "dist/models/minilm"
    tokenizer = Tokenizer.from_file(str(root / "tokenizer.json"))
    tokenizer.enable_truncation(max_length=256)
    tokenizer.enable_padding(pad_id=0, pad_token="[PAD]")
    options = SessionOptions()
    options.intra_op_num_threads = 2
    model = InferenceSession(str(root / "onnx/model_quantized.onnx"), options, providers=["CPUExecutionProvider"])
    return tokenizer, model


def embeddings(texts, progress=None):
    tokenizer, model = sentence_model()
    vectors = []
    for offset in range(0, len(texts), 16):
        batch = tokenizer.encode_batch(texts[offset:offset + 16])
        inputs = {"input_ids": [x.ids for x in batch], "attention_mask": [x.attention_mask for x in batch],
                  "token_type_ids": [x.type_ids for x in batch]}
        inputs = {item.name: np.asarray(inputs[item.name], dtype=np.int64) for item in model.get_inputs()}
        hidden = model.run(None, inputs)[0]
        mask = inputs["attention_mask"][..., None]
        pooled = (hidden * mask).sum(axis=1) / mask.sum(axis=1)
        vectors.extend((pooled / np.maximum(np.linalg.norm(pooled, axis=1, keepdims=True), 1e-12)).tolist())
        if progress:
            progress(len(vectors), len(texts))
    return vectors


@lru_cache(maxsize=1)
def entity_model():
    import spacy

    try:
        return spacy.load("en_core_web_sm")
    except OSError:
        return None


def concepts(rows):
    model = entity_model()
    if model is None:
        return [list(dict(Counter(tokens(row["content"])).most_common(6))) for row in rows]
    texts = (row["title"] + ". " + row["content"] for row in rows)
    return [list(dict.fromkeys(
        span.lemma_.lower() for span in [*doc.ents, *doc.noun_chunks]
        if 0 < len(tokens(span.lemma_)) <= 5
    ))[:10] for doc in model.pipe(texts, batch_size=24)]


def graph(rows, labels):
    network = nx.Graph()
    positions = defaultdict(list)
    for i, row in enumerate(rows):
        network.add_node(i, title=row["title"])
        if i:
            network.add_edge(i - 1, i, kind="source order", weight=1.25, concepts=[])
        for concept in labels[i]:
            positions[concept].append(i)
    for term, locations in sorted(positions.items(), key=lambda item: len(item[1])):
        if len(locations) > 40:
            continue
        for offset, left in enumerate(locations):
            for right in locations[offset + 1:offset + 6]:
                edge = network.get_edge_data(left, right, {})
                shared = [*edge.get("concepts", []), term]
                network.add_edge(left, right, kind="shared concept", weight=0.95 / len(shared), concepts=shared)
    return network


def passage_text(row):
    heading = row["title"] if row["title"] != "Opening" else ""
    return ". ".join(filter(None, [heading, *row.get("structure", []), row["content"]]))


def rank(rows, labels, query, mode, vectors=None, query_vector=None, current=None):
    query_terms = set(tokens(query))
    corpus = [tokens(passage_text(row)) for row in rows]
    lexical = BM25Plus(corpus).get_scores(list(query_terms)) if any(corpus) else np.zeros(len(rows))
    semantic = np.asarray(vectors) @ np.asarray(query_vector) if query_vector is not None else np.zeros(len(rows))
    network = graph(rows, labels) if mode == "hybrid" and current is not None else None
    exact = {index for index, _, _, _ in (numbered_results(rows, query) or [])} if mode != "semantic" else set()
    scores = []
    for i, row in enumerate(rows):
        overlap = query_terms.intersection(corpus[i])
        keyword = 1 - math.exp(-float(lexical[i]) / 6) if overlap else 0
        cosine = max(0., min(1., float(semantic[i])))
        shared = bool(network and network.has_edge(current, i) and network[current][i]["concepts"])
        if mode == "keyword":
            score = keyword
        elif mode == "semantic":
            score = cosine
        else:
            score = .78 * cosine + .17 * keyword + .05 * shared
        if i in exact:
            score = 1.0
            keyword = max(keyword, 1.0)
        if (mode == "keyword" and keyword > 0) or cosine >= .20 or (mode == "hybrid" and keyword > 0):
            scores.append((i, score, cosine, keyword))
    return sorted(scores, key=lambda result: (-result[1], result[0]))


def path_steps(network, rows, start, finish, path=None):
    if path is None:
        path = nx.shortest_path(network, start, finish)
    output = []
    for position, node in enumerate(path):
        reason = "Current passage"
        if position:
            edge = network[path[position - 1]][node]
            reason = "Shared concepts: " + ", ".join(edge["concepts"]) if edge["concepts"] else "Next source passage"
        output.append({"nodeId": rows[node]["id"], "title": rows[node]["title"],
                       "breadcrumb": [rows[node]["sourceLocation"]], "reason": reason})
    return output


REFERENCE = re.compile(
    r"^\s*(question|que|q|section|item|exercise|step|chapter|figure|table)\.?\s*"
    r"(?:no\.?\s*)?[:#]?\s*(\d+(?:\.\d+)*)(?:\s*\(([a-z])\)|([a-z]))?",
    re.I,
)


def numbered_results(rows, query):
    """Use explicit document labels as a ranking signal in lexical modes."""
    match = REFERENCE.match(query)
    if not match or query[match.end():].strip(" ?."):
        return None
    category, number, parenthesized, suffix = match.groups()
    category = category.lower()
    if category in {"q", "que"}:
        category = "question"
    subpart = parenthesized or suffix
    results = []
    for index, row in enumerate(rows):
        content = row["content"]
        cell, separator, rest = content.partition("|")
        labels = [REFERENCE.match(value) for value in [row["title"], cell.strip(), *row.get("structure", [])]]
        explicit = any(label and label[1].lower() == category and label[2] == number for label in labels)
        bare_table_label = (category in {"question", "item"} and separator
                            and cell.strip().rstrip(".)") == number
                            and row.get("sourceLocation", "").startswith("Table "))
        if not explicit and not bare_table_label:
            continue
        if subpart:
            same_subpart = any(label and label[2] == number and
                               (label[3] or label[4] or "").lower() == subpart.lower()
                               for label in labels)
            if not same_subpart and not re.match(r"\(?"+ subpart + r"\s*[).:]", rest.strip(), re.I):
                continue
        results.append((index, 1., 0., 1.))
    return results


def reading_paths(network, rows, start, finish):
    shortest = nx.shortest_path(network, start, finish)
    routes = [("Shortest route", path_steps(network, rows, start, finish, shortest))]
    # Penalize a jump across the document to favor nearby context.
    def background_cost(left, right, edge):
        distance = abs(left - right)
        return 1 if distance == 1 else distance * 1.35

    context_path = nx.shortest_path(network, start, finish, weight=background_cost)
    if context_path != shortest:
        routes.append(("More background", path_steps(network, rows, start, finish, context_path)))
    return routes
