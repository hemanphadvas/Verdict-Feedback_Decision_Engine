(function () {
  "use strict";

  var state = { data: null, filters: { owner: "", kb: "", urgentOnly: false } };

  function esc(s) {
    if (s === null || s === undefined) return "";
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function fmtVal(v) {
    return v === null || v === undefined ? "–" : v;
  }

  // ---- Theme ----
  function initTheme() {
    var saved = localStorage.getItem("verdict-theme");
    var theme = saved || "dark";
    document.documentElement.setAttribute("data-theme", theme);
    document.getElementById("theme-toggle").addEventListener("click", function () {
      var current = document.documentElement.getAttribute("data-theme");
      var next = current === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("verdict-theme", next);
    });
  }

  // ---- Tabs ----
  function initTabs() {
    var btns = document.querySelectorAll(".tab-btn");
    btns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        btns.forEach(function (b) {
          b.classList.remove("active");
          b.setAttribute("aria-selected", "false");
        });
        btn.classList.add("active");
        btn.setAttribute("aria-selected", "true");
        document.querySelectorAll(".tab-panel").forEach(function (p) {
          p.classList.remove("active");
        });
        document.getElementById("tab-" + btn.dataset.tab).classList.add("active");
      });
    });
  }

  // ---- Data load ----
  function loadData() {
    return fetch("data/results.json")
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      });
  }

  // ---- Urgent panel ----
  function renderUrgent(data) {
    document.getElementById("urgent-threshold").textContent = data.config.alert_risk_threshold;
    var urgent = data.requests
      .filter(function (r) { return r.urgent; })
      .sort(function (a, b) {
        if (b.risk_score !== a.risk_score) return b.risk_score - a.risk_score;
        return b.value - a.value;
      });
    var list = document.getElementById("urgent-list");
    var empty = document.getElementById("urgent-empty");
    list.innerHTML = "";
    if (urgent.length === 0) {
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    urgent.forEach(function (r) {
      list.appendChild(buildCard(r));
    });
  }

  function ownerBadge(owner) {
    return '<span class="badge badge-owner" data-owner="' + esc(owner) + '">' + esc(owner) + '</span>';
  }

  function buildCard(r) {
    var card = document.createElement("div");
    card.className = "row-card";
    card.innerHTML =
      '<span class="stat-pill danger">' +
        '<span class="caret">▲</span>' + fmtVal(r.risk_score) +
      '</span>' +
      '<div class="row-body">' +
        '<div class="row-top">' +
          '<span class="row-id">' + esc(r.id) + '</span>' +
          ownerBadge(r.owner) +
        '</div>' +
        '<p class="row-subject">' + esc(r.subject) + '</p>' +
        '<div class="row-meta">' +
          '<span>' + (r.customer ? esc(r.customer.name) + ' (T' + r.customer.tier + ')' : 'unknown customer') + '</span>' +
          '<span>value ' + fmtVal(r.value) + ' · effort ' + fmtVal(r.effort) + '</span>' +
        '</div>' +
      '</div>';
    card.addEventListener("click", function () { openDrawer(r); });
    return card;
  }

  // ---- Owner filter options ----
  function populateOwnerFilter(data) {
    var select = document.getElementById("filter-owner");
    data.owners.forEach(function (owner) {
      var opt = document.createElement("option");
      opt.value = owner;
      opt.textContent = owner;
      select.appendChild(opt);
    });
  }

  // ---- Results table ----
  function renderTable(data) {
    var tbody = document.getElementById("results-tbody");
    var empty = document.getElementById("results-empty");
    var f = state.filters;

    var rows = data.requests.filter(function (r) {
      if (f.owner && r.owner !== f.owner) return false;
      if (f.kb === "yes" && !r.kb_covered) return false;
      if (f.kb === "no" && r.kb_covered) return false;
      if (f.urgentOnly && !r.urgent) return false;
      return true;
    });

    rows.sort(function (a, b) {
      var ar = a.agent_rank === null ? Infinity : a.agent_rank;
      var br = b.agent_rank === null ? Infinity : b.agent_rank;
      return ar - br;
    });

    tbody.innerHTML = "";
    if (rows.length === 0) {
      empty.hidden = false;
      return;
    }
    empty.hidden = true;

    rows.forEach(function (r) {
      var tr = document.createElement("tr");
      var rankPillClass = "stat-pill sm" + (r.urgent ? " danger" : "");
      var kbBadge = r.kb_covered
        ? '<span class="badge badge-kb-yes">yes (' + esc(r.kb_article) + ')</span>'
        : '<span class="badge badge-kb-no">no</span>';
      tr.innerHTML =
        '<td><span class="' + rankPillClass + '">' + (r.agent_rank === null ? "–" : r.agent_rank) + '</span></td>' +
        '<td>' + esc(r.id) + '</td>' +
        '<td class="subject-cell">' + esc(r.subject) + '</td>' +
        '<td>' + (r.customer ? esc(r.customer.name) : "unknown") + '</td>' +
        '<td>' + (r.customer ? r.customer.tier : "–") + '</td>' +
        '<td>' + fmtVal(r.value) + '</td>' +
        '<td>' + fmtVal(r.effort) + '</td>' +
        '<td>' + fmtVal(r.risk_score) + '</td>' +
        '<td>' + ownerBadge(r.owner) + '</td>' +
        '<td>' + kbBadge + '</td>' +
        '<td>' + (r.reference_rank === null || r.reference_rank === undefined ? "–" : r.reference_rank) + '</td>';
      tr.addEventListener("click", function () { openDrawer(r); });
      tbody.appendChild(tr);
    });
  }

  function initFilters(data) {
    document.getElementById("filter-owner").addEventListener("change", function (e) {
      state.filters.owner = e.target.value;
      renderTable(data);
    });
    document.getElementById("filter-kb").addEventListener("change", function (e) {
      state.filters.kb = e.target.value;
      renderTable(data);
    });
    document.getElementById("filter-urgent-only").addEventListener("change", function (e) {
      state.filters.urgentOnly = e.target.checked;
      renderTable(data);
    });
  }

  // ---- Detail drawer ----
  function openDrawer(r) {
    var content = document.getElementById("drawer-content");
    var refBlock = "";
    if (r.reference) {
      refBlock =
        '<div class="drawer-section">' +
          '<h4>Reference ranking comparison</h4>' +
          '<div class="ref-compare">' +
            '<div><strong>Agent</strong><br>rank ' + fmtVal(r.agent_rank) +
              ', value ' + fmtVal(r.value) + ', effort ' + fmtVal(r.effort) +
              ', owner ' + esc(r.owner) + '</div>' +
            '<div><strong>Reference</strong><br>rank ' + fmtVal(r.reference_rank) +
              ', value ' + fmtVal(r.reference.value) + ', effort ' + fmtVal(r.reference.effort) +
              ', owner ' + esc(r.reference.owner) + '</div>' +
          '</div>' +
          (r.reference.note ? '<p class="muted">Note: ' + esc(r.reference.note) + '</p>' : '') +
        '</div>';
    }

    var kbBlock = r.kb_covered
      ? '<p>Covered by KB article <strong>' + esc(r.kb_article) + '</strong>' +
        (r.kb_article_title ? ' — "' + esc(r.kb_article_title) + '"' : '') +
        ' (cosine similarity ' + r.kb_similarity + '). Scoring was skipped for this request.</p>'
      : '<p>Not KB-covered (best similarity ' + r.kb_similarity + ', below threshold). Scored by the LLM.</p>';

    var scoresBlock = r.kb_covered
      ? ''
      : '<div class="drawer-section"><h4>Scores</h4><div class="score-grid">' +
          '<div class="score-box"><div class="num">' + fmtVal(r.value) + '</div><div class="label">Value</div></div>' +
          '<div class="score-box"><div class="num">' + fmtVal(r.effort) + '</div><div class="label">Effort</div></div>' +
          '<div class="score-box"><div class="num">' + fmtVal(r.risk_score) + '</div><div class="label">Risk</div></div>' +
        '</div></div>';

    content.innerHTML =
      '<h3>' + esc(r.id) + '</h3>' +
      '<p class="card-subject">' + esc(r.subject) + '</p>' +
      '<div class="drawer-section">' +
        '<h4>Request text</h4>' +
        '<p>' + esc(r.text) + '</p>' +
      '</div>' +
      '<div class="drawer-section">' +
        '<h4>Customer</h4>' +
        '<p>' + (r.customer ? esc(r.customer.name) + ' — tier ' + r.customer.tier + ', annual revenue $' + r.customer.annual_revenue_usd.toLocaleString() : 'unknown') + '</p>' +
      '</div>' +
      '<div class="drawer-section">' +
        '<h4>Knowledge base check</h4>' +
        kbBlock +
      '</div>' +
      scoresBlock +
      '<div class="drawer-section">' +
        '<h4>Routing</h4>' +
        '<p>' + ownerBadge(r.owner) + '</p>' +
      '</div>' +
      '<div class="drawer-section">' +
        '<h4>Reasoning</h4>' +
        '<p>' + esc(r.reasoning) + '</p>' +
      '</div>' +
      refBlock;

    document.getElementById("drawer").hidden = false;
    document.getElementById("drawer-overlay").hidden = false;
  }

  function closeDrawer() {
    document.getElementById("drawer").hidden = true;
    document.getElementById("drawer-overlay").hidden = true;
  }

  function initDrawer() {
    document.getElementById("drawer-close").addEventListener("click", closeDrawer);
    document.getElementById("drawer-overlay").addEventListener("click", closeDrawer);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeDrawer();
    });
  }

  // ---- Failures tab ----
  function renderFailures(data) {
    var summary = document.getElementById("failures-summary");
    var list = document.getElementById("failures-list");
    var empty = document.getElementById("failures-empty");
    var threshold = data.config.rank_disagreement_threshold;
    summary.textContent =
      "Compared " + data.failures.compared_count + " requests present in the reference " +
      "ranking. Threshold: |agent_rank − reference_rank| >= " + threshold + ".";

    list.innerHTML = "";
    var items = data.failures.disagreements;
    if (!items || items.length === 0) {
      empty.hidden = false;
      return;
    }
    empty.hidden = true;

    items.forEach(function (item) {
      var card = document.createElement("div");
      card.className = "panel";
      card.style.padding = "14px 16px";
      card.style.marginBottom = "0";
      card.innerHTML =
        '<div class="row-top">' +
          '<span class="row-id">' + esc(item.id) + '</span>' +
          '<span class="badge badge-owner">Δ rank ' + item.rank_delta + '</span>' +
        '</div>' +
        '<p class="row-subject" style="white-space:normal;">' + esc(item.subject) + '</p>' +
        '<div class="ref-compare">' +
          '<div><strong>Agent</strong>rank ' + item.agent_rank +
            ', value ' + fmtVal(item.agent.value) + ', effort ' + fmtVal(item.agent.effort) +
            ', risk ' + fmtVal(item.agent.risk_score) + ', owner ' + esc(item.agent.owner) + '</div>' +
          '<div><strong>Reference</strong>rank ' + item.hand_rank +
            ', value ' + fmtVal(item.reference.value) + ', effort ' + fmtVal(item.reference.effort) +
            ', owner ' + esc(item.reference.owner) + '</div>' +
        '</div>' + /* strong is display:block via CSS, so no <br> needed */
        '<p class="row-meta" style="margin-top:8px;">' + esc(item.agent.reasoning) + '</p>' +
        (item.reference.note ? '<p class="muted">Reference note: ' + esc(item.reference.note) + '</p>' : '');
      list.appendChild(card);
    });
  }

  // ---- Init ----
  function showLoadError(err) {
    var main = document.querySelector("main");
    var div = document.createElement("div");
    div.className = "panel";
    div.innerHTML = "<h2>Could not load data</h2><p class='muted'>" + esc(err.message) +
      ". If you opened this file directly in a browser, run a local server " +
      "instead, e.g. <code>python -m http.server</code> from the <code>web/</code> " +
      "directory, then open <code>http://localhost:8000/</code>.</p>";
    main.prepend(div);
  }

  document.addEventListener("DOMContentLoaded", function () {
    initTheme();
    initTabs();
    initDrawer();

    loadData()
      .then(function (data) {
        state.data = data;
        populateOwnerFilter(data);
        initFilters(data);
        renderUrgent(data);
        renderTable(data);
        renderFailures(data);
      })
      .catch(showLoadError);
  });
})();
