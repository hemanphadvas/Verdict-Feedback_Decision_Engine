"""
Skcript Reasoning Layer CLI.

Reads data/requests.json, data/customers.json and kb/*.md. For each
request: checks the knowledge base first (cosine similarity on
embeddings) and skips scoring if covered; otherwise scores value/effort/
risk via an LLM against criteria.md, and routes it to an owner.

Writes out/digest.md, out/alerts.md, out/failures.md.

This tool only ranks and routes requests. It never takes action on them.
An admin reviews the output and makes the final decision.
"""
import argparse
import json
import math
import re
from pathlib import Path

import cache_store
import config
import providers

BASE_DIR = Path(__file__).parent
DATA_DIR = BASE_DIR / "data"
KB_DIR = BASE_DIR / "kb"
OUT_DIR = BASE_DIR / "out"

OWNER_OPTIONS = {"UI", "backend", "sales", "security"}


def load_json(path: Path):
    with open(path) as f:
        return json.load(f)


def cosine_similarity(a, b):
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return dot / (norm_a * norm_b)


def load_kb_articles():
    articles = []
    for path in sorted(KB_DIR.glob("*.md")):
        articles.append({"id": path.stem, "text": path.read_text()})
    return articles


def current_generate_model_name() -> str:
    return {
        "gemini": config.GEMINI_MODEL,
        "groq": config.GROQ_MODEL,
        "openrouter": config.OPENROUTER_MODEL,
        "cloudflare": config.CLOUDFLARE_MODEL,
        "deepseek": config.DEEPSEEK_MODEL,
    }[config.PROVIDER]


def current_embed_model_name() -> str:
    # Every provider's embed() routes to Gemini's embeddings endpoint except
    # OpenRouter, which has its own (see providers/*.py) - mirrored here so
    # the cache key matches whichever model actually produced the embedding.
    if config.PROVIDER == "openrouter":
        return config.OPENROUTER_EMBED_MODEL
    return config.GEMINI_EMBED_MODEL


def embed_kb_articles(articles, cache, fresh, embed_model_name):
    for article in articles:
        key = cache_store.embedding_key("kb", article["id"], embed_model_name)
        if not fresh and key in cache["embeddings"]:
            article["embedding"] = cache["embeddings"][key]
            continue
        article["embedding"] = providers.embed(article["text"])
        cache["embeddings"][key] = article["embedding"]
    return articles


def check_kb_coverage(request_id, request_text, kb_articles, cache, fresh, embed_model_name):
    key = cache_store.embedding_key("req", request_id, embed_model_name)
    if not fresh and key in cache["embeddings"]:
        query_embedding = cache["embeddings"][key]
    else:
        query_embedding = providers.embed(request_text)
        cache["embeddings"][key] = query_embedding

    best_article = None
    best_score = -1.0
    for article in kb_articles:
        score = cosine_similarity(query_embedding, article["embedding"])
        if score > best_score:
            best_score = score
            best_article = article
    covered = best_score >= config.KB_SIMILARITY_THRESHOLD
    return covered, best_article, best_score


def build_scoring_prompt(request, customer, criteria_text):
    customer_desc = (
        f"{customer['name']} (tier {customer['tier']} of 10, "
        f"annual revenue ${customer['annual_revenue_usd']:,})"
        if customer
        else "Unknown customer"
    )
    return f"""{criteria_text}

---

Score this request.

Customer: {customer_desc}
Request type: {request.get('type', 'unknown')}
Subject: {request['subject']}
Description: {request['description']}

Respond with only the JSON object described above.
"""


def parse_llm_json(raw_text: str) -> dict:
    match = re.search(r"\{.*\}", raw_text, re.DOTALL)
    if not match:
        raise ValueError(f"No JSON object found in LLM output: {raw_text!r}")
    return json.loads(match.group(0))


def clamp_1_10(value) -> int:
    return min(10, max(1, int(value)))


def score_request(request, customer, criteria_text, cache, fresh, model_name) -> dict:
    key = cache_store.score_key(request["id"], criteria_text, model_name)
    if not fresh and key in cache["scores"]:
        return dict(cache["scores"][key])

    prompt = build_scoring_prompt(request, customer, criteria_text)

    parsed = None
    last_error = None
    for _ in range(3):
        raw = providers.generate(prompt)
        try:
            parsed = parse_llm_json(raw)
            break
        except ValueError as exc:
            last_error = exc
    if parsed is None:
        raise last_error

    owner = parsed.get("owner", "backend")
    if owner not in OWNER_OPTIONS:
        owner = "backend"

    result = {
        "value": clamp_1_10(parsed["value"]),
        "effort": clamp_1_10(parsed["effort"]),
        "risk_score": clamp_1_10(parsed["risk_score"]),
        "owner": owner,
        "reasoning": parsed.get("reasoning", ""),
    }
    cache["scores"][key] = result
    return result


def priority_score(value: int, effort: int) -> float:
    return value - 0.5 * effort


