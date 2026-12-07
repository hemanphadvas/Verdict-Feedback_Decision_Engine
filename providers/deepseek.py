"""DeepSeek API provider (free tier). Fourth fallback."""
import config
from providers import gemini
from providers._common import request_with_retry

BASE_URL = "https://api.deepseek.com/v1"


def generate(prompt: str) -> str:
    url = f"{BASE_URL}/chat/completions"
    headers = {"Authorization": f"Bearer {config.DEEPSEEK_API_KEY}"}
    payload = {
        "model": config.DEEPSEEK_MODEL,
        "messages": [{"role": "user", "content": prompt}],
        "temperature": 0,
    }
    response = request_with_retry("POST", url, headers=headers, json=payload)
    return response.json()["choices"][0]["message"]["content"]


def embed(text: str) -> list[float]:
    # DeepSeek's API has no embeddings endpoint at all, so this step always
    # falls back to Gemini embeddings.
    return gemini.embed(text)
