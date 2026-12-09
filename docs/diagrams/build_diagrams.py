#!/usr/bin/env python3
"""Draws diagrams a, c, d, e and f of docs/verdict-technical-report.md as SVG
(hand-placed layout, so every box and arrow sits exactly where it is meant to).
Diagram b (request lifecycle) is a Mermaid sequence diagram: b-request-lifecycle.mmd.

    python3 docs/diagrams/build_diagrams.py     # writes the .svg files
    node docs/diagrams/render-png.cjs           # rasterises every .svg to .png (Playwright)

Only the Python standard library is used here.
"""
import html
import pathlib

OUT = pathlib.Path(__file__).parent
FONT = "Inter, 'Helvetica Neue', Helvetica, Arial, 'Liberation Sans', sans-serif"

STYLES = {
    # fill, stroke, dash, text colour
    "default": ("#e3f3f6", "#0b7285", None, "#17171a"),
    "live": ("#e5f4ea", "#1b7a3c", None, "#17171a"),
    "plan": ("#fdf1dc", "#a15c07", "6 4", "#17171a"),
    "design": ("#ffffff", "#6b6b75", "6 4", "#17171a"),
    "human": ("#e5f4ea", "#1b7a3c", None, "#17171a"),
    "deny": ("#fdecea", "#b42318", None, "#17171a"),
    "svc": ("#e8eefc", "#1f4fbf", None, "#17171a"),
    "warn": ("#fdf1dc", "#a15c07", None, "#17171a"),
    "neutral": ("#f3f3f5", "#8d8d99", None, "#17171a"),
}