def is_urgent(r) -> bool:
    return r["risk_score"] is not None and r["risk_score"] >= config.ALERT_RISK_THRESHOLD


def agent_sort_key(r):
    """Sort key for agent-priority ordering: risk >= ALERT_RISK_THRESHOLD
    requests first (ordered by risk desc, then value desc, no effort
    penalty), then everyone else by the existing priority_score formula."""
    if is_urgent(r):
        return (0, -r["risk_score"], -r["value"])
    return (1, -priority_score(r["value"], r["effort"]))


def process_requests(
    requests_data, customers_by_id, kb_articles, criteria_text,
    cache, fresh, embed_model_name, generate_model_name,
):
    results = []
    for request in requests_data:
        customer = customers_by_id.get(request["customer_id"])
        request_text = f"{request['subject']}\n\n{request['description']}"
        covered, matched_article, similarity = check_kb_coverage(
            request["id"], request_text, kb_articles, cache, fresh, embed_model_name
        )

        if covered:
            results.append({
                "request": request,
                "customer": customer,
                "kb_covered": True,
                "kb_article": matched_article["id"],
                "kb_similarity": round(similarity, 3),
                "value": None,
                "effort": None,
                "risk_score": None,
                "owner": "self-serve (KB)",
                "reasoning": (
                    f"Covered by knowledge-base article '{matched_article['id']}' "
                    f"(cosine similarity {similarity:.3f} >= threshold "
                    f"{config.KB_SIMILARITY_THRESHOLD}). Scoring skipped."
                ),
            })
            print(f"  {request['id']}: KB covered by '{matched_article['id']}' (sim={similarity:.3f}) - skipped")
            continue

        scored = score_request(request, customer, criteria_text, cache, fresh, generate_model_name)
        results.append({
            "request": request,
            "customer": customer,
            "kb_covered": False,
            "kb_article": None,
            "kb_similarity": round(similarity, 3),
            **scored,
        })
        print(f"  {request['id']}: value={scored['value']} effort={scored['effort']} "
              f"risk={scored['risk_score']} owner={scored['owner']}")
    return results


def rank_results(results):
    scored = [r for r in results if not r["kb_covered"]]
    scored.sort(key=agent_sort_key)
    for i, r in enumerate(scored, start=1):
        r["agent_rank"] = i

    unscored = [r for r in results if r["kb_covered"]]
    for r in unscored:
        r["agent_rank"] = None

    return scored + unscored


def _digest_row(r):
    req = r["request"]
    cust = r["customer"]
    cust_label = f"{cust['name']} (T{cust['tier']})" if cust else "unknown"
    rank = r["agent_rank"] if r["agent_rank"] is not None else "-"
    value = r["value"] if r["value"] is not None else "-"
    effort = r["effort"] if r["effort"] is not None else "-"
    risk = r["risk_score"] if r["risk_score"] is not None else "-"
    kb = f"yes ({r['kb_article']})" if r["kb_covered"] else "no"
    return (
        f"| {rank} | {req['id']} | {req['subject']} | {cust_label} | "
        f"{value} | {effort} | {risk} | {r['owner']} | {kb} |"
    )


def write_digest(ranked_results, path: Path):
    urgent = [r for r in ranked_results if not r["kb_covered"] and is_urgent(r)]

    lines = [
        "# Request Digest (synthetic data)",
        "",
        "This is a ranking and routing recommendation only. "
        "An admin makes the final decision on every request below.",
        "",
        f"## Urgent (risk {config.ALERT_RISK_THRESHOLD}+)",
        "",
        "Risk >= the threshold above is ranked above everything else, by risk "
        "desc then value desc, with no effort penalty. Also listed in "
        "alerts.md.",
        "",
    ]
    if urgent:
        lines.append("| Rank | ID | Subject | Customer (tier) | Value | Effort | Risk | Owner | KB Covered |")
        lines.append("|---|---|---|---|---|---|---|---|---|")
        lines.extend(_digest_row(r) for r in urgent)
    else:
        lines.append("No requests at or above the urgent risk threshold.")
    lines.extend([
        "",
        "## All requests",
        "",
        "| Rank | ID | Subject | Customer (tier) | Value | Effort | Risk | Owner | KB Covered |",
        "|---|---|---|---|---|---|---|---|---|",
    ])
    lines.extend(_digest_row(r) for r in ranked_results)
    path.write_text("\n".join(lines) + "\n")


def write_alerts(ranked_results, path: Path):
    alerts = [
        r for r in ranked_results
        if not r["kb_covered"] and r["risk_score"] is not None
        and r["risk_score"] >= config.ALERT_RISK_THRESHOLD
    ]
    alerts.sort(key=lambda r: r["risk_score"], reverse=True)

    lines = [
        f"# Risk Alerts (risk score >= {config.ALERT_RISK_THRESHOLD}, synthetic data)",
        "",
        "For admin review only. No automatic action is taken on these requests.",
        "",
    ]
    if not alerts:
        lines.append("No requests crossed the alert threshold.")
    for r in alerts:
        req = r["request"]
        cust = r["customer"]
        lines.append(f"## {req['id']}: {req['subject']}")
        lines.append(f"- Customer: {cust['name']} (tier {cust['tier']})" if cust else "- Customer: unknown")
        lines.append(f"- Risk score: {r['risk_score']}/10")
        lines.append(f"- Value: {r['value']}/10, Effort: {r['effort']}/10")
        lines.append(f"- Routed to: {r['owner']}")
        lines.append(f"- Reasoning: {r['reasoning']}")
        lines.append("")
    path.write_text("\n".join(lines) + "\n")


