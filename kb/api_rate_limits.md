# API Rate Limits (synthetic KB article)

Our public API enforces a rate limit of 600 requests per minute per API
key on all plans, and returns HTTP 429 with a `Retry-After` header when
exceeded.

Recommended handling:
- Respect the `Retry-After` header and back off before retrying.
- Batch reads where possible instead of polling in a tight loop.
- Use the `/v1/batch` endpoint for bulk operations instead of looping
  single-record calls.

Rate limits are per API key, not per account, so issuing a second key for
a separate integration gives it its own 600 req/min budget. This is a
platform limit and is not something we raise on a per-customer basis.
