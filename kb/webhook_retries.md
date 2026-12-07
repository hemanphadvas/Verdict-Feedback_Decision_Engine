# Webhook Delivery & Retries (synthetic KB article)

Webhook deliveries that receive a non-2xx response, or time out after 5
seconds, are retried automatically with exponential backoff: at 1 minute,
5 minutes, 30 minutes, and 2 hours after the original attempt. After the
fourth retry fails, the event is marked `failed` and is not retried
further, but it remains visible under Settings > Webhooks > Delivery Log
for 30 days and can be manually replayed from there at any time.

Intermittent webhook failures are almost always caused by the receiving
endpoint being slow or briefly unavailable, not by our delivery system.
Check the Delivery Log's response codes/timings before assuming a
platform-side issue.
