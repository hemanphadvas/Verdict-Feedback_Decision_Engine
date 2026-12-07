"""Google Gemini (Google AI Studio) provider. Default provider, and the
embeddings backend every other provider falls back to."""
import config
from providers._common import request_with_retry

BASE_URL = "https://generativelanguage.googleapis.com/v1beta"


def generate(prompt: str) -> str:
    url = f"{BASE_URL}/models/{config.GEMINI_MODEL}:generateContent?key={config.GEMINI_API_KEY}"
    payload = {"contents": [{"parts": [{"text": prompt}]}]}
    response = request_with_retry("POST", url, json=payload)
    data = response.json()
    return data["candidates"][0]["content"]["parts"][0]["text"]


def embed(text: str) -> list[float]:
    url = f"{BASE_URL}/models/{config.GEMINI_EMBED_MODEL}:embedContent?key={config.GEMINI_API_KEY}"
    payload = {"content": {"parts": [{"text": text}]}}
    response = request_with_retry("POST", url, json=payload)
    data = response.json()
    return data["embedding"]["values"]