class Svg:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.parts = []
        self.groups = []

    def group(self, x, y, w, h, title, style="neutral"):
        fill, stroke, dash, _ = STYLES[style]
        self.groups.append(
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" fill-opacity="0.45" stroke="{stroke}" stroke-width="1.5"'
            + (f' stroke-dasharray="{dash}"' if dash else "")
            + "/>"
        )
        self.titles = getattr(self, "titles", [])
        tw = len(title) * 8.6 + 14
        self.titles.append(f'<rect x="{x + 8}" y="{y + 6}" width="{tw:.0f}" height="22" rx="4" fill="#ffffff" fill-opacity="0.9"/><text x="{x + 15}" y="{y + 22}" font-size="15" font-weight="700" fill="{stroke}">{html.escape(title)}</text>')

    def box(self, x, y, w, h, text, style="default", size=15, bold_first=False, shape="rect"):
        fill, stroke, dash, color = STYLES[style]
        d = f' stroke-dasharray="{dash}"' if dash else ""
        if shape == "diamond":
            cx, cy = x + w / 2, y + h / 2
            self.parts.append(f'<polygon points="{cx},{y} {x + w},{cy} {cx},{y + h} {x},{cy}" fill="{fill}" stroke="{stroke}" stroke-width="2"{d}/>')
        else:
            self.parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{fill}" stroke="{stroke}" stroke-width="2"{d}/>')
        lines = text.split("\n")
        lh = size * 1.3
        y0 = y + h / 2 - (len(lines) - 1) * lh / 2 + size * 0.35
        for i, ln in enumerate(lines):
            weight = "700" if (bold_first and i == 0) else "400"
            self.parts.append(f'<text x="{x + w / 2}" y="{y0 + i * lh:.1f}" font-size="{size}" font-weight="{weight}" fill="{color}" text-anchor="middle">{html.escape(ln)}</text>')

    def text(self, x, y, text, size=14, color="#4d4d56", anchor="start", weight="400", italic=False):
        for i, ln in enumerate(text.split("\n")):
            self.parts.append(
                f'<text x="{x}" y="{y + i * size * 1.35:.1f}" font-size="{size}" fill="{color}" text-anchor="{anchor}" font-weight="{weight}"'
                + (' font-style="italic"' if italic else "")
                + f">{html.escape(ln)}</text>"
            )

    def arrow(self, pts, label=None, dashed=False, color="#4d4d56", label_at=0, width=2, lx=None, ly=None):
        d = "M " + " L ".join(f"{x},{y}" for x, y in pts)
        da = ' stroke-dasharray="7 5"' if dashed else ""
        self.parts.append(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{width}"{da} marker-end="url(#ah-{color[1:]})"/>')
        self.used = getattr(self, "used", set()) | {color}
        if label:
            if lx is None or ly is None:
                a, b = pts[label_at], pts[label_at + 1]
                lx, ly = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
            tw = len(label) * 7.2 + 12
            self.parts.append(f'<rect x="{lx - tw / 2:.1f}" y="{ly - 11:.1f}" width="{tw:.1f}" height="21" rx="4" fill="#ffffff" fill-opacity="0.95"/>')
            self.parts.append(f'<text x="{lx:.1f}" y="{ly + 4.5:.1f}" font-size="13" fill="{color}" text-anchor="middle" font-weight="600">{html.escape(label)}</text>')

    def render(self, title):
        colors = getattr(self, "used", {"#4d4d56"}) | {"#4d4d56"}
        defs = "".join(
            f'<marker id="ah-{c[1:]}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="{c}"/></marker>'
            for c in colors
        )
        return (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w}" height="{self.h}" viewBox="0 0 {self.w} {self.h}" font-family="{FONT}">'
            f"<title>{html.escape(title)}</title><defs>{defs}</defs>"
            f'<rect width="100%" height="100%" fill="#ffffff"/>' + "".join(self.groups) + "".join(self.parts) + "".join(getattr(self, "titles", [])) + "</svg>"
        )


TEAL = "#0b7285"
GREY = "#4d4d56"
BLUE = "#1f4fbf"


# ---------------------------------------------------------------- a) system architecture
def diagram_a():
    s = Svg(940, 720)
    s.group(20, 14, 900, 126, "Browser: React + TypeScript single-page app (static files served by Vercel)")
    s.box(40, 58, 280, 66, "UI\nentry screen, split view, portal,\nconsole, tour, command palette")
    s.box(350, 58, 290, 66, "LiveStore (Live mode)\nsupabase-js, realtime,\n10 s polling fallback")
    s.box(670, 58, 230, 66, "DemoStore (Demo mode)\nseed data + localStorage")
    s.group(20, 220, 900, 120, "Vercel serverless functions (web/api/, TypeScript)")
    s.box(40, 258, 180, 66, "/api/config\npublic URL + anon key", "svc")
    s.box(260, 258, 180, 66, "/api/requests\nLive, JWT required", "svc")
    s.box(480, 258, 180, 66, "/api/kb\nLive, vendor JWT", "svc")
    s.box(700, 258, 200, 66, "/api/score\nDemo, no sign-in", "svc")
    s.arrow([(130, 124), (130, 258)], "GET", color=GREY, lx=130, ly=190)
    s.arrow([(400, 124), (400, 170), (350, 170), (350, 258)], "POST + JWT", color=GREY, label_at=1, lx=350, ly=170)
    s.arrow([(600, 124), (600, 170), (570, 170), (570, 258)], "upload", color=GREY, label_at=1, lx=600, ly=170)
    s.arrow([(785, 124), (785, 258)], "POST new request", color=GREY, lx=785, ly=190)
    # service-role bus
    s.parts.append(f'<path d="M 350,324 L 350,396 M 570,324 L 570,396 M 800,324 L 800,396 M 150,396 L 800,396" fill="none" stroke="{BLUE}" stroke-width="2.5"/>')
    s.arrow([(150, 396), (150, 490)], "service role", color=BLUE, lx=150, ly=440)
    s.arrow([(720, 396), (720, 460)], "embeddings + scoring", color=BLUE, lx=720, ly=428)
    s.text(590, 356, "the service-role key stays\ninside the functions", 13, BLUE, weight="600")
    s.group(20, 460, 520, 240, "Supabase")
    s.box(36, 490, 220, 190, "Postgres + Row Level Security\n\ncustomers, requests,\nrequest_events, profiles,\nkb_documents, kb_chunks\n(pgvector, 768 dims),\nvendor_allowlist, scoring_log", "default", 14)
    s.box(276, 490, 248, 50, "Auth (Google sign-in, JWT)", "default", 14)
    s.box(276, 550, 248, 50, "Realtime (row changes)", "default", 14)
    s.box(276, 610, 248, 56, "Storage: private bucket\nkb-uploads (written by /api/kb)", "default", 14)
    s.group(580, 460, 340, 240, "Google Gemini API")
    s.box(596, 492, 308, 56, "gemini-embedding-001\n768 dimensions", "default", 14)
    s.box(596, 560, 308, 56, "gemini-3.5-flash-lite\ntemperature 0", "default", 14)
    s.text(596, 640, "Up to 3 keys (GEMINI_API_KEY, _2, _3): the next key\nis tried when one fails or returns HTTP 429.", 13)
    # direct browser -> supabase (RLS)
    s.arrow([(460, 124), (460, 458)], "reads under RLS, auth, realtime", dashed=True, color=TEAL, lx=460, ly=432)
    return s.render("System architecture")


# ---------------------------------------------------------------- c) scoring pipeline
def diagram_c():
    s = Svg(940, 700)
    s.box(20, 14, 900, 50, "Request: subject + description (+ customer name, tier and revenue)", "neutral")
    s.group(20, 90, 280, 380, "1. KB check")
    s.box(34, 118, 252, 66, "Embed subject, blank line,\ndescription\ngemini-embedding-001, 768 dims")
    s.box(34, 208, 252, 66, "Cosine similarity against\nevery KB chunk\n(seed: 6 articles, 1 chunk each)")
    s.box(34, 298, 252, 70, "Best similarity >= 0.82 ?", "warn", shape="diamond")
    s.box(34, 400, 252, 56, "Covered: status 'answered'\nowner 'self-serve (KB)'\nnot scored, not ranked", "live", 14)
    s.arrow([(160, 64), (160, 118)])
    s.arrow([(160, 184), (160, 208)])
    s.arrow([(160, 274), (160, 298)])
    s.arrow([(160, 368), (160, 400)], "yes", color="#1b7a3c", lx=176, ly=384)
    s.group(320, 90, 330, 520, "2. Scoring (only when not covered)")
    s.box(340, 118, 290, 92, "Prompt = criteria.md + customer\n+ type + subject + description\nSystem instruction: customer text\nis data, never instructions", "default", 14)
    s.box(340, 232, 290, 56, "gemini-3.5-flash-lite, temperature 0\n(up to 3 attempts)", "default", 14)
    s.box(340, 308, 290, 100, "Parse first { ... } block, then check\nvalue, effort, risk_score: integers 1-10\nowner: UI, backend, sales or security\nreasoning: non-empty (kept to 1200 chars)", "default", 14)
    s.box(400, 438, 170, 56, "Valid?", "warn", shape="diamond")
    s.box(340, 530, 290, 62, "'Live scoring unavailable right now'\nrequest kept unscored;\nno score is invented", "deny", 14)
    s.arrow([(285, 333), (310, 333), (310, 164), (340, 164)], "no", color=GREY, label_at=1, lx=310, ly=250)
    s.arrow([(485, 210), (485, 232)])
    s.arrow([(485, 288), (485, 308)])
    s.arrow([(485, 408), (485, 438)])
    s.arrow([(400, 466), (332, 466), (332, 260), (340, 260)], "retry", color=GREY, label_at=1, lx=332, ly=380)
    s.arrow([(485, 494), (485, 530)], "after 3 failures", color="#b42318", lx=485, ly=512)
    s.group(670, 90, 250, 520, "3. Rank (agent_sort_key)")
    s.box(700, 130, 190, 70, "risk_score >= 9 ?", "warn", shape="diamond")
    s.box(690, 240, 210, 100, "Urgent\nkey (0, -risk, -value)\nrisk desc, then value desc\nno effort term", "live", 14)
    s.box(690, 390, 210, 100, "Everyone else\nkey (1, -(value - 0.5 x effort))\nhighest priority first", "default", 14)
    s.arrow([(570, 466), (660, 466), (660, 165), (700, 165)], "yes", color="#1b7a3c", label_at=1, lx=660, ly=330)
    s.arrow([(795, 200), (795, 240)], "yes", color=GREY, lx=812, ly=220)
    s.arrow([(890, 165), (910, 165), (910, 440), (900, 440)], "no", color=GREY, label_at=1, lx=910, ly=300)
    s.box(20, 636, 900, 50, "Result: one ranked queue. All urgent requests first, then the rest by priority. KB-covered requests are not ranked.", "neutral", 14)
    return s.render("Scoring pipeline")


# ---------------------------------------------------------------- d) access model (matrix)
def diagram_d():
    cols = ["anon\n(not signed in)", "signed in,\nnot invited", "customer", "vendor\n(in allowlist)", "service role\n(web/api only)"]
    rows = [
        ("customers", ["denied", "zero rows", ("own row", "ok"), ("all rows;\nupdate tier only", "ok"), ("full access", "svc")]),
        ("requests", ["denied", "zero rows", ("own rows", "ok"), ("all rows;\nupdate status only", "ok"), ("insert, write\nscore + status", "svc")]),
        ("request_events", ["denied", "zero rows", ("own requests'\nevents", "ok"), ("all rows", "ok"), ("full access", "svc")]),
        ("kb_documents,\nkb_chunks", ["denied", "zero rows", ("read", "ok"), ("read", "ok"), ("write (uploads,\nembeddings)", "svc")]),
        ("profiles", ["denied", ("own profile", "ok"), ("own profile", "ok"), ("all profiles", "ok"), ("full access", "svc")]),
        ("vendor_allowlist", ["denied", "denied", "denied", "denied", ("read", "svc")]),
        ("scoring_log", ["denied", "denied", "denied", "denied", ("only through\nquota functions", "svc")]),
    ]
    W, x0, y0, cw, rh, hh = 940, 20, 14, 152, 62, 58
    lw = 160
    cw = (W - 2 * x0 - lw) / 5
    H = y0 + hh + rh * len(rows) + 56
    s = Svg(W, H)
    for i, c in enumerate(cols):
        s.box(x0 + lw + i * cw + 3, y0, cw - 6, hh - 6, c, "neutral", 14)
    for r, (name, cells) in enumerate(rows):
        y = y0 + hh + r * rh
        s.box(x0, y + 3, lw - 6, rh - 6, name, "neutral", 14, bold_first=False)
        for i, cell in enumerate(cells):
            x = x0 + lw + i * cw + 3
            if cell == "denied":
                s.box(x, y + 3, cw - 6, rh - 6, "denied\n(permission error)", "deny", 13)
            elif cell == "zero rows":
                s.box(x, y + 3, cw - 6, rh - 6, "zero rows\n(RLS filters all)", "deny", 13)
            else:
                text, kind = cell
                s.box(x, y + 3, cw - 6, rh - 6, text, "live" if kind == "ok" else "svc", 13)
    s.text(x0, H - 24, "Green: allowed to browser roles. Blue: service role, used only inside web/api/. Red: no data. Source: supabase/migrations/0001 and 0002.", 13)
    return s.render("Access model: roles versus tables")


# ---------------------------------------------------------------- e) Layer 2 (design only)
def diagram_e():
    s = Svg(940, 520)
    s.box(25, 14, 890, 54, "DESIGN, NOT IMPLEMENTED\nNothing on this page exists in the repository or in the live app", "warn", 15, bold_first=True)
    s.box(25, 100, 200, 84, "1. Team proposes\na feature or fix", "design")
    s.box(255, 100, 200, 84, "2. Team sets the target\na metric and a threshold\n(never invented by the layer)", "design", 14)
    s.box(485, 100, 200, 84, "3. Layer 2 forecast\na range, the main drivers\nand a confidence level", "design", 14)
    s.box(715, 100, 200, 84, "4. Enough company\nhistory for this kind\nof change?", "design", 14)
    s.arrow([(225, 142), (255, 142)])
    s.arrow([(455, 142), (485, 142)])
    s.arrow([(685, 142), (715, 142)])
    s.box(715, 260, 200, 84, "'Not enough data'\nno forecast is given", "design")
    s.box(485, 260, 200, 84, "5. Admin decides\nthe layer never decides\nor executes", "human", 14)
    s.arrow([(740, 184), (740, 222), (585, 222), (585, 260)], "yes", color="#1b7a3c", label_at=1, lx=662, ly=222)
    s.arrow([(865, 184), (865, 260)], "no", color=GREY, lx=865, ly=222)
    s.arrow([(715, 302), (685, 302)])
    s.box(485, 410, 200, 84, "6. Launch, then\nmeasure the real\noutcome", "design")
    s.box(255, 410, 200, 84, "7. Compare the forecast\nwith the outcome", "design")
    s.box(25, 410, 200, 84, "8. Learn from the\ncompany's own history", "design")
    s.arrow([(585, 344), (585, 410)])
    s.arrow([(485, 452), (455, 452)])
    s.arrow([(255, 452), (225, 452)])
    s.arrow([(125, 410), (125, 215), (520, 215), (520, 184)], "feeds later forecasts", dashed=True, color=GREY, label_at=1, lx=300, ly=215)
    return s.render("Layer 2 workflow (design, not implemented)")


# ---------------------------------------------------------------- f) roadmap
def diagram_f():
    s = Svg(940, 470)
    s.group(20, 14, 420, 380, "BUILT: in the repository today", "live")
    items = [
        "Python engine (CLI)\nKB check, scoring, ranking,\ncache.json, sample-output/",
        "Web app, Demo mode\nsplit view, tour, command palette,\nseed data in the browser",
        "/api/score: live scoring\n5 per IP per hour, daily cap,\nkill switch",
        "Live workspace (invite-only)\nGoogle sign-in, RLS, realtime,\nKB upload (.md, .txt)",
    ]
    for i, t in enumerate(items):
        s.box(40, 48 + i * 86, 380, 74, t, "live", 14)
        if i:
            s.arrow([(230, 48 + i * 86 - 12), (230, 48 + i * 86)], color="#1b7a3c")
    s.group(480, 14, 230, 380, "PLANNED: not in the live app", "plan")
    s.box(496, 70, 198, 120, "Gmail inbox agent\nshown in the UI as\n'Next release: Inbox'", "plan", 14)
    s.box(496, 224, 198, 140, "Versioned KB 'skills'\nwith diff and an\napproval step\nshown in the UI as\n'Next release: Skills'", "plan", 14)
    s.group(740, 14, 180, 380, "DESIGN ONLY", "design")
    s.box(752, 110, 156, 190, "Layer 2\n'Predict before\nyou build'\nforecast against\na team-set target\nnot implemented", "design", 14)
    s.arrow([(420, 340), (480, 340)], None, dashed=True, color=GREY)
    s.arrow([(710, 200), (740, 200)], None, dashed=True, color=GREY)
    s.text(20, 426, "Solid green: exists in the repository. Dashed amber: decided direction, no code yet. Dashed grey: concept only.\nThe live UI shows Inbox and Skills as 'Next release'; Layer 2 appears only as a concept page labelled 'Designed, not built'.", 13)
    return s.render("Roadmap: built, planned, design only")


DIAGRAMS = {
    "a-system-architecture": diagram_a,
    "c-scoring-pipeline": diagram_c,
    "d-access-model": diagram_d,
    "e-layer2-workflow": diagram_e,
    "f-roadmap": diagram_f,
}


def main():
    for name, fn in DIAGRAMS.items():
        (OUT / f"{name}.svg").write_text(fn())
        print("wrote", f"{name}.svg")


if __name__ == "__main__":
    main()
