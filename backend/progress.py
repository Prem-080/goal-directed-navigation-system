"""Bounded in-process analysis jobs for the single-process web service."""
import logging
from threading import BoundedSemaphore, Lock
from time import monotonic
from uuid import UUID

from fastapi import HTTPException

_states = {}
_cancel_requests = {}
_lock = Lock()
_slots = BoundedSemaphore(1)


class AnalysisCancelled(Exception):
    """Raised between analysis stages after a user cancels a job."""


def start(job_id):
    try:
        UUID(job_id)
    except ValueError as error:
        raise HTTPException(422, "Invalid analysis ID.") from error
    with _lock:
        if job_id in _states and monotonic() - _states[job_id][0] <= 900:
            raise HTTPException(409, "Analysis ID already exists.")
        now = monotonic()
        for key in list(_cancel_requests):
            if now - _cancel_requests[key] > 900:
                del _cancel_requests[key]
        if job_id in _cancel_requests:
            _cancel_requests.pop(job_id, None)
            _states[job_id] = (now, {"percent": 100, "stage": "Cancelled", "cancelled": True})
            raise HTTPException(409, "Analysis was cancelled.")
        if not _slots.acquire(blocking=False):
            raise HTTPException(429, "The server is analyzing other files. Try again shortly.")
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
    if job_id is not None:
        with _lock:
            if job_id in _cancel_requests:
                raise AnalysisCancelled()
    set_status(job_id, percent=min(99, percent), stage=stage)


def cancel(job_id):
    try:
        UUID(job_id)
    except ValueError as error:
        raise HTTPException(422, "Invalid analysis ID.") from error
    with _lock:
        current = _states.get(job_id)
        if current and current[1].get("percent") == 100:
            return False
        _cancel_requests[job_id] = monotonic()
        _states[job_id] = (monotonic(), {"percent": current[1].get("percent", 0) if current else 0,
                                         "stage": "Cancelling", "cancelled": True})
    return True


def status(job_id):
    with _lock:
        state = _states.get(job_id)
        if state is None or monotonic() - state[0] > 900:
            raise HTTPException(404, "Analysis expired or the server restarted. Upload the source again.")
        return state[1]


def run(job_id, operation):
    try:
        result = operation()
        with _lock:
            if job_id in _cancel_requests:
                raise AnalysisCancelled()
        # Outlines live in the document database. Keep only their IDs here.
        batch = "documents" in result
        entries = result["documents"] if batch else [result]
        set_status(job_id, percent=100, stage="Ready", batch=batch, items=[(entry["outline"]["id"], entry.get("duplicate", False)) for entry in entries],
                   errors=result.get("errors", []))
    except AnalysisCancelled:
        set_status(job_id, percent=100, stage="Cancelled", cancelled=True)
    except HTTPException as error:
        set_status(job_id, percent=100, stage="Analysis failed", error=error.detail)
    except Exception:
        logging.getLogger("uvicorn.error").exception("Analysis job failed")
        set_status(job_id, percent=100, stage="Analysis failed", error="The server could not finish analysis.")
    finally:
        with _lock:
            _cancel_requests.pop(job_id, None)
        _slots.release()
