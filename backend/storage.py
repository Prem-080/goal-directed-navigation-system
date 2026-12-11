"""Document persistence. MongoDB stores original files in GridFS."""
from hashlib import sha256
import os
from pathlib import Path
from types import SimpleNamespace

from sqlalchemy import JSON, Integer, LargeBinary, String, create_engine, inspect, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column

DATA = Path(__file__).resolve().parent / "data"
engine = create_engine(os.getenv("DATABASE_URL", f"sqlite:///{DATA / 'folio.db'}"))
FIELDS = ("id", "title", "url", "kind", "passages", "concepts", "edges", "vectors", "fingerprint", "upload_key")


def fingerprint(kind, url, original):
    namespace = url if kind == "web" else kind
    digest = sha256()
    digest.update(namespace.encode())
    digest.update(b"\0")
    digest.update(original)
    return digest.hexdigest()


class DuplicateUpload(Exception):
    pass


class Base(DeclarativeBase):
    pass


class Document(Base):
    __tablename__ = "documents"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    title: Mapped[str]
    display_title: Mapped[str | None]
    url: Mapped[str]
    kind: Mapped[str]
    passages: Mapped[list] = mapped_column(JSON)
    concepts: Mapped[list] = mapped_column(JSON)
    edges: Mapped[list] = mapped_column(JSON)
    vectors: Mapped[dict | list | None] = mapped_column(JSON(none_as_null=True))
    original: Mapped[bytes | None] = mapped_column(LargeBinary)
    fingerprint: Mapped[str | None] = mapped_column(String)
    upload_key: Mapped[str | None] = mapped_column(String)


class WorkspaceSpaces(Base):
    __tablename__ = "workspace_spaces"

    owner: Mapped[str] = mapped_column(String, primary_key=True)
    revision: Mapped[int] = mapped_column(Integer)
    spaces: Mapped[list] = mapped_column(JSON)


