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
FIELDS = ("id", "owner", "title", "url", "kind", "passages", "concepts", "edges", "vectors", "fingerprint", "upload_key")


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
    owner: Mapped[str | None] = mapped_column(String, index=True)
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


class User(Base):
    __tablename__ = "users"

    sub: Mapped[str] = mapped_column(String, primary_key=True)
    email: Mapped[str] = mapped_column(String)
    name: Mapped[str] = mapped_column(String)
    created_at: Mapped[str] = mapped_column(String)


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
            for name in ("owner", "fingerprint", "upload_key", "display_title"):
                if name not in columns:
                    connection.execute(text(f"ALTER TABLE documents ADD COLUMN {name} VARCHAR"))
            connection.execute(text("CREATE INDEX IF NOT EXISTS documents_owner ON documents(owner)"))
            connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS documents_upload_key ON documents(upload_key)"))
            connection.execute(text("CREATE INDEX IF NOT EXISTS documents_fingerprint ON documents(fingerprint)"))

    def upsert_google_user(self, sub, email, name, created_at):
        with Session(engine) as session, session.begin():
            user = session.get(User, sub)
            if user is None:
                session.add(User(sub=sub, email=email, name=name, created_at=created_at))
            else:
                user.email = email
                user.name = name

    def migrate_legacy_owner(self, owner_sub, owner_email):
        with Session(engine) as session, session.begin():
            session.execute(
                update(Document)
                .where((Document.owner.is_(None)) | (Document.owner == "") | (Document.owner == "local-workspace") | (Document.owner == owner_email))
                .values(owner=owner_sub)
            )
            target = session.get(WorkspaceSpaces, owner_sub)
            for legacy_key in (owner_email, "local-workspace"):
                if not legacy_key or legacy_key == owner_sub:
                    continue
                legacy = session.get(WorkspaceSpaces, legacy_key)
                if legacy is None:
                    continue
                if target is None:
                    session.add(WorkspaceSpaces(owner=owner_sub, revision=legacy.revision, spaces=legacy.spaces))
                    target = session.get(WorkspaceSpaces, owner_sub)
                else:
                    known = {space["id"] for space in target.spaces}
                    merged = list(target.spaces) + [space for space in legacy.spaces if space["id"] not in known]
                    if merged != target.spaces:
                        target.spaces = merged
                        target.revision += 1
                session.delete(legacy)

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
        key, digest, kind, owner = document.upload_key, document.fingerprint, document.kind, document.owner
        try:
            with Session(engine, expire_on_commit=False) as session, session.begin():
                session.add(document)
        except IntegrityError as error:
            if key and self.find_duplicate(digest, kind, owner=owner):
                raise DuplicateUpload from error
            raise

    def find_duplicate(self, digest, kind, owner=None):
        with Session(engine) as session, session.begin():
            query = select(Document.id).where(Document.fingerprint == digest)
            if owner is not None:
                query = query.where(Document.owner == owner)
            doc_id = session.scalar(query.order_by(Document.id).limit(1))
            if doc_id:
                return doc_id
            statement = select(Document.id, Document.url, Document.original).where(
                Document.kind == kind, Document.fingerprint.is_(None), Document.original.is_not(None))
            if owner is not None:
                statement = statement.where(Document.owner == owner)
            for doc_id, url, original in session.execute(statement.execution_options(yield_per=1)):
                candidate = fingerprint(kind, url, original)
                session.execute(update(Document).where(Document.id == doc_id).values(fingerprint=candidate))
                if candidate == digest:
                    return doc_id
        return None

    def delete(self, document_id, owner=None):
        with Session(engine) as session, session.begin():
            document = session.get(Document, document_id)
            if document and (owner is None or document.owner == owner):
                session.delete(document)

    def get(self, document_id, source=False, owner=None):
        from sqlalchemy.orm import defer

        with Session(engine) as session:
            options = [] if source else [defer(Document.original)]
            document = session.get(Document, document_id, options=options)
            if document and owner is not None and document.owner != owner:
                return None
            if document:
                session.expunge(document)
            return document

    def summaries(self, owner=None):
        with Session(engine) as session:
            query = select(Document.id, Document.title, Document.display_title, Document.url, Document.kind, Document.passages)
            if owner is not None:
                query = query.where(Document.owner == owner)
            rows = session.execute(query).all()
            return [{"id": row.id, "title": row.display_title or row.title, "url": row.url, "sourceType": row.kind,
                     "totalNodes": len(row.passages)} for row in rows]

    def rename(self, document_id, title, owner=None):
        with Session(engine) as session, session.begin():
            stmt = update(Document).where(Document.id == document_id)
            if owner is not None:
                stmt = stmt.where(Document.owner == owner)
            result = session.execute(stmt.values(display_title=title))
            return result.rowcount > 0

    def save_vectors(self, document_id, vectors, owner=None):
        with Session(engine) as session, session.begin():
            stmt = update(Document).where(Document.id == document_id)
            if owner is not None:
                stmt = stmt.where(Document.owner == owner)
            session.execute(stmt.values(vectors=vectors))


