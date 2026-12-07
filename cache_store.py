"""JSON-file cache for embeddings and LLM score results.

Committed as cache.json so a rerun of main.py (without --fresh) needs no
API key and makes no network calls at all: every embedding and every
request's score is read back from here instead of being recomputed.

Keys are built from identity + the inputs that can change the output, so
a stale entry is never reused silently:
  - scores:     "<request_id>:<hash of criteria.md>:<model name>"
  - embeddings: "<kb|req>:<item id>:<embedding model name>"
A change to criteria.md, a request's text, or the model in use produces a
different key, so --fresh is only needed to force a recompute of inputs
that haven't actually changed.
"""
import hashlib
import json
from pathlib import Path

CACHE_PATH = Path(__file__).parent / "cache.json"


def criteria_hash(criteria_text: str) -> str:
    return hashlib.sha256(criteria_text.encode()).hexdigest()[:12]


def score_key(request_id: str, criteria_text: str, model_name: str) -> str:
    return f"{request_id}:{criteria_hash(criteria_text)}:{model_name}"


def embedding_key(kind: str, item_id: str, embed_model_name: str) -> str:
    return f"{kind}:{item_id}:{embed_model_name}"


def load() -> dict:
    if not CACHE_PATH.exists():
        return {"scores": {}, "embeddings": {}}
    with open(CACHE_PATH) as f:
        data = json.load(f)
    data.setdefault("scores", {})
    data.setdefault("embeddings", {})
    return data


def save(cache: dict) -> None:
    ordered = {
        "_note": (
            "Cache of LLM score results and embeddings keyed by request/item "
            "id plus a hash of criteria.md and the model name in use, so "
            "main.py can be rerun offline with no API key and no network "
            "calls. Regenerate with `python main.py --fresh`. See "
            "cache_store.py for the key format."
        ),
        "scores": dict(sorted(cache.get("scores", {}).items())),
        "embeddings": dict(sorted(cache.get("embeddings", {}).items())),
    }
    CACHE_PATH.write_text(json.dumps(ordered, indent=2) + "\n")
