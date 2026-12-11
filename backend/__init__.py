"""Load local .env variables when running locally (no-op on Render)."""
try:
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:
    pass