class SQLite:
    def start(self):
        DATA.mkdir(exist_ok=True)
        Base.metadata.create_all(engine)
        with engine.begin() as connection:
            columns = {column["name"] for column in inspect(connection).get_columns("documents")}
            for name in ("fingerprint", "upload_key", "display_title"):
                if name not in columns:
                    connection.execute(text(f"ALTER TABLE documents ADD COLUMN {name} VARCHAR"))
            connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS documents_upload_key ON documents(upload_key)"))
            connection.execute(text("CREATE INDEX IF NOT EXISTS documents_fingerprint ON documents(fingerprint)"))

    def get_spaces(self, owner):
        with Session(engine) as session:
            row = session.get(WorkspaceSpaces, owner)
            return (row.revision, row.spaces) if row else (0, [])

    def save_spaces(self, owner, revision, spaces):
        try:
            with Session(engine) as session, session.begin():
                if revision == 0:
                    session.add(WorkspaceSpaces(owner=owner, revision=1, spaces=spaces))
                    return True
                result = session.execute(update(WorkspaceSpaces).where(
                    WorkspaceSpaces.owner == owner, WorkspaceSpaces.revision == revision,
                ).values(revision=revision + 1, spaces=spaces))
                return result.rowcount == 1
        except IntegrityError:
            if revision == 0 and self.get_spaces(owner)[0] != 0:
                return False
            raise

    def close(self):
        engine.dispose()

    def insert(self, document):
        key, digest, kind = document.upload_key, document.fingerprint, document.kind
        try:
            with Session(engine, expire_on_commit=False) as session, session.begin():
                session.add(document)
        except IntegrityError as error:
            if key and self.find_duplicate(digest, kind):
                raise DuplicateUpload from error
            raise

    def find_duplicate(self, digest, kind):
        with Session(engine) as session, session.begin():
            doc_id = session.scalar(select(Document.id).where(Document.fingerprint == digest).order_by(Document.id).limit(1))
            if doc_id:
                return doc_id
            statement = select(Document.id, Document.url, Document.original).where(
                Document.kind == kind, Document.fingerprint.is_(None), Document.original.is_not(None))
            for doc_id, url, original in session.execute(statement.execution_options(yield_per=1)):
                candidate = fingerprint(kind, url, original)
                session.execute(update(Document).where(Document.id == doc_id).values(fingerprint=candidate))
                if candidate == digest:
                    return doc_id
        return None

    def delete(self, document_id):
        with Session(engine) as session, session.begin():
            document = session.get(Document, document_id)
            if document:
                session.delete(document)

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
            rows = session.execute(select(Document.id, Document.title, Document.display_title, Document.url,
                                          Document.kind, Document.passages)).all()
            return [{"id": row.id, "title": row.display_title or row.title, "url": row.url, "sourceType": row.kind,
                     "totalNodes": len(row.passages)} for row in rows]

    def rename(self, document_id, title):
        with Session(engine) as session, session.begin():
            result = session.execute(update(Document).where(Document.id == document_id).values(display_title=title))
            return result.rowcount > 0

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
        self.db.documents.create_index("upload_key", unique=True, sparse=True)
        self.db.documents.create_index("fingerprint")

    def get_spaces(self, owner):
        row = self.db.workspace_spaces.find_one({"_id": owner})
        return (row["revision"], row["spaces"]) if row else (0, [])

    def save_spaces(self, owner, revision, spaces):
        from pymongo.errors import DuplicateKeyError

        if revision == 0:
            try:
                self.db.workspace_spaces.insert_one({"_id": owner, "revision": 1, "spaces": spaces})
                return True
            except DuplicateKeyError:
                return False
        result = self.db.workspace_spaces.update_one(
            {"_id": owner, "revision": revision},
            {"$set": {"spaces": spaces}, "$inc": {"revision": 1}},
        )
        return result.matched_count == 1

    def close(self):
        self.client.close()

    def insert(self, document):
        from pymongo.errors import DuplicateKeyError

        record = {field: getattr(document, field) for field in FIELDS if field != "id"}
        if record.get("upload_key") is None:
            record.pop("upload_key", None)
        record.update(_id=document.id, totalNodes=len(document.passages), hasSource=bool(document.original))
        if document.original:
            self.files.put(document.original, _id=document.id, filename=document.title)
        try:
            self.db.documents.insert_one(record)
        except Exception as error:
            if document.original:
                self.files.delete(document.id)
            if isinstance(error, DuplicateKeyError) and document.upload_key:
                raise DuplicateUpload from error
            raise

    def find_duplicate(self, digest, kind):
        record = self.db.documents.find_one({"fingerprint": digest}, {"_id": 1}, sort=[("_id", 1)])
        if record:
            return record["_id"]
        legacy = self.db.documents.find({"kind": kind, "fingerprint": None, "hasSource": True}, {"url": 1})
        for record in legacy:
            doc_id = record["_id"]
            candidate = fingerprint(kind, record["url"], self.files.get(doc_id).read())
            self.db.documents.update_one({"_id": doc_id}, {"$set": {"fingerprint": candidate}})
            if candidate == digest:
                return doc_id
        return None

    def delete(self, document_id):
        self.db.documents.delete_one({"_id": document_id})
        self.files.delete(document_id)

    def get(self, document_id, source=False):
        record = self.db.documents.find_one({"_id": document_id})
        if record is None:
            return None
        record["id"] = record.pop("_id")
        record["original"] = self.files.get(document_id).read() if source and record["hasSource"] else None
        return SimpleNamespace(**record)

    def summaries(self):
        fields = {"title": 1, "display_title": 1, "url": 1, "kind": 1, "totalNodes": 1}
        return [{"id": row["_id"], "title": row.get("display_title") or row["title"], "url": row["url"], "sourceType": row["kind"],
                 "totalNodes": row["totalNodes"]} for row in self.db.documents.find({}, fields)]

    def rename(self, document_id, title):
        result = self.db.documents.update_one({"_id": document_id}, {"$set": {"display_title": title}})
        return result.matched_count > 0

    def save_vectors(self, document_id, vectors):
        self.db.documents.update_one({"_id": document_id}, {"$set": {"vectors": vectors}})


def open_storage():
    uri = os.getenv("MONGODB_URI")
    return MongoDB(uri) if uri else SQLite()
