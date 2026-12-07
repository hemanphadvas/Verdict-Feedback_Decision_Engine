"""
Provider abstraction layer.

config.PROVIDER picks the primary backend. If it fails, main.py's calls to
generate()/embed() below walk the fixed fallback chain:

    gemini -> groq -> openrouter -> cloudflare -> deepseek (wrapping around)

starting at whichever provider is configured as primary, so changing one
setting (PROVIDER) changes both "the provider used" and "the order fallback
is tried in", with no other code changes required.
"""
import importlib

import config

FALLBACK_ORDER = ["gemini", "groq", "openrouter", "cloudflare", "deepseek"]

_module_cache = {}


def _load(name: str):
    if name not in _module_cache:
        _module_cache[name] = importlib.import_module(f"providers.{name}")
    return _module_cache[name]


def _ordered_providers():
    if config.PROVIDER not in FALLBACK_ORDER:
        raise ValueError(
            f"Unknown PROVIDER '{config.PROVIDER}'. Must be one of {FALLBACK_ORDER}."
        )
    start = FALLBACK_ORDER.index(config.PROVIDER)
    return FALLBACK_ORDER[start:] + FALLBACK_ORDER[:start]


def generate(prompt: str) -> str:
    errors = []
    for name in _ordered_providers():
        try:
            return _load(name).generate(prompt)
        except Exception as exc:  # noqa: BLE001 - deliberately broad: try next provider
            errors.append(f"{name}: {exc}")
    raise RuntimeError("All providers failed for generate(): " + " | ".join(errors))


def embed(text: str) -> list[float]:
    errors = []
    for name in _ordered_providers():
        try:
            return _load(name).embed(text)
        except Exception as exc:  # noqa: BLE001 - deliberately broad: try next provider
            errors.append(f"{name}: {exc}")
    raise RuntimeError("All providers failed for embed(): " + " | ".join(errors))
