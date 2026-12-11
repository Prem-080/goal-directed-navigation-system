"""Multi-user Google sign-in and session management."""
from datetime import datetime, timezone
import hashlib
import hmac
import os
from secrets import token_urlsafe
from urllib.parse import urlsplit

from authlib.integrations.starlette_client import OAuth, OAuthError
from fastapi import APIRouter, HTTPException, Request
from httpx import HTTPError
from starlette.middleware.sessions import SessionMiddleware
from starlette.responses import JSONResponse, RedirectResponse

router = APIRouter(prefix="/api/auth")
ENABLED = os.getenv("FOLIO_GOOGLE_AUTH", "0") == "1"
ORIGIN = os.getenv("FOLIO_PUBLIC_ORIGIN", "https://folio-semantic-navigator-it27.congenialgenet6.chatgpt.site").rstrip("/")
COOKIE = "__Host-folio-session"
CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")
CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET")
PROXY_KEY = os.getenv("FOLIO_PROXY_KEY", "")
OWNER_EMAIL = os.getenv("FOLIO_OWNER_EMAIL", "").strip().casefold()
READY = bool(ENABLED and CLIENT_ID and CLIENT_SECRET and len(PROXY_KEY) >= 24)
oauth = OAuth()
if READY:
    oauth.register(
        name="google",
        client_id=CLIENT_ID,
        client_secret=CLIENT_SECRET,
        server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
        client_kwargs={"scope": "openid email profile", "code_challenge_method": "S256"},
    )


def install(app):
    if READY:
        secret = hmac.new(PROXY_KEY.encode(), b"folio-google-session-v1", hashlib.sha256).hexdigest()
        app.add_middleware(SessionMiddleware, secret_key=secret, session_cookie=COOKIE,
                           same_site="lax", https_only=True, max_age=8 * 60 * 60)
    app.include_router(router)


def identity(request):
    if not READY:
        return None
    user = request.session.get("user")
    return user if isinstance(user, dict) and user.get("sub") and user.get("email") else None


def require_request_token(request, supplied):
    if not READY:
        return
    expected = request.session.get("request_token")
    if not isinstance(supplied, str) or not expected or not hmac.compare_digest(expected.encode(), supplied.encode()):
        raise HTTPException(403, "Invalid session request token.")


@router.get("/status")
def status(request: Request):
    user = identity(request)
    token = None
    if user:
        token = request.session.get("request_token")
        if not token:
            token = token_urlsafe(32)
            request.session["request_token"] = token
    return JSONResponse(
        {"mode": "google" if READY else "unavailable" if ENABLED else "workspace",
         "user": user, "requestToken": token},
        headers={"Cache-Control": "no-store"},
    )


@router.get("/google")
async def start(request: Request, next: str = "/"):
    if not READY:
        raise HTTPException(503, "Google sign-in is not configured.")
    request.session.clear()
    if next.startswith("/") and not next.startswith("//") and "\\" not in next and len(next) <= 500:
        parsed = urlsplit(next)
        if not parsed.netloc and not parsed.scheme:
            request.session["return_to"] = next
    try:
        return await oauth.google.authorize_redirect(request, ORIGIN + "/api/auth/google/callback")
    except (HTTPError, OAuthError):
        return RedirectResponse("/login?auth=unavailable", status_code=303)


@router.get("/google/callback")
async def callback(request: Request):
    if not READY:
        raise HTTPException(503, "Google sign-in is not configured.")
    try:
        token = await oauth.google.authorize_access_token(request)
        claims = token.get("userinfo") or {}
    except (HTTPError, OAuthError, ValueError):
        return RedirectResponse("/login?auth=failed", status_code=303)
    email = str(claims.get("email", "")).strip().casefold()
    sub = str(claims.get("sub", "")).strip()
    if claims.get("email_verified") is not True or not sub or not email:
        request.session.clear()
        return RedirectResponse("/login?auth=denied", status_code=303)
    name = str(claims.get("name") or email)[:100]
    storage = getattr(request.app.state, "storage", None)
    if storage is not None:
        storage.upsert_google_user(sub=sub, email=email, name=name, created_at=datetime.now(timezone.utc).isoformat())
        if OWNER_EMAIL and email == OWNER_EMAIL:
            storage.migrate_legacy_owner(owner_sub=sub, owner_email=email)
    next = request.session.pop("return_to", "/")
    request.session.clear()
    request.session["user"] = {"sub": sub, "email": email, "name": name}
    request.session["request_token"] = token_urlsafe(32)
    return RedirectResponse(next, status_code=303)


@router.post("/logout")
async def logout(request: Request):
    if identity(request):
        try:
            body = await request.json()
        except ValueError:
            raise HTTPException(403, "Invalid session request token.") from None
        require_request_token(request, body.get("requestToken") if isinstance(body, dict) else None)
    if READY:
        request.session.clear()
    return JSONResponse({"signedOut": True}, headers={"Cache-Control": "no-store"})
