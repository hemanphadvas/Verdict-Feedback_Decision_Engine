"""
Exports the pipeline's results into web/data/results.json for the static
web UI in web/.

Reads data/requests.json, data/customers.json, kb/*.md, criteria.md,
labels.json and cache.json, and re-derives exactly what main.py would
write to out/*.md, without calling any provider or API.

Run with:
    python export_web_data.py
"""
import json
from pathlib import Path

import cache_store
import config
import main as pipeline

BASE_DIR = Path(__file__).parent
DATA_DIR = BASE_DIR / "data"
KB_DIR = BASE_DIR / "kb"
WEB_DATA_DIR = BASE_DIR / "web" / "data"


def load_kb_titles() -> dict:
    titles = {}
    for path in sorted(KB_DIR.glob("*.md")):
        text = path.read_text()
        first_line = text.splitlines()[0] if text.splitlines() else ""
        title = first_line.lstrip("#").strip() or path.stem
        titles[path.stem] = title
    return titles


def build_failures(ranked_results, labels: dict) -> list:
    """Re-derive the same disagreement rows write_failures() puts in
    failures.md, as structured data instead of markdown."""
    scored = [r for r in ranked_results if not r["kb_covered"]]
    common_ids = {r["request"]["id"] for r in scored} & set(labels.keys())

    agent_common = [r for r in scored if r["request"]["id"] in common_ids]
    agent_common.sort(key=pipeline.agent_sort_key)
    agent_rank_by_id = {r["request"]["id"]: i for i, r in enumerate(agent_common, start=1)}

    hand_order = sorted(common_ids, key=lambda rid: labels[rid]["rank"])
    hand_rank_by_id = {rid: i for i, rid in enumerate(hand_order, start=1)}

    disagreements = []
    for r in agent_common:
        rid = r["request"]["id"]
        label = labels[rid]
        agent_rank = agent_rank_by_id[rid]
        hand_rank = hand_rank_by_id[rid]
        diff = abs(agent_rank - hand_rank)
        if diff >= config.RANK_DISAGREEMENT_THRESHOLD:
            disagreements.append({
                "id": rid,
                "subject": r["request"]["subject"],
                "agent_rank": agent_rank,
                "hand_rank": hand_rank,
                "rank_delta": diff,
                "agent": {
                    "value": r["value"],
                    "effort": r["effort"],
                    "risk_score": r["risk_score"],
                    "owner": r["owner"],
                    "reasoning": r["reasoning"],
                },
                "reference": {
                    "value": label.get("value"),
                    "effort": label.get("effort"),
                    "owner": label.get("owner"),
                    "note": label.get("note"),
                },
            })
    disagreements.sort(key=lambda d: d["rank_delta"], reverse=True)
    return disagreements, len(common_ids)


def main():
    requests_data = pipeline.load_json(DATA_DIR / "requests.json")
    customers_data = pipeline.load_json(DATA_DIR / "customers.json")
    customers_by_id = {c["id"]: c for c in customers_data}
    criteria_text = (BASE_DIR / "criteria.md").read_text()
    labels = pipeline.load_json(BASE_DIR / "labels.json")["labels"]
    kb_titles = load_kb_titles()

    cache = cache_store.load()
    embed_model_name = pipeline.current_embed_model_name()
    generate_model_name = pipeline.current_generate_model_name()

    kb_articles = pipeline.embed_kb_articles(pipeline.load_kb_articles(), cache, False, embed_model_name)

    results = pipeline.process_requests(
        requests_data, customers_by_id, kb_articles, criteria_text,
        cache, False, embed_model_name, generate_model_name,
    )
    ranked_results = pipeline.rank_results(results)

    hand_rank_by_id = {}
    scored_common = [
        r for r in ranked_results
        if not r["kb_covered"] and r["request"]["id"] in labels
    ]
    hand_order = sorted(
        (r["request"]["id"] for r in scored_common),
        key=lambda rid: labels[rid]["rank"],
    )
    for i, rid in enumerate(hand_order, start=1):
        hand_rank_by_id[rid] = i

    requests_out = []
    for r in ranked_results:
        req = r["request"]
        cust = r["customer"]
        rid = req["id"]
        label = labels.get(rid)
        requests_out.append({
            "id": rid,
            "subject": req["subject"],
            "text": req["description"],
            "type": req.get("type"),
            "submitted_at": req.get("submitted_at"),
            "customer": {
                "id": cust["id"],
                "name": cust["name"],
                "tier": cust["tier"],
                "annual_revenue_usd": cust["annual_revenue_usd"],
            } if cust else None,
            "kb_covered": r["kb_covered"],
            "kb_article": r["kb_article"],
            "kb_article_title": kb_titles.get(r["kb_article"]) if r["kb_article"] else None,
            "kb_similarity": r["kb_similarity"],
            "value": r["value"],
            "effort": r["effort"],
            "risk_score": r["risk_score"],
            "owner": r["owner"],
            "reasoning": r["reasoning"],
            "agent_rank": r["agent_rank"],
            "urgent": (not r["kb_covered"]) and pipeline.is_urgent(r),
            "reference_rank": hand_rank_by_id.get(rid),
            "reference": {
                "value": label.get("value"),
                "effort": label.get("effort"),
                "risk_score": label.get("risk_score"),
                "owner": label.get("owner"),
                "note": label.get("note"),
            } if label else None,
        })

    failures, compared_count = build_failures(ranked_results, labels)

    owners = sorted({r["owner"] for r in ranked_results})

    output = {
        "synthetic": True,
        "generated_note": (
            "All requests, customers and ranks here are synthetic test "
            "data. The reference ranking in labels.json was drafted during "
            "the build with an AI coding assistant and is pending review "
            "by the project owner. This layer only ranks and routes; the "
            "admin decides, the layer only ranks and routes."
        ),
        "config": {
            "kb_similarity_threshold": config.KB_SIMILARITY_THRESHOLD,
            "alert_risk_threshold": config.ALERT_RISK_THRESHOLD,
            "rank_disagreement_threshold": config.RANK_DISAGREEMENT_THRESHOLD,
            "provider": config.PROVIDER,
        },
        "kb_articles": [
            {"id": aid, "title": title} for aid, title in sorted(kb_titles.items())
        ],
        "owners": owners,
        "requests": requests_out,
        "failures": {
            "compared_count": compared_count,
            "disagreements": failures,
        },
    }

    WEB_DATA_DIR.mkdir(parents=True, exist_ok=True)
    (WEB_DATA_DIR / "results.json").write_text(json.dumps(output, indent=2) + "\n")
    print(f"Wrote {WEB_DATA_DIR / 'results.json'} ({len(requests_out)} requests)")


if __name__ == "__main__":
    main()
