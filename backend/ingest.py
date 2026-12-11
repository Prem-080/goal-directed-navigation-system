"""Extract source-ordered passages with locators preserved."""
import io
import re
from pathlib import Path

import pymupdf
from bs4 import BeautifulSoup
from docx import Document


_HTML_BLOCKS = "h1,h2,h3,h4,h5,h6,p,li,pre,td,blockquote"


def _reading_html(source):
    """Find article content and keep the original block IDs for saved citations."""
    soup = BeautifulSoup(source, "html.parser")
    for node in soup.select("head,script,style,nav,footer,iframe,noscript,object,embed,svg,math,template"):
        node.decompose()
    for node in soup.select("[data-source]"):
        del node["data-source"]
    for number, node in enumerate(soup.select(_HTML_BLOCKS), 1):
        node["data-source"] = f"HTML block {number}"

    root = soup
    for selector in (".mw-parser-output", "article", "main, [role=main]"):
        candidates = [node for node in soup.select(selector) if node.select_one(_HTML_BLOCKS)]
        if candidates:
            root = max(candidates, key=lambda node: len(node.get_text(" ", strip=True)))
            break

    title = soup.find("h1")
    if root is not soup and title and not root.find("h1"):
        root.insert(0, title.extract())

    for node in root.select(
        "aside,form,[hidden],[role=navigation],[role=banner],[role=search],"
        "#toc,.toc,.navbox,.vertical-navbox,.sidebar,.mw-editsection,"
        ".mw-indicators,.mw-jump-link,.hatnote,.shortdescription"
    ):
        if node.parent is not None:
            node.decompose()
    return root


def extract(name, data):
    suffix = Path(name).suffix.lower()
    if suffix == ".pdf":
        with pymupdf.open(stream=data, filetype="pdf") as pdf:
            blocks = [(f"Page {page.number + 1}", block[4], f"Page {page.number + 1}")
                      for page in pdf for block in page.get_text("blocks", sort=True)
                      if block[6] == 0]
    elif suffix == ".docx":
        blocks = []
        heading = "Opening"
        for number, item in enumerate(Document(io.BytesIO(data)).iter_inner_content(), 1):
            if hasattr(item, "paragraph_format"):
                if item.style and (item.style.name.startswith("Heading") or item.style.name == "Title"):
                    heading = item.text
                else:
                    blocks.append((heading, item.text, f"Block {number}"))
            else:
                headers = []
                for index, row in enumerate(item.rows, 1):
                    cells = [cell.text.strip() for cell in row.cells]
                    marked_header = bool(row._tr.xpath("./w:trPr/w:tblHeader"))
                    if marked_header:
                        headers = cells
                    fields = [f"{header}: {cell}" for header, cell in zip(headers, cells)
                              if header and cell and not marked_header]
                    blocks.append((heading, " | ".join(cells), f"Table {number}, row {index}", fields))
    else:
        source = data.decode("utf-8-sig")
        if suffix in {".html", ".htm"}:
            soup = _reading_html(source)
            heading = "Opening"
            blocks = []
            for node in soup.select(_HTML_BLOCKS):
                if re.fullmatch(r"h[1-6]", node.name):
                    heading = node.get_text(" ", strip=True)
                elif not node.select_one("p,li,pre,td,blockquote"):
                    fields = []
                    if node.name == "td" and (table := node.find_parent("table")):
                        header_row = table.select_one("thead tr") or table.find("tr")
                        headers = header_row.find_all("th", recursive=False) if header_row else []
                        cells = node.parent.find_all(["td", "th"], recursive=False)
                        column = next((i for i, cell in enumerate(cells) if cell is node), -1)
                        if 0 <= column < len(headers):
                            fields.append(headers[column].get_text(" ", strip=True))
                    blocks.append((heading, node.get_text(" ", strip=True), node["data-source"], fields))
            if not blocks:
                blocks = [(heading, soup.get_text(" ", strip=True), "HTML body")]
        elif suffix in {".md", ".markdown", ".txt"}:
            heading = "Opening"
            blocks = []
            for number, part in enumerate(re.split(r"\n\s*\n|\n(?=#{1,6} )", source), 1):
                match = re.match(r"^#{1,6} (.+?)(?:\n|$)", part)
                if match:
                    heading = match[1].strip()
                    part = part[match.end():]
                blocks.append((heading, part, f"Block {number}"))
        else:
            raise ValueError("Use PDF, DOCX, HTML, Markdown or plain text.")

    passages = []
    for title, text, locator, *metadata in blocks:
        fields = metadata[0] if metadata else []
        words = text.split()
        for start in range(0, len(words), 105):
            passages.append({
                "id": str(len(passages) + 1), "title": title or "Opening",
                "content": " ".join(words[start:start + 105]), "sourceLocation": locator,
                "structure": fields, "nodeType": "paragraph", "parentId": None, "level": 1,
                "children": [], "embedding": None,
            })
    if not passages:
        raise ValueError("No readable text was found. Scanned PDFs require OCR.")
    return passages


