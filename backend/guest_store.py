"""In-memory ephemeral storage for guest sessions. Never persists to disk or database."""
from threading import Lock
from time import monotonic
from types import SimpleNamespace

from .storage import DuplicateUpload, fingerprint

GUEST_SESSION_TTL_SECONDS = 2 * 60 * 60  # 2 hours
GUEST_MAX_DOCS_PER_SESSION = 10
GUEST_MAX_BYTES_PER_SESSION = 50 * 1024 * 1024  # 50 MB
GUEST_MAX_SESSIONS = 200


class GuestLimitError(Exception):
    """Raised when a guest session exceeds resource limits."""


class _GuestSession:
    def __init__(self, session_id: str, now: float):
        self.session_id = session_id
        self.created_at = now
        self.last_accessed = now
        self.documents: dict[str, SimpleNamespace] = {}
        self.total_bytes = 0
        self.spaces_revision = 0
        self.spaces: list = []


class GuestStore:
    """Thread-safe, in-memory-only store for temporary guest documents and spaces."""

    def __init__(
        self,
        ttl_seconds: float = GUEST_SESSION_TTL_SECONDS,
        max_docs: int = GUEST_MAX_DOCS_PER_SESSION,
        max_bytes: int = GUEST_MAX_BYTES_PER_SESSION,
        max_sessions: int = GUEST_MAX_SESSIONS,
    ):
        self.ttl_seconds = ttl_seconds
        self.max_docs = max_docs
        self.max_bytes = max_bytes
        self.max_sessions = max_sessions
        self._lock = Lock()
        self._sessions: dict[str, _GuestSession] = {}

    def _purge_expired(self, now: float):
        expired = [sid for sid, sess in self._sessions.items() if now - sess.last_accessed > self.ttl_seconds]
        for sid in expired:
            del self._sessions[sid]

    def _get_or_create(self, session_id: str) -> _GuestSession:
        now = monotonic()
        self._purge_expired(now)
        sess = self._sessions.get(session_id)
        if sess is None:
            if len(self._sessions) >= self.max_sessions:
                oldest_sid = min(self._sessions, key=lambda sid: self._sessions[sid].last_accessed)
                del self._sessions[oldest_sid]
            sess = _GuestSession(session_id, now)
            self._sessions[session_id] = sess
        else:
            sess.last_accessed = now
        return sess

    def reset_session(self, session_id: str):
        with self._lock:
            self._sessions.pop(session_id, None)

    def session_count(self) -> int:
        with self._lock:
            self._purge_expired(monotonic())
            return len(self._sessions)

    def get_spaces(self, session_id: str):
        with self._lock:
            sess = self._get_or_create(session_id)
            return sess.spaces_revision, list(sess.spaces)

    def save_spaces(self, session_id: str, revision: int, spaces: list) -> bool:
        with self._lock:
            sess = self._get_or_create(session_id)
            if sess.spaces_revision != revision:
                return False
            sess.spaces_revision += 1
            sess.spaces = list(spaces)
            return True

    def insert(self, document):
        session_id = document.owner
        with self._lock:
            sess = self._get_or_create(session_id)
            if document.fingerprint:
                for existing in sess.documents.values():
                    if existing.fingerprint == document.fingerprint and existing.kind == document.kind:
                        raise DuplicateUpload()
            if len(sess.documents) >= self.max_docs:
                raise GuestLimitError(f"Guest sessions can store up to {self.max_docs} documents.")
            doc_bytes = len(document.original) if document.original else 0
            if sess.total_bytes + doc_bytes > self.max_bytes:
                raise GuestLimitError("Guest session storage limit reached (50 MB).")
            record = SimpleNamespace(
                id=document.id,
                owner=session_id,
                title=document.title,
                display_title=getattr(document, "display_title", None),
                url=document.url,
                kind=document.kind,
                passages=document.passages,
                concepts=document.concepts,
                edges=document.edges,
                vectors=document.vectors,
                original=document.original,
                fingerprint=document.fingerprint,
                upload_key=document.upload_key,
            )
            sess.documents[record.id] = record
            sess.total_bytes += doc_bytes

    def find_duplicate(self, digest: str, kind: str, owner: str | None = None):
        with self._lock:
            sess = self._get_or_create(owner or "")
            for doc in sess.documents.values():
                if doc.fingerprint == digest and doc.kind == kind:
                    return doc.id
                if doc.kind == kind and not doc.fingerprint and doc.original is not None:
                    if fingerprint(kind, doc.url, doc.original) == digest:
                        return doc.id
            return None

    def delete(self, document_id: str, owner: str | None = None):
        with self._lock:
            sess = self._get_or_create(owner or "")
            doc = sess.documents.pop(document_id, None)
            if doc and doc.original:
                sess.total_bytes = max(0, sess.total_bytes - len(doc.original))

    def get(self, document_id: str, source: bool = False, owner: str | None = None):
        with self._lock:
            sess = self._get_or_create(owner or "")
            doc = sess.documents.get(document_id)
            if doc is None:
                return None
            if source:
                return doc
            return SimpleNamespace(
                id=doc.id,
                owner=doc.owner,
                title=doc.title,
                display_title=doc.display_title,
                url=doc.url,
                kind=doc.kind,
                passages=doc.passages,
                concepts=doc.concepts,
                edges=doc.edges,
                vectors=doc.vectors,
                original=None,
                fingerprint=doc.fingerprint,
                upload_key=doc.upload_key,
            )

    def summaries(self, owner: str | None = None):
        with self._lock:
            sess = self._get_or_create(owner or "")
            return [
                {
                    "id": doc.id,
                    "title": doc.display_title or doc.title,
                    "url": doc.url,
                    "sourceType": doc.kind,
                    "totalNodes": len(doc.passages),
                }
                for doc in sess.documents.values()
            ]

    def rename(self, document_id: str, title: str, owner: str | None = None) -> bool:
        with self._lock:
            sess = self._get_or_create(owner or "")
            doc = sess.documents.get(document_id)
            if doc is None:
                return False
            doc.display_title = title
            return True

    def save_vectors(self, document_id: str, vectors, owner: str | None = None):
        with self._lock:
            sess = self._get_or_create(owner or "")
            doc = sess.documents.get(document_id)
            if doc is not None:
                doc.vectors = vectors
