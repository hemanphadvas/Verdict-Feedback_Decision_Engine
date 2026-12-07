"""Google Gemini (Google AI Studio) provider. Default provider, and the
embeddings backend every other provider falls back to."""
import config
from providers._common import request_with_retry

BASE_URL = "https://generativelanguage.googleapis.com/v1beta"


def _keys():
    if not config.GEMINI_API_KEYS:
        raise RuntimeError("No Gemini API key configured (GEMINI_API_KEY).")
    return config.GEMINI_API_KEYS


def generate(prompt: str) -> str:
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0},
    }
    errors = []
    for key in _keys():
        url = f"{BASE_URL}/models/{config.GEMINI_MODEL}:generateContent?key={key}"
        try:
            response = request_with_retry("POST", url, json=payload)
            data = response.json()
            return data["candidates"][0]["content"]["parts"][0]["text"]
        except Exception as exc:  # noqa: BLE001 - try next backup key
            errors.append(str(exc))
    raise RuntimeError("All Gemini keys failed for generate(): " + " | ".join(errors))


def embed(text: str) -> list[float]:
    payload = {"content": {"parts": [{"text": text}]}}
    errors = []
    for key in _keys():
        url = f"{BASE_URL}/models/{config.GEMINI_EMBED_MODEL}:embedContent?key={key}"
        try:
            response = request_with_retry("POST", url, json=payload)
            data = response.json()
            return data["embedding"]["values"]
        except Exception as exc:  # noqa: BLE001 - try next backup key
            errors.append(str(exc))
    raise RuntimeError("All Gemini keys failed for embed(): " + " | ".join(errors))
