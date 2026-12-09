"""Document persistence. MongoDB stores original files in GridFS."""
import os
from pathlib import Path
from types import SimpleNamespace

from sqlalchemy import JSON, LargeBinary, String, create_engine, select, update
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column

DATA = Path(__file__).resolve().parent / "data"
engine = create_engine(os.getenv("DATABASE_URL", f"sqlite:///{DATA / 'folio.db'}"))
FIELDS = ("id", "title", "url", "kind", "passages", "concepts", "edges", "vectors")


class Base(DeclarativeBase):
    pass


class Document(Base):
    __tablename__ = "documents"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    title: Mapped[str]
    url: Mapped[str]
    kind: Mapped[str]
    passages: Mapped[list] = mapped_column(JSON)
    concepts: Mapped[list] = mapped_column(JSON)
    edges: Mapped[list] = mapped_column(JSON)
    vectors: Mapped[dict | list | None] = mapped_column(JSON(none_as_null=True))
    original: Mapped[bytes | None] = mapped_column(LargeBinary)


class SQLite:
    def start(self):
        DATA.mkdir(exist_ok=True)
        Base.metadata.create_all(engine)

    def close(self):
        engine.dispose()

    def insert(self, document):
        with Session(engine, expire_on_commit=False) as session, session.begin():
            session.add(document)

    def get(self, document_id, source=False):
        from sqlalchemy.orm import defer

        with Session(engine) as session:
            options = [] if source else [defer(Document.original)]
            document = session.get(Document, document_id, options=options)
            if document:
                session.expunge(document)
            return document

    def summaries(self):
        with Session(engine) as session:
            rows = session.execute(select(Document.id, Document.title, Document.url,
                                          Document.kind, Document.passages)).all()
            return [{"id": row.id, "title": row.title, "url": row.url, "sourceType": row.kind,
                     "totalNodes": len(row.passages)} for row in rows]

    def save_vectors(self, document_id, vectors):
        with Session(engine) as session, session.begin():
            session.execute(update(Document).where(Document.id == document_id).values(vectors=vectors))


class MongoDB:
    def __init__(self, uri):
        from gridfs import GridFS
        from pymongo import MongoClient

        self.client = MongoClient(uri, serverSelectionTimeoutMS=6000, connectTimeoutMS=6000)
        self.db = self.client[os.getenv("MONGODB_DATABASE", "folio")]
        self.files = GridFS(self.db)

    def start(self):
        self.client.admin.command("ping")

    def close(self):
        self.client.close()

    def insert(self, document):
        record = {field: getattr(document, field) for field in FIELDS if field != "id"}
        record.update(_id=document.id, totalNodes=len(document.passages), hasSource=bool(document.original))
        if document.original:
            self.files.put(document.original, _id=document.id, filename=document.title)
        try:
            self.db.documents.insert_one(record)
        except Exception:
            if document.original:
                self.files.delete(document.id)
            raise

    def get(self, document_id, source=False):
        record = self.db.documents.find_one({"_id": document_id})
        if record is None:
            return None
        record["id"] = record.pop("_id")
        record["original"] = self.files.get(document_id).read() if source and record["hasSource"] else None
        return SimpleNamespace(**record)

    def summaries(self):
        fields = {"title": 1, "url": 1, "kind": 1, "totalNodes": 1}
        return [{"id": row["_id"], "title": row["title"], "url": row["url"], "sourceType": row["kind"],
                 "totalNodes": row["totalNodes"]} for row in self.db.documents.find({}, fields)]

    def save_vectors(self, document_id, vectors):
        self.db.documents.update_one({"_id": document_id}, {"$set": {"vectors": vectors}})


def open_storage():
    uri = os.getenv("MONGODB_URI")
    return MongoDB(uri) if uri else SQLite()
