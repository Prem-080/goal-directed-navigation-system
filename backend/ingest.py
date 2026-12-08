"""Extract source-ordered passages with locators preserved."""
import io
import re
from pathlib import Path

import pymupdf
from bs4 import BeautifulSoup
from docx import Document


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
                if item.style and item.style.name.startswith("Heading"):
                    heading = item.text
                else:
                    blocks.append((heading, item.text, f"Block {number}"))
            else:
                for row in item.rows:
                    blocks.append((heading, " | ".join(cell.text for cell in row.cells), f"Table {number}"))
    else:
        source = data.decode("utf-8-sig")
        if suffix in {".html", ".htm"}:
            soup = BeautifulSoup(source, "html.parser")
            for node in soup.select("script,style,nav,footer,iframe,noscript"):
                node.decompose()
            heading = "Opening"
            blocks = []
            for number, node in enumerate(soup.select("h1,h2,h3,h4,h5,h6,p,li,pre,td,blockquote"), 1):
                if re.fullmatch(r"h[1-6]", node.name):
                    heading = node.get_text(" ", strip=True)
                elif not node.select_one("p,li,pre,td,blockquote"):
                    blocks.append((heading, node.get_text(" ", strip=True), f"HTML block {number}"))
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
    for title, text, locator in blocks:
        words = text.split()
        for start in range(0, len(words), 105):
            passages.append({
                "id": str(len(passages) + 1), "title": title or "Opening",
                "content": " ".join(words[start:start + 105]), "sourceLocation": locator,
                "nodeType": "paragraph", "parentId": None, "level": 1,
                "children": [], "embedding": None,
            })
    if not passages:
        raise ValueError("No readable text was found. Scanned PDFs require OCR.")
    return passages
