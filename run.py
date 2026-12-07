"""Restore the bundled MiniLM model and serve Folio on localhost."""
from functools import partial
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import NamedTemporaryFile
import sys

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
MODEL = DIST / "models/minilm/onnx/model_quantized.onnx"
EXPECTED = "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1"


def restore():
    if MODEL.exists() and sha256(MODEL.read_bytes()).hexdigest() == EXPECTED:
        return
    MODEL.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=MODEL.parent, delete=False) as output:
        temp = Path(output.name)
    try:
        digest = sha256()
        with temp.open("wb") as output:
            for number in range(8):
                part = (ROOT / "assets/model" / f"part-{number}").read_bytes()
                output.write(part)
                digest.update(part)
        if digest.hexdigest() != EXPECTED:
            raise ValueError("Model parts failed SHA-256 verification.")
        temp.replace(MODEL)
    finally:
        temp.unlink(missing_ok=True)


if __name__ == "__main__":
    from zipfile import ZipFile
    archive = ROOT / 'assets/pdf-data.zip'
    if sha256(archive.read_bytes()).hexdigest() != '977838dae3a7f9ed0e6aca1b765447818d2cb2230cd25e1c3c9c604411d43b9a':
        raise ValueError('PDF resources failed verification.')
    with ZipFile(archive) as resources:
        resources.extractall(DIST / 'vendor')
    restore()
    if "--prepare-only" not in sys.argv:
        handler = partial(SimpleHTTPRequestHandler, directory=str(DIST))
        with ThreadingHTTPServer(("127.0.0.1", 8000), handler) as server:
            print("Open http://localhost:8000", flush=True)
            server.serve_forever()
