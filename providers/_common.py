"""Shared HTTP helper for provider modules: fixed rate limiting + 429 retry."""
import time

import requests

import config


def request_with_retry(method, url, **kwargs):
    """Sleep RATE_LIMIT_SLEEP_SECONDS before every call, and retry with
    exponential backoff on HTTP 429 up to MAX_RETRIES times."""
    last_response = None
    for attempt in range(config.MAX_RETRIES):
        time.sleep(config.RATE_LIMIT_SLEEP_SECONDS)
        response = requests.request(method, url, timeout=60, **kwargs)
        if response.status_code == 429:
            last_response = response
            backoff = config.RATE_LIMIT_SLEEP_SECONDS * (2 ** attempt)
            time.sleep(backoff)
            continue
        response.raise_for_status()
        return response
    last_response.raise_for_status()
    return last_response
