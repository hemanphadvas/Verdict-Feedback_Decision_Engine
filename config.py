"""
Central configuration for the reasoning layer.

PROVIDER selects which LLM/embedding backend main.py uses by default.
Switch providers by changing PROVIDER (or exporting the PROVIDER env var) --
no other code needs to change.

All API keys are read from environment variables. Never hardcode a key here.
"""
import os

# gemini | groq | openrouter | cloudflare | deepseek
PROVIDER = os.environ.get("PROVIDER", "gemini")

# --- API keys (set these as environment variables, never hardcode) ---
# GEMINI_API_KEY is the primary key. GEMINI_API_KEY_2 / _3 are optional
# backup keys tried in order if the primary one fails (quota, rate limit,
# auth error, etc.) before falling back to the next provider.
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
GEMINI_API_KEYS = [
    k
    for k in (
        GEMINI_API_KEY,
        os.environ.get("GEMINI_API_KEY_2", ""),
        os.environ.get("GEMINI_API_KEY_3", ""),
    )
    if k
]
GROQ_API_KEY = os.environ.get("GROQ_API_KEY", "")
OPENROUTER_API_KEY = os.environ.get("OPENROUTER_API_KEY", "")
CLOUDFLARE_API_TOKEN = os.environ.get("CLOUDFLARE_API_TOKEN", "")
CLOUDFLARE_ACCOUNT_ID = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "")
DEEPSEEK_API_KEY = os.environ.get("DEEPSEEK_API_KEY", "")

# --- Models (override via env vars if you want a different free-tier model) ---
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
GEMINI_EMBED_MODEL = os.environ.get("GEMINI_EMBED_MODEL", "gemini-embedding-001")

GROQ_MODEL = os.environ.get("GROQ_MODEL", "llama-3.3-70b-versatile")

OPENROUTER_MODEL = os.environ.get("OPENROUTER_MODEL", "meta-llama/llama-3.3-70b-instruct:free")
OPENROUTER_EMBED_MODEL = os.environ.get("OPENROUTER_EMBED_MODEL", "openai/text-embedding-3-small")

CLOUDFLARE_MODEL = os.environ.get("CLOUDFLARE_MODEL", "@cf/meta/llama-3.1-8b-instruct")

DEEPSEEK_MODEL = os.environ.get("DEEPSEEK_MODEL", "deepseek-chat")

# --- Rate limiting / retry ---
RATE_LIMIT_SLEEP_SECONDS = 1
MAX_RETRIES = 5

# --- Reasoning layer thresholds ---
KB_SIMILARITY_THRESHOLD = 0.82   # cosine similarity above which a request is "covered" by the KB
ALERT_RISK_THRESHOLD = 9         # risk_score >= this goes into alerts.md
RANK_DISAGREEMENT_THRESHOLD = 2  # |agent_rank - hand_rank| >= this is a "disagreement" in failures.md
