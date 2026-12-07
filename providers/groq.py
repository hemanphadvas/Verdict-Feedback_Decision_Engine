"""Groq provider (Llama / DeepSeek-R1 on Groq's free tier). First fallback."""
import config
from providers import gemini
from providers._common import request_with_retry

BASE_URL = "https://api.groq.com/openai/v1"


def generate(prompt: str) -> str:
    url = f"{BASE_URL}/chat/completions"
    headers = {"Authorization": f"Bearer {config.GROQ_API_KEY}"}
    payload = {
        "model": config.GROQ_MODEL,
        "messages": [{"role": "user", "content": prompt}],
        "temperature": 0,
    }
    response = request_with_retry("POST", url, headers=headers, json=payload)
    return response.json()["choices"][0]["message"]["content"]


def embed(text: str) -> list[float]:
    # Groq's free tier exposes chat/completions only, no embeddings endpoint.
    # Every text embedding in this layer therefore goes through Gemini, the
    # one provider configured for embeddings, regardless of which provider
    # is doing the generation.
    return gemini.embed(text)
