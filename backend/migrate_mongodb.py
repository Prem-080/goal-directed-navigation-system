"""Copy retained SQLite documents to the configured MongoDB database."""
import os

from sqlalchemy import select
from sqlalchemy.orm import Session

from .storage import Document, MongoDB, SQLite, engine


def migrate():
    uri = os.getenv("MONGODB_URI")
    if not uri:
        raise SystemExit("Set MONGODB_URI before running this command.")
    source = SQLite()
    target = MongoDB(uri)
    source.start()
    try:
        target.start()
        with Session(engine) as session:
            ids = session.scalars(select(Document.id)).all()
        copied = 0
        for doc_id in ids:
            if target.db.documents.count_documents({"_id": doc_id}, limit=1):
                continue
            target.insert(source.get(doc_id, source=True))
            copied += 1
        print(f"Copied {copied} of {len(ids)} documents. Existing MongoDB documents were kept.")
    finally:
        target.close()
        source.close()


if __name__ == "__main__":
    migrate()