def write_failures(ranked_results, labels: dict, path: Path):
    scored = [r for r in ranked_results if not r["kb_covered"]]
    common_ids = {r["request"]["id"] for r in scored} & set(labels.keys())

    # Re-rank both sides from scratch on just the common set, so a request
    # missing from either side never skews the other's rank numbers.
    agent_common = [r for r in scored if r["request"]["id"] in common_ids]
    agent_common.sort(key=agent_sort_key)
    agent_rank_by_id = {r["request"]["id"]: i for i, r in enumerate(agent_common, start=1)}

    hand_order = sorted(common_ids, key=lambda rid: labels[rid]["rank"])
    hand_rank_by_id = {rid: i for i, rid in enumerate(hand_order, start=1)}

    lines = [
        f"# Rank Disagreements vs Hand-Labelled Data (synthetic, threshold={config.RANK_DISAGREEMENT_THRESHOLD})",
        "",
        "Disagreements between this layer's rank and the hand-labelled rank "
        "in labels.json, where |agent_rank - hand_rank| >= the threshold above. "
        "Both ranks below are recomputed from scratch on only the requests "
        "present in labels.json (KB-covered requests are excluded from both "
        "sides either way). For admin review; the agent's rank is not "
        "authoritative.",
        "",
        f"Compared {len(common_ids)} requests present in labels.json.",
        "",
    ]

    disagreements = []
    for r in agent_common:
        rid = r["request"]["id"]
        label = labels[rid]
        agent_rank = agent_rank_by_id[rid]
        hand_rank = hand_rank_by_id[rid]
        diff = abs(agent_rank - hand_rank)
        if diff >= config.RANK_DISAGREEMENT_THRESHOLD:
            disagreements.append((diff, r, label, agent_rank, hand_rank))

    disagreements.sort(key=lambda t: t[0], reverse=True)

    if not disagreements:
        lines.append("No disagreements at or above the threshold.")
    for diff, r, label, agent_rank, hand_rank in disagreements:
        req = r["request"]
        lines.append(f"## {req['id']}: {req['subject']}")
        lines.append(f"- Agent rank: {agent_rank} (value {r['value']}, effort {r['effort']}, owner {r['owner']})")
        lines.append(
            f"- Hand-labelled rank: {hand_rank} "
            f"(value {label.get('value')}, effort {label.get('effort')}, owner {label.get('owner')})"
        )
        lines.append(f"- Rank delta: {diff}")
        lines.append(f"- Agent reasoning: {r['reasoning']}")
        if label.get("note"):
            lines.append(f"- Hand-label note: {label['note']}")
        lines.append("")

    path.write_text("\n".join(lines) + "\n")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--fresh",
        action="store_true",
        help=(
            "Ignore cache.json: call the API for every embedding and score "
            "instead of reading a cached result, then overwrite cache.json "
            "with the new results."
        ),
    )
    args = parser.parse_args()

    OUT_DIR.mkdir(exist_ok=True)

    requests_data = load_json(DATA_DIR / "requests.json")
    customers_data = load_json(DATA_DIR / "customers.json")
    customers_by_id = {c["id"]: c for c in customers_data}
    criteria_text = (BASE_DIR / "criteria.md").read_text()
    labels = load_json(BASE_DIR / "labels.json")["labels"]

    cache = cache_store.load()
    embed_model_name = current_embed_model_name()
    generate_model_name = current_generate_model_name()

    print(f"Provider: {config.PROVIDER}")
    if args.fresh:
        print("--fresh: ignoring cache.json, calling the API for every embedding and score.")
    print("Loading and embedding knowledge-base articles...")
    kb_articles = embed_kb_articles(load_kb_articles(), cache, args.fresh, embed_model_name)
    print(f"Loaded {len(kb_articles)} KB articles.")

    print(f"Processing {len(requests_data)} requests...")
    results = process_requests(
        requests_data, customers_by_id, kb_articles, criteria_text,
        cache, args.fresh, embed_model_name, generate_model_name,
    )
    ranked_results = rank_results(results)

    write_digest(ranked_results, OUT_DIR / "digest.md")
    write_alerts(ranked_results, OUT_DIR / "alerts.md")
    write_failures(ranked_results, labels, OUT_DIR / "failures.md")

    cache_store.save(cache)

    print(f"Wrote digest.md, alerts.md, failures.md to {OUT_DIR}")
    print(f"Cache: {cache_store.CACHE_PATH}")


if __name__ == "__main__":
    main()
