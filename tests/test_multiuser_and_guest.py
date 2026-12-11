import os
import tempfile
import unittest
from pathlib import Path

# Configure isolated SQLite DB and Google Auth env before importing backend
_TMP_DIR = tempfile.TemporaryDirectory()
_DB_PATH = Path(_TMP_DIR.name) / "test_folio.db"
os.environ["DATABASE_URL"] = f"sqlite:///{_DB_PATH}"
os.environ["FOLIO_GOOGLE_AUTH"] = "1"
os.environ["GOOGLE_CLIENT_ID"] = "test-client-id"
os.environ["GOOGLE_CLIENT_SECRET"] = "test-client-secret"
os.environ["FOLIO_PROXY_KEY"] = "test-proxy-key-at-least-24-chars"
os.environ["FOLIO_OWNER_EMAIL"] = "owner@example.com"

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend import main, storage
from backend.guest_store import GuestStore, GuestLimitError


class MultiUserAndGuestTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        main.storage.start()
        cls.client = TestClient(main.app, headers={"Authorization": f"Bearer {os.environ['FOLIO_PROXY_KEY']}"})

    @classmethod
    def tearDownClass(cls):
        main.storage.close()
        _TMP_DIR.cleanup()

    def test_01_owner_migration_and_user_isolation(self):
        # Seed legacy unowned document and local-workspace spaces
        legacy_doc = storage.Document(
            id="a" * 32,
            owner=None,
            title="Legacy Owner Doc",
            url="upload://legacy.txt",
            kind="document",
            passages=[{"id": "p1", "title": "Opening", "content": "Owner secret content", "sourceLocation": "p1"}],
            concepts=[["secret"]],
            edges=[],
            vectors=None,
            original=b"Owner secret content",
            fingerprint="legacy-fp-1",
            upload_key="legacy-fp-1",
        )
        main.storage.insert(legacy_doc)
        main.storage.save_spaces("local-workspace", 0, [{"id": "sp1", "name": "Owner Space", "description": "", "sources": ["a" * 32]}])

        # Owner logs in -> migrates legacy data to owner's sub
        main.storage.upsert_google_user("owner-sub-123", "owner@example.com", "Owner", "2026-01-01T00:00:00Z")
        main.storage.migrate_legacy_owner("owner-sub-123", "owner@example.com")

        owner_docs = main.storage.summaries(owner="owner-sub-123")
        self.assertEqual(len(owner_docs), 1)
        self.assertEqual(owner_docs[0]["id"], "a" * 32)
        rev, spaces = main.storage.get_spaces("owner-sub-123")
        self.assertEqual(len(spaces), 1)
        self.assertEqual(spaces[0]["name"], "Owner Space")

        # New user logs in -> empty personal library, cannot access owner's doc
        main.storage.upsert_google_user("user2-sub-456", "newuser@example.com", "New User", "2026-01-01T00:00:00Z")
        self.assertEqual(main.storage.summaries(owner="user2-sub-456"), [])
        self.assertIsNone(main.storage.get("a" * 32, owner="user2-sub-456"))
        self.assertEqual(main.storage.get_spaces("user2-sub-456"), (0, []))

    def test_02_guest_upload_search_isolation_and_no_persistence(self):
        guest_a = {"X-Guest-Session": "guest-session-aaaa1111"}
        guest_b = {"X-Guest-Session": "guest-session-bbbb2222"}

        # Guest A uploads a text document
        res = self.client.post(
            "/api/upload",
            headers=guest_a,
            files={"file": ("guest_notes.txt", b"Quantum entanglement enables teleportation of quantum states.", "text/plain")},
        )
        self.assertEqual(res.status_code, 200, res.text)
        doc_id = res.json()["outline"]["id"]

        # Guest A can list and search their document
        docs_a = self.client.get("/api/documents", headers=guest_a).json()
        self.assertEqual(len(docs_a), 1)
        self.assertEqual(docs_a[0]["id"], doc_id)

        search_res = self.client.post(
            "/api/search",
            headers=guest_a,
            json={"documentId": doc_id, "query": "quantum entanglement", "searchMode": "keyword"},
        )
        self.assertEqual(search_res.status_code, 200, search_res.text)
        self.assertGreaterEqual(len(search_res.json()["results"]), 1)

        # Guest B cannot see or access Guest A's document or Owner's document
        self.assertEqual(self.client.get("/api/documents", headers=guest_b).json(), [])
        self.assertEqual(self.client.get(f"/api/outline/{doc_id}", headers=guest_b).status_code, 404)
        self.assertEqual(self.client.get(f"/api/outline/{'a' * 32}", headers=guest_b).status_code, 404)

        # Verify Guest A's document was NEVER persisted in SQLite
        with Session(storage.engine) as session:
            persisted_ids = session.scalars(select(storage.Document.id)).all()
            self.assertNotIn(doc_id, persisted_ids)

        # Resetting Guest A's session clears its documents
        reset_res = self.client.post("/api/guest/reset", headers=guest_a)
        self.assertEqual(reset_res.status_code, 200)
        self.assertEqual(self.client.get("/api/documents", headers=guest_a).json(), [])

    def test_03_guest_limits(self):
        store = GuestStore(ttl_seconds=60, max_docs=2, max_bytes=1024, max_sessions=5)
        for i in range(2):
            doc = storage.Document(
                id=f"d{i}" + "0" * 30,
                owner="guest-limit-1",
                title=f"Doc {i}",
                url="upload://doc.txt",
                kind="document",
                passages=[],
                concepts=[],
                edges=[],
                vectors=None,
                original=b"hello",
                fingerprint=f"fp-{i}",
                upload_key=f"guest-limit-1:fp-{i}",
            )
            store.insert(doc)
        with self.assertRaises(GuestLimitError):
            store.insert(
                storage.Document(
                    id="d2" + "0" * 30,
                    owner="guest-limit-1",
                    title="Doc 2",
                    url="upload://doc2.txt",
                    kind="document",
                    passages=[],
                    concepts=[],
                    edges=[],
                    vectors=None,
                    original=b"hello",
                    fingerprint="fp-2",
                    upload_key="guest-limit-1:fp-2",
                )
            )


if __name__ == "__main__":
    unittest.main()
