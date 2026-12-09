"""Bounded in-process analysis jobs for the single-process web service."""
import logging
from threading import BoundedSemaphore, Lock
from time import monotonic
from uuid import UUID

from fastapi import HTTPException

_states = {}
_lock = Lock()
_slots = BoundedSemaphore(1)


def start(job_id):
    try:
        UUID(job_id)
    except ValueError as error:
        raise HTTPException(422, "Invalid analysis ID.") from error
    with _lock:
        if job_id in _states and monotonic() - _states[job_id][0] <= 900:
            raise HTTPException(409, "Analysis ID already exists.")
        if not _slots.acquire(blocking=False):
            raise HTTPException(429, "The server is analyzing other files. Try again shortly.")
        now = monotonic()
        for key in list(_states):
            if now - _states[key][0] > 900:
                del _states[key]
        if len(_states) >= 300:
            _states.pop(next(iter(_states)))
        _states[job_id] = (now, {"percent": 0, "stage": "Queued"})


def set_status(job_id, **value):
    if job_id is not None:
        with _lock:
            _states[job_id] = (monotonic(), value)


def report(job_id, percent, stage):
    set_status(job_id, percent=min(99, percent), stage=stage)


def status(job_id):
    with _lock:
        state = _states.get(job_id)
        if state is None or monotonic() - state[0] > 900:
            raise HTTPException(404, "Analysis expired or the server restarted. Upload the source again.")
        return state[1]


def run(job_id, operation):
    try:
        result = operation()
        # Outlines live in the document database. Keep only their IDs here.
        batch = "documents" in result
        entries = result["documents"] if batch else [result]
        set_status(job_id, percent=100, stage="Ready", batch=batch, items=[(entry["outline"]["id"], entry.get("duplicate", False)) for entry in entries],
                   errors=result.get("errors", []))
    except HTTPException as error:
        set_status(job_id, percent=100, stage="Analysis failed", error=error.detail)
    except Exception:
        logging.getLogger("uvicorn.error").exception("Analysis job failed")
        set_status(job_id, percent=100, stage="Analysis failed", error="The server could not finish analysis.")
    finally:
        _slots.release()
