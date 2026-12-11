# Folio · Goal-Directed Semantic Navigation

Search inside a document, jump to its source passage, and follow a concept-linked reading path toward a stated goal. The React workspace is based on the in-document search prototype. Its backend implements the document, search, graph, navigation and evaluation workflows from the goal-directed prototype.

## Run the full project

Requires Python 3.10+ and Node.js 20+.

```sh
python -m venv .venv
# Windows PowerShell
.venv\Scripts\Activate.ps1
# macOS or Linux
# source .venv/bin/activate

python -m pip install -r backend/requirements.txt
python run.py --prepare-only
npm --prefix frontend ci
npm --prefix frontend run build
python -m uvicorn backend.main:app
```

development style run

```sh
npm --prefix frontend run dev
uvicorn backend.main:app --port 5000
```

Open http://127.0.0.1:8000. The backend serves the built React application and the API. To edit the React frontend with hot reload, keep FastAPI running and use `npm --prefix frontend run dev`. FastAPI's endpoint documentation is at http://127.0.0.1:8000/docs.

Optional entity extraction uses spaCy's English model. Install it with `python -m spacy download en_core_web_sm`. If it is absent, concept labels come from frequent terms in each passage.

## How navigation works

1. Import a selectable-text PDF, DOCX, saved HTML page, Markdown, or TXT file. Public HTML URLs can also be imported. Ingestion records page numbers or block positions and stores passages and typed graph links in SQLite. PDF source views open at the selected page. Other sources show the extracted passages with the active passage highlighted.
2. Choose Keyword for BM25+, Semantic for MiniLM cosine similarity, or Hybrid to combine semantic similarity, keyword match, and graph proximity to the current passage. The ranking score is a relative relevance score, not an estimated probability.
3. Give a reading goal to generate a weighted shortest path over document order and shared-concept links. Each step opens a source passage and explains the edge. Shared terms imply topical relatedness. Domain prerequisites require explicit source annotations and are not inferred.
4. Open **Passage graph and retrieval evaluation** on the search page. Select a passage to inspect its edges. Mark relevant passages and run a query to compare P@1, P@3, P@5, average precision, reciprocal rank and top-result accuracy. Average precision and reciprocal rank are per-query measurements. Aggregate results over a labelled query set to report MAP and MRR.

## Model training and inference

Folio uses the pretrained English `sentence-transformers/all-MiniLM-L6-v2` checkpoint. The original authors started with MiniLM-L6-H384-uncased and fine-tuned it on more than one billion paired texts. They computed cosine similarity between possible pairs in a batch and applied cross-entropy against the true pairings. The model card reports 100,000 training steps with AdamW, a batch size of 1,024, a learning rate of 2e-5 and up to 128 training tokens. [Upstream model card and training data](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2)

Folio performs inference only. Importing a file, typing a query or marking relevance does not update model weights. The CPU server runs the bundled quantized ONNX export through ONNX Runtime. It truncates at 256 wordpieces, mean-pools token outputs with the attention mask, and L2-normalizes each 384-dimensional embedding. It caches passage embeddings in SQLite and encodes each query at search time. `run.py --prepare-only` reconstructs the bundled ONNX file from the committed parts and verifies its SHA-256. [Quantized export](https://huggingface.co/Xenova/all-MiniLM-L6-v2)

## Hosting and limits

The private Sites deployment is the browser-only edition in `dist/`. It runs the same MiniLM checkpoint through Transformers.js and stores documents in browser IndexedDB. Sites serves that static deployment. The React and FastAPI edition requires a Python-capable host to run SQLite and ONNX Runtime on the server.

The full-stack database defaults to `backend/data/folio.db`. Uploaded PDFs and extracted passages persist there. Run on loopback for private local use. To serve multiple users, configure host access controls and per-user data isolation. Scanned PDFs need OCR before import. Public URLs must return HTML and can only use the standard HTTP/HTTPS ports.

## Checks

Run `npm --prefix frontend run build` for type-checking and the production frontend build. Run `node --test tests/*.mjs` for browser-edition retrieval checks.

## MongoDB and multiple PDF search

Set `MONGODB_URI` in the backend environment to use MongoDB. Set `MONGODB_DATABASE` if you need a database name other than `folio`. Keep the connection string in environment secrets. MongoDB stores document metadata and indexes, and GridFS stores the original files. If no URI is configured, the backend opens the existing SQLite database.

To copy a retained SQLite database, point `DATABASE_URL` at that database, set `MONGODB_URI`, and run `python -m backend.migrate_mongodb` before switching the service. This command leaves the SQLite file intact and skips IDs already in MongoDB. It can only copy a database that still exists.

The header link **Search multiple PDFs** opens the batch workspace. Choose PDFs or a ZIP containing up to 12 PDFs, then select which analyzed PDFs to search. A ZIP upload is limited to 20 MB, with up to 80 MB of total expanded PDF content. Each PDF is limited to 20 MB. The importer reads ZIP entries in memory and reports invalid PDFs individually.

Analysis runs in the background and reports extraction, concept discovery, index progress by passage count, and storage. The single-file reader preloads its source before navigation. The hosted deployment uses one backend process, so analysis jobs are tracked in that process and must be submitted again if the service restarts mid-job.

### Google sign-in

The welcome page is at `/welcome`. The workspace uses the private Sites access policy and can additionally require Google sign-in. Google authorization is for the existing shared library, so allowlist only accounts that may access the whole library.

Configure a Google OAuth Web application client with the workspace origin plus `/api/auth/google/callback` as its authorized redirect URI. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `FOLIO_GOOGLE_ALLOWED_EMAILS` in Render. Keep the existing `FOLIO_PROXY_KEY` secret. Set `FOLIO_PUBLIC_ORIGIN` if the workspace origin changes. Set `FOLIO_GOOGLE_AUTH=1` after the proxy supports the auth redirects and Folio session cookie. When enabled, protected API routes require an allowlisted Google session.
