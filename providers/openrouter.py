"""OpenRouter provider (free-tier models). Second fallback."""
import config
from providers._common import request_with_retry

BASE_URL = "https://openrouter.ai/api/v1"


def generate(prompt: str) -> str:
    url = f"{BASE_URL}/chat/completions"
    headers = {"Authorization": f"Bearer {config.OPENROUTER_API_KEY}"}
    payload = {
        "model": config.OPENROUTER_MODEL,
        "messages": [{"role": "user", "content": prompt}],
        "temperature": 0,
    }
    response = request_with_retry("POST", url, headers=headers, json=payload)
    return response.json()["choices"][0]["message"]["content"]


def embed(text: str) -> list[float]:
    url = f"{BASE_URL}/embeddings"
    headers = {"Authorization": f"Bearer {config.OPENROUTER_API_KEY}"}
    payload = {"model": config.OPENROUTER_EMBED_MODEL, "input": text}
    response = request_with_retry("POST", url, headers=headers, json=payload)
    return response.json()["data"][0]["embedding"]
