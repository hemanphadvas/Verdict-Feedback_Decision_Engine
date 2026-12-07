"""Cloudflare Workers AI provider. Third fallback."""
import config
from providers import gemini
from providers._common import request_with_retry


def _run_url(model: str) -> str:
    return f"https://api.cloudflare.com/client/v4/accounts/{config.CLOUDFLARE_ACCOUNT_ID}/ai/run/{model}"


def generate(prompt: str) -> str:
    url = _run_url(config.CLOUDFLARE_MODEL)
    headers = {"Authorization": f"Bearer {config.CLOUDFLARE_API_TOKEN}"}
    payload = {"messages": [{"role": "user", "content": prompt}], "temperature": 0}
    response = request_with_retry("POST", url, headers=headers, json=payload)
    return response.json()["result"]["response"]


def embed(text: str) -> list[float]:
    # Workers AI's free-tier embedding models are not reliably available
    # across accounts/regions, so this layer always routes embeddings
    # through Gemini instead of a Workers AI embedding model.
    return gemini.embed(text)