class MongoDB:
    def __init__(self, uri):
        from gridfs import GridFS
        from pymongo import MongoClient

        self.client = MongoClient(uri, serverSelectionTimeoutMS=6000, connectTimeoutMS=6000)
        self.db = self.client[os.getenv("MONGODB_DATABASE", "folio")]
        self.files = GridFS(self.db)

    def start(self):
        self.client.admin.command("ping")
        self.db.documents.create_index("owner")
        self.db.documents.create_index("upload_key", unique=True, sparse=True)
        self.db.documents.create_index("fingerprint")

    def upsert_google_user(self, sub, email, name, created_at):
        self.db.users.update_one(
            {"_id": sub},
            {"$set": {"email": email, "name": name}, "$setOnInsert": {"created_at": created_at}},
            upsert=True,
        )

    def migrate_legacy_owner(self, owner_sub, owner_email):
        self.db.documents.update_many(
            {"$or": [{"owner": {"$exists": False}}, {"owner": None}, {"owner": ""}, {"owner": "local-workspace"}, {"owner": owner_email}]},
            {"$set": {"owner": owner_sub}},
        )
        target = self.db.workspace_spaces.find_one({"_id": owner_sub})
        for legacy_key in (owner_email, "local-workspace"):
            if not legacy_key or legacy_key == owner_sub:
                continue
            legacy = self.db.workspace_spaces.find_one({"_id": legacy_key})
            if not legacy:
                continue
            if not target:
                self.db.workspace_spaces.insert_one({"_id": owner_sub, "revision": legacy["revision"], "spaces": legacy["spaces"]})
                target = self.db.workspace_spaces.find_one({"_id": owner_sub})
            else:
                known = {space["id"] for space in target["spaces"]}
                merged = list(target["spaces"]) + [space for space in legacy["spaces"] if space["id"] not in known]
                if merged != target["spaces"]:
                    self.db.workspace_spaces.update_one({"_id": owner_sub}, {"$set": {"spaces": merged}, "$inc": {"revision": 1}})
                    target["spaces"] = merged
            self.db.workspace_spaces.delete_one({"_id": legacy_key})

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

    def find_duplicate(self, digest, kind, owner=None):
        query = {"fingerprint": digest}
        if owner is not None:
            query["owner"] = owner
        record = self.db.documents.find_one(query, {"_id": 1}, sort=[("_id", 1)])
        if record:
            return record["_id"]
        legacy_query = {"kind": kind, "fingerprint": None, "hasSource": True}
        if owner is not None:
            legacy_query["owner"] = owner
        legacy = self.db.documents.find(legacy_query, {"url": 1})
        for record in legacy:
            doc_id = record["_id"]
            candidate = fingerprint(kind, record["url"], self.files.get(doc_id).read())
            self.db.documents.update_one({"_id": doc_id}, {"$set": {"fingerprint": candidate}})
            if candidate == digest:
                return doc_id
        return None

    def delete(self, document_id, owner=None):
        query = {"_id": document_id}
        if owner is not None:
            query["owner"] = owner
        res = self.db.documents.delete_one(query)
        if res.deleted_count:
            self.files.delete(document_id)

    def get(self, document_id, source=False, owner=None):
        query = {"_id": document_id}
        if owner is not None:
            query["owner"] = owner
        record = self.db.documents.find_one(query)
        if record is None:
            return None
        record["id"] = record.pop("_id")
        record["original"] = self.files.get(document_id).read() if source and record["hasSource"] else None
        return SimpleNamespace(**record)

    def summaries(self, owner=None):
        fields = {"title": 1, "display_title": 1, "url": 1, "kind": 1, "totalNodes": 1}
        query = {"owner": owner} if owner is not None else {}
        return [{"id": row["_id"], "title": row.get("display_title") or row["title"], "url": row["url"], "sourceType": row["kind"],
                 "totalNodes": row["totalNodes"]} for row in self.db.documents.find(query, fields)]

    def rename(self, document_id, title, owner=None):
        query = {"_id": document_id}
        if owner is not None:
            query["owner"] = owner
        result = self.db.documents.update_one(query, {"$set": {"display_title": title}})
        return result.matched_count > 0

    def save_vectors(self, document_id, vectors, owner=None):
        query = {"_id": document_id}
        if owner is not None:
            query["owner"] = owner
        self.db.documents.update_one(query, {"$set": {"vectors": vectors}})


def open_storage():
    uri = os.getenv("MONGODB_URI")
    return MongoDB(uri) if uri else SQLite()