def source_preview(name, data):
    """Render the continuous source with anchors that match the index locators."""
    from html import escape

    suffix = Path(name).suffix.lower()
    if suffix == ".docx":
        def paragraph(item):
            content = []
            for run in item.runs:
                text = escape(run.text).replace("\n", "<br>")
                for enabled, tag in ((run.bold, "strong"), (run.italic, "em"), (run.underline, "u")):
                    if enabled:
                        text = f"<{tag}>{text}</{tag}>"
                content.append(text)
            style = item.style.name if item.style else ""
            heading = re.fullmatch(r"Heading ([1-6])", style)
            tag = f"h{heading[1]}" if heading else "h1" if style == "Title" else "p"
            return tag, "".join(content) or "&nbsp;"

        output = []
        for number, item in enumerate(Document(io.BytesIO(data)).iter_inner_content(), 1):
            if hasattr(item, "paragraph_format"):
                tag, content = paragraph(item)
                output.append(f'<{tag} data-source="Block {number}">{content}</{tag}>')
            else:
                rows = []
                for index, row in enumerate(item.rows, 1):
                    cells = []
                    visited = set()
                    for cell in row.cells:
                        if cell._tc in visited:
                            continue
                        visited.add(cell._tc)
                        span = cell._tc.grid_span
                        text = "".join(f"<{tag}>{value}</{tag}>" for tag, value in map(paragraph, cell.paragraphs))
                        cells.append(f'<td colspan="{span}">{text}</td>')
                    rows.append(f'<tr data-source="Table {number}, row {index}">{"".join(cells)}</tr>')
                output.append(f'<table data-source="Table {number}">{"".join(rows)}</table>')
        return "".join(output)

    source = data.decode("utf-8-sig")
    if suffix in {".html", ".htm"}:
        soup = _reading_html(source)
        allowed = set("main article section header div h1 h2 h3 h4 h5 h6 p ul ol li pre code table thead tbody tfoot tr td th caption blockquote strong em b i u br hr details summary figure figcaption span".split())
        for node in list(soup.find_all(True)):
            spans = {key: node[key] for key in ("rowspan", "colspan") if str(node.get(key, "")).isdigit()} if node.name in {"td", "th"} else {}
            if node.has_attr("data-source"):
                spans["data-source"] = node["data-source"]
            node.attrs = spans
            if node.name not in allowed:
                node.unwrap()

        return f'<main data-source="HTML body">{soup}</main>'

    output = []
    for index, part in enumerate(re.split(r"\n\s*\n|\n(?=#{1,6} )", source), 1):
        match = re.match(r"^(#{1,6}) (.+?)(?:\n|$)", part)
        if match:
            level = len(match[1])
            output.append(f"<h{level}>{escape(match[2])}</h{level}>")
            part = part[match.end():]
        output.append(f'<p data-source="Block {index}">{escape(part).replace(chr(10), "<br>")}</p>')
    return "".join(output)
