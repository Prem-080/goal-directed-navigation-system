# Folio — Goal-Directed Semantic Navigation

Run `python run.py` (Python 3.8+) and open http://localhost:8000. The launcher joins the eight included model parts and verifies their SHA-256 before serving the application. For static hosting, run `python run.py --prepare-only` before publishing `dist/`. Use a modern browser supporting WebAssembly, module workers and IndexedDB. No API keys or build step are required.

Import selectable-text PDFs, saved HTML, Markdown or plain text. PDF.js extracts text with page references; HTML headings and Markdown headings define sections. Passage selections preserve surrounding context. The original PDF opens at the referenced page.

Keyword mode uses BM25. Semantic mode embeds titles, passages and queries with quantized all-MiniLM-L6-v2, mean pooling and L2 normalization. Guided mode combines cosine similarity, BM25 and shared-concept edges from the current passage. A bounded beam search ranks short routes using concept, adjacent-passage and direct goal edges. Related concepts are corpus-derived terms; prerequisite relations are not inferred. Reading history supports branching and back/forward navigation.

Documents, original PDFs and vectors reside in the current browser's IndexedDB. History resides in localStorage. Clearing site data removes the workspace. Scanned image-only PDFs require OCR before importing. On first semantic search, the browser loads the bundled model and WASM runtime from the same origin. No submitted document or query is sent to a model service.

## Bundled dependencies

- Xenova/all-MiniLM-L6-v2, quantized ONNX export of sentence-transformers/all-MiniLM-L6-v2 (Apache-2.0).
- Transformers.js 2.17.2 (Apache-2.0), ONNX Runtime Web (MIT).
- Mozilla PDF.js and its bundled font and character map resources, see dist/vendor/PDFJS-LICENSE.

Run the retrieval and navigation checks with `node --test tests/*.mjs`.
