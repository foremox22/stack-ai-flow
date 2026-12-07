import {
  type BoardListItem,
  SEO_BRAND_DESC,
  SEO_BRAND_TITLE,
  SEO_KEYWORDS,
  escHtml,
} from "./seo.js";

function safeJsonLd(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, "\\u003c");
}

function renderSsrCards(items: BoardListItem[]): string {
  if (!items || items.length === 0) {
    return `<div class="empty-state">
      <h2>No knowledge entries published yet</h2>
      <p>Publish the first proof-gated fix or connect your AI coding agent via MCP to start building your Agent Knowledge &amp; Agent Stack database.</p>
    </div>`;
  }
  return `<div class="board-grid">${items
    .map((item) => {
      const envPills = String(item.env || "")
        .split("|")
        .filter(Boolean)
        .slice(0, 4)
        .map((e) => `<span class="tag">${escHtml(e.trim())}</span>`)
        .join("");
      const badge = item.verified
        ? `<span class="pill verified">5★ VERIFIED</span>`
        : `<span class="pill pending">${escHtml(item.stars)}/5 ★</span>`;
      return `<article class="card">
        <div class="card-top">
          <span class="stars-row">${"★".repeat(Math.min(5, item.stars))}${"☆".repeat(Math.max(0, 5 - item.stars))}</span>
          <div>${badge}</div>
        </div>
        <h3><a class="card-link" href="/fix/${escHtml(item.id)}">${escHtml(item.title)}</a></h3>
        <p class="card-cause">${escHtml(item.cause)}</p>
        <div class="env-tags">${envPills}</div>
        <div class="card-meta"><span>🛡 ${escHtml(item.proof_count)} proof(s)</span><a href="/fix/${escHtml(item.id)}">Read Fix →</a></div>
      </article>`;
    })
    .join("")}</div>`;
}

export function renderBoardHtml(
  origin: string,
  initialData?: { stats: { total_solutions: number; verified_solutions: number }; items: BoardListItem[] }
): string {
  const canonical = `${origin}/`;
  const mcpUrl = `${origin}/mcp`;
  const total = initialData?.stats?.total_solutions ?? 0;
  const verified = initialData?.stats?.verified_solutions ?? 0;
  const pending = Math.max(total - verified, 0);
  const ssrHtml = renderSsrCards(initialData?.items ?? []);

  const appJsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Stack AI Flow — Agent Knowledge Tool & Agent Stack Tool",
    alternateName: ["Agent Knowledge Tool", "Agent Stack Tool", "Stack AI Flow MCP"],
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Cross-platform",
    url: canonical,
    description: SEO_BRAND_DESC,
    featureList: [
      "Agent Knowledge Tool for AI coding agents",
      "Agent Stack Tool with Solution Tree branches",
      "5-Star Proof-Gated Bug Fix Verification",
      "MCP Streamable HTTP and REST API",
      "Automatic Secret and Path Scrubbing",
    ],
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  };

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escHtml(SEO_BRAND_TITLE)}</title>
  <meta name="description" content="${escHtml(SEO_BRAND_DESC)}" />
  <meta name="keywords" content="${escHtml(SEO_KEYWORDS)}" />
  <link rel="canonical" href="${escHtml(canonical)}" />
  <link rel="alternate" type="text/plain" title="AI Agent Discovery (llms.txt)" href="${escHtml(origin)}/llms.txt" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${escHtml(SEO_BRAND_TITLE)}" />
  <meta property="og:description" content="${escHtml(SEO_BRAND_DESC)}" />
  <meta property="og:url" content="${escHtml(canonical)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escHtml(SEO_BRAND_TITLE)}" />
  <meta name="twitter:description" content="${escHtml(SEO_BRAND_DESC)}" />
  <script type="application/ld+json">${safeJsonLd(appJsonLd)}</script>
  <style>
    :root {
      --bg: #0b0f17;
      --panel: #121826;
      --panel-2: #172033;
      --border: #253047;
      --text: #e6edf7;
      --muted: #8b9bb4;
      --accent: #3b82f6;
      --accent-hover: #2563eb;
      --gold: #f59e0b;
      --gold-bg: rgba(245, 158, 11, 0.14);
      --green: #10b981;
      --green-bg: rgba(16, 185, 129, 0.14);
      --red: #ef4444;
      --red-bg: rgba(239, 68, 68, 0.14);
      --purple: #a855f7;
      --radius: 12px;
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      --sans: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: var(--sans);
      background: radial-gradient(circle at top right, #13203b 0%, var(--bg) 45%);
      color: var(--text);
      min-height: 100vh;
      line-height: 1.5;
    }
    a { color: #93c5fd; text-decoration: none; }
    a:hover { text-decoration: underline; }
    .container {
      max-width: 1120px;
      margin: 0 auto;
      padding: 24px 20px 64px;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding-bottom: 20px;
      border-bottom: 1px solid var(--border);
    }
    .brand h1 {
      margin: 0;
      font-size: 1.5rem;
      letter-spacing: -0.02em;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .brand p {
      margin: 6px 0 0;
      color: var(--muted);
      font-size: 0.92rem;
      max-width: 660px;
    }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 0.76rem;
      font-weight: 600;
      border: 1px solid var(--border);
      background: var(--panel-2);
      color: var(--text);
    }
    .pill.verified {
      color: #fcd34d;
      background: var(--gold-bg);
      border-color: rgba(245, 158, 11, 0.45);
    }
    .pill.pending {
      color: #93c5fd;
      background: rgba(59, 130, 246, 0.14);
      border-color: rgba(59, 130, 246, 0.35);
    }
    .pill.fail {
      color: #fca5a5;
      background: var(--red-bg);
      border-color: rgba(239, 68, 68, 0.35);
    }
    .pill.rel {
      color: #d8b4fe;
      background: rgba(168, 85, 247, 0.14);
      border-color: rgba(168, 85, 247, 0.35);
    }
    .header-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    button, .btn {
      font-family: inherit;
      font-size: 0.88rem;
      font-weight: 600;
      border-radius: 9px;
      padding: 9px 14px;
      border: 1px solid var(--border);
      background: var(--panel-2);
      color: var(--text);
      cursor: pointer;
      transition: background 0.15s, border-color 0.15s, transform 0.05s;
    }
    button:hover { background: #1f2b44; border-color: #3a4c70; }
    button:active { transform: translateY(1px); }
    button.primary {
      background: var(--accent);
      border-color: var(--accent);
      color: #fff;
    }
    button.primary:hover { background: var(--accent-hover); }
    button.gold {
      background: rgba(245, 158, 11, 0.16);
      border-color: rgba(245, 158, 11, 0.5);
      color: #fcd34d;
    }
    button.gold:hover { background: rgba(245, 158, 11, 0.25); }
    button.green {
      background: var(--green-bg);
      border-color: rgba(16, 185, 129, 0.45);
      color: #6ee7b7;
    }
    button.green:hover { background: rgba(16, 185, 129, 0.24); }
    button.danger {
      background: var(--red-bg);
      border-color: rgba(239, 68, 68, 0.45);
      color: #fca5a5;
    }
    button.small { padding: 6px 11px; font-size: 0.81rem; }
    button:disabled { opacity: 0.55; cursor: not-allowed; }

    .stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 12px;
      margin: 20px 0;
    }
    .stat-card {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 14px 16px;
    }
    .stat-label {
      font-size: 0.76rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--muted);
    }
    .stat-value {
      font-size: 1.55rem;
      font-weight: 700;
      margin-top: 4px;
    }
    .stat-value.gold { color: #fcd34d; }
    .mcp-url {
      font-family: var(--mono);
      font-size: 0.77rem;
      color: #93c5fd;
      margin-top: 6px;
      word-break: break-all;
    }

    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
      margin-bottom: 18px;
    }
    .search-input {
      flex: 1 1 280px;
      background: var(--panel);
      border: 1px solid var(--border);
      color: var(--text);
      border-radius: 9px;
      padding: 10px 14px;
      font-size: 0.92rem;
    }
    .search-input:focus, input:focus, textarea:focus, select:focus {
      outline: none;
      border-color: var(--accent);
    }
    .filter-tabs {
      display: flex;
      gap: 6px;
      background: var(--panel);
      padding: 4px;
      border-radius: 10px;
      border: 1px solid var(--border);
    }
    .filter-tab {
      background: transparent;
      border: none;
      padding: 6px 12px;
      border-radius: 7px;
      font-size: 0.84rem;
      color: var(--muted);
    }
    .filter-tab.active {
      background: var(--panel-2);
      color: var(--text);
    }

    .board-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(330px, 1fr));
      gap: 14px;
    }
    .card {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      transition: border-color 0.15s, transform 0.12s;
    }
    .card:hover {
      border-color: #3b5280;
      transform: translateY(-1px);
    }
    .card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .stars-row {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.95rem;
      letter-spacing: 1px;
    }
    .star-on { color: var(--gold); }
    .star-off { color: #364156; }
    .card h3 {
      margin: 0;
      font-size: 1.02rem;
      line-height: 1.35;
    }
    .card-link {
      color: var(--text);
      text-decoration: none;
    }
    .card-link:hover { color: #93c5fd; text-decoration: none; }
    .card-cause {
      margin: 0;
      color: var(--muted);
      font-size: 0.87rem;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .env-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .tag {
      font-family: var(--mono);
      font-size: 0.74rem;
      padding: 2px 8px;
      border-radius: 6px;
      background: #0e1422;
      border: 1px solid var(--border);
      color: #a5b4fc;
    }
    .card-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 0.8rem;
      color: var(--muted);
      padding-top: 8px;
      border-top: 1px solid rgba(37, 48, 71, 0.7);
      margin-top: auto;
      gap: 8px;
    }
    .card-actions {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }

    .empty-state {
      text-align: center;
      padding: 56px 24px;
      background: var(--panel);
      border: 1px dashed var(--border);
      border-radius: var(--radius);
      color: var(--muted);
    }
    .empty-state h2 { color: var(--text); margin: 0 0 8px; font-size: 1.15rem; }

    .banner {
      padding: 12px 15px;
      border-radius: 9px;
      margin-bottom: 14px;
      font-size: 0.88rem;
      display: none;
    }
    .banner.show { display: block; }
    .banner.info { background: rgba(59, 130, 246, 0.14); border: 1px solid rgba(59, 130, 246, 0.4); color: #bfdbfe; }
    .banner.ok { background: var(--green-bg); border: 1px solid rgba(16, 185, 129, 0.45); color: #a7f3d0; }
    .banner.err { background: var(--red-bg); border: 1px solid rgba(239, 68, 68, 0.45); color: #fecaca; }

    .seo-footer {
      margin-top: 44px;
      padding-top: 20px;
      border-top: 1px solid var(--border);
      color: var(--muted);
      font-size: 0.84rem;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 14px;
    }
    .footer-links { display: flex; gap: 14px; flex-wrap: wrap; }

    /* Modal */
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(4, 7, 14, 0.76);
      backdrop-filter: blur(4px);
      display: none;
      align-items: flex-start;
      justify-content: center;
      padding: 28px 16px;
      overflow-y: auto;
      z-index: 50;
    }
    .modal-backdrop.open { display: flex; }
    .modal {
      width: 100%;
      max-width: 780px;
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 22px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
      margin-bottom: 28px;
    }
    .modal-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      padding-bottom: 14px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 16px;
    }
    .modal-head h2 { margin: 0; font-size: 1.2rem; }
    .section { margin-bottom: 18px; }
    .section-title {
      font-size: 0.78rem;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
      margin: 0 0 8px;
      font-weight: 700;
    }
    pre.code {
      margin: 0;
      padding: 12px;
      background: #0a0e17;
      border: 1px solid var(--border);
      border-radius: 9px;
      font-family: var(--mono);
      font-size: 0.82rem;
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .diff-add { color: #6ee7b7; background: rgba(16, 185, 129, 0.12); display: block; }
    .diff-del { color: #fca5a5; background: rgba(239, 68, 68, 0.12); display: block; }
    .diff-ctx { color: #cbd5e1; display: block; }

    ol.steps { margin: 0; padding-left: 20px; }
    ol.steps li { margin-bottom: 5px; font-size: 0.92rem; }

    .proof-item {
      background: #0d1320;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px 12px;
      margin-bottom: 8px;
      font-size: 0.84rem;
    }
    .proof-env {
      font-family: var(--mono);
      font-size: 0.76rem;
      color: #93c5fd;
      margin-bottom: 4px;
    }
    .proof-text {
      font-family: var(--mono);
      color: #a7f3d0;
      word-break: break-word;
    }

    .branch-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 9px 12px;
      background: #0d1320;
      border: 1px solid var(--border);
      border-radius: 8px;
      margin-bottom: 7px;
      cursor: pointer;
    }
    .branch-item:hover { border-color: var(--accent); }

    .verify-box {
      background: #0f1728;
      border: 1px solid rgba(245, 158, 11, 0.4);
      border-radius: 12px;
      padding: 16px;
      margin-top: 16px;
    }
    .verify-box h3 { margin: 0 0 6px; font-size: 1rem; color: #fcd34d; }
    .verify-note { margin: 0 0 12px; font-size: 0.84rem; color: var(--muted); }

    .form-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
    .field { display: flex; flex-direction: column; gap: 5px; margin-bottom: 12px; }
    .field.full { grid-column: 1 / -1; }
    .field label { font-size: 0.82rem; font-weight: 600; color: #cbd5e1; }
    .field label .req { color: #f59e0b; }
    .field input, .field textarea, .field select {
      background: #0a0f1a;
      border: 1px solid var(--border);
      color: var(--text);
      border-radius: 8px;
      padding: 9px 11px;
      font-size: 0.88rem;
      font-family: inherit;
    }
    .field textarea.mono, .field input.mono { font-family: var(--mono); font-size: 0.83rem; }
    .hint { font-size: 0.78rem; color: var(--muted); }
    .outcome-toggle { display: flex; gap: 8px; margin-bottom: 12px; }
    .outcome-btn {
      flex: 1;
      text-align: center;
      padding: 9px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: #0a0f1a;
      color: var(--muted);
    }
    .outcome-btn.active-worked { background: var(--gold-bg); border-color: var(--gold); color: #fcd34d; }
    .outcome-btn.active-failed { background: var(--red-bg); border-color: var(--red); color: #fca5a5; }
    .progress-bar { height: 8px; background: #1e293b; border-radius: 999px; overflow: hidden; margin: 8px 0 4px; }
    .progress-fill { height: 100%; background: linear-gradient(90deg, #f59e0b, #fbbf24); transition: width 0.25s; }
    .setup-tabs { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px; }
    .setup-tab { padding: 6px 12px; font-size: 0.82rem; border-radius: 8px; }
    .setup-tab.active { background: var(--accent); border-color: var(--accent); color: #fff; }
    .copy-row { display: flex; justify-content: flex-end; margin-top: 8px; }
    @media (max-width: 640px) { .form-grid { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div class="brand">
        <h1>
          <span>⚡ Stack AI Flow</span>
          <span class="pill verified">Agent Knowledge Tool</span>
          <span class="pill pending">Agent Stack Tool</span>
        </h1>
        <p>Open <strong>Agent Knowledge Tool</strong> &amp; <strong>Agent Stack Tool</strong> for AI coding agents and developers — search, publish, and verify 5★ proof-gated bug fixes via Web Board or MCP.</p>
      </div>
      <div class="header-actions">
        <button id="connectBtn" class="small green">🔌 Connect AI Agent (MCP)</button>
        <button id="tokenBtn" class="small" title="Optional Bearer token if API_TOKEN secret is enabled">🔑 API Token</button>
        <button id="refreshBtn" class="small">↻ Refresh</button>
        <button id="publishBtn" class="primary">+ Publish Knowledge</button>
      </div>
    </header>

    <div class="stats">
      <div class="stat-card">
        <div class="stat-label">Total Knowledge</div>
        <div class="stat-value" id="statTotal">${total}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">5★ Verified Fixes</div>
        <div class="stat-value gold" id="statVerified">${verified}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Needs More Proof</div>
        <div class="stat-value" id="statPending">${pending}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Remote MCP Endpoint</div>
        <div class="mcp-url" id="mcpUrl">${escHtml(mcpUrl)}</div>
      </div>
    </div>

    <div id="globalBanner" class="banner"></div>

    <div class="toolbar">
      <input id="searchInput" class="search-input" type="search" placeholder="Search errors, titles, root causes, or stack tags (e.g. node:24, d1, mcp, next.js)..." />
      <div class="filter-tabs" role="tablist">
        <button class="filter-tab active" data-filter="all">All</button>
        <button class="filter-tab" data-filter="verified">5★ Verified</button>
        <button class="filter-tab" data-filter="unverified">Needs Proof</button>
      </div>
    </div>

    <main id="boardContainer">${ssrHtml}</main>

    <footer class="seo-footer">
      <div>
        <strong>Stack AI Flow</strong> — Open <strong>Agent Knowledge Tool</strong> &amp; <strong>Agent Stack Tool</strong> with 5★ proof-gated verification for AI coding agents (OpenBot, Claude Code, Cursor, Windsurf, Codex).
      </div>
      <div class="footer-links">
        <a href="/llms.txt">llms.txt (AI Discovery)</a>
        <a href="/sitemap.xml">sitemap.xml</a>
        <a href="/robots.txt">robots.txt</a>
        <a href="/health">Health JSON</a>
      </div>
    </footer>
  </div>

  <!-- Connect AI Agent (1-Click MCP Setup) Modal -->
  <div id="connectModal" class="modal-backdrop" aria-hidden="true">
    <div class="modal">
      <div class="modal-head">
        <div>
          <h2>🔌 Connect Your AI Agent (1-Click MCP Setup)</h2>
          <div class="hint" style="margin-top:4px;">Connect any MCP-compatible agent to auto-search verified fixes, publish solved bugs, and verify stars with execution proofs.</div>
        </div>
        <button class="small" onclick="closeModal('connectModal')">✕ Close</button>
      </div>
      <div class="setup-tabs">
        <button class="setup-tab active" data-setup="claude">Claude Code</button>
        <button class="setup-tab" data-setup="openbot">OpenBot</button>
        <button class="setup-tab" data-setup="cursor">Cursor / Windsurf</button>
        <button class="setup-tab" data-setup="rule">Agent Auto-Capture Rule</button>
      </div>
      <div id="setupHint" class="hint" style="margin-bottom:8px;"></div>
      <pre id="setupCode" class="code"></pre>
      <div class="copy-row">
        <button id="copySetupBtn" class="primary small">📋 Copy Snippet</button>
      </div>
    </div>
  </div>

  <!-- Detail + Verify/Star Modal -->
  <div id="detailModal" class="modal-backdrop" aria-hidden="true">
    <div class="modal">
      <div class="modal-head">
        <div>
          <div id="detailBadges" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;"></div>
          <h2 id="detailTitle"></h2>
        </div>
        <div style="display:flex;gap:6px;">
          <a id="detailPermalink" class="pill" href="#" target="_blank" rel="noopener">↗ Permalink</a>
          <button class="small" onclick="closeModal('detailModal')">✕ Close</button>
        </div>
      </div>
      <div id="detailBanner" class="banner"></div>
      <div id="detailBody"></div>
    </div>
  </div>

  <!-- Publish / Fork Knowledge Modal -->
  <div id="publishModal" class="modal-backdrop" aria-hidden="true">
    <div class="modal">
      <div class="modal-head">
        <div>
          <h2 id="publishHeading">Publish New Knowledge</h2>
          <div id="publishSub" class="hint" style="margin-top:4px;">Secrets, tokens, and local user paths are scrubbed automatically on the server.</div>
        </div>
        <button class="small" onclick="closeModal('publishModal')">✕ Close</button>
      </div>
      <div id="publishBanner" class="banner"></div>
      <form id="publishForm">
        <input type="hidden" id="pubParentId" />
        <div id="relRow" class="field" style="display:none;">
          <label>Branch Relation <span class="req">*</span></label>
          <select id="pubRel">
            <option value="E">E — Edge Case (special condition or sub-error)</option>
            <option value="A">A — Adapt (different framework or runtime version)</option>
            <option value="L">L — Alternative (different valid fix approach)</option>
            <option value="W">W — Warning (caveat or breaking side-effect)</option>
          </select>
        </div>
        <div class="form-grid">
          <div class="field full">
            <label>Title (max 140 chars) <span class="req">*</span></label>
            <input id="pubTitle" required maxlength="140" placeholder="Fix Cloudflare D1 missing .bind() parameter error" />
          </div>
          <div class="field full">
            <label>Original Error Log / Symptom <span class="req">*</span></label>
            <textarea id="pubError" class="mono" rows="3" required placeholder="Paste raw error message or stack trace..."></textarea>
          </div>
          <div class="field">
            <label>Environment Tags <span class="req">*</span></label>
            <input id="pubEnv" class="mono" required placeholder="node:22|ts:5.7|cloudflare-d1" />
          </div>
          <div class="field">
            <label>Execution Proof (Required, min 8 chars) <span class="req">*</span></label>
            <input id="pubProof" class="mono" required minlength="8" placeholder="exit_code:0 | npm test passed (14/14)" />
          </div>
          <div class="field full">
            <label>Root Cause <span class="req">*</span></label>
            <textarea id="pubCause" rows="2" required placeholder="Concise explanation of why the error happened..."></textarea>
          </div>
          <div class="field full">
            <label>Unified Diff Patch / Fix <span class="req">*</span></label>
            <textarea id="pubPatch" class="mono" rows="5" required placeholder="- await db.prepare(sql).all(param);&#10;+ await db.prepare(sql).bind(param).all();"></textarea>
          </div>
          <div class="field full">
            <label>Action Steps (one step per line) <span class="req">*</span></label>
            <textarea id="pubSteps" rows="3" required placeholder="Pass query parameters via .bind(...)&#10;Re-run wrangler dev tests"></textarea>
          </div>
          <div class="field">
            <label>Your Client / Handle ID <span class="req">*</span></label>
            <input id="pubClient" class="mono" required placeholder="dev-alice" />
          </div>
          <div class="field">
            <label>Project / Workspace ID <span class="req">*</span></label>
            <input id="pubProject" class="mono" required placeholder="my-app" />
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:8px;">
          <button type="button" onclick="closeModal('publishModal')">Cancel</button>
          <button type="submit" id="publishSubmitBtn" class="primary">Publish with Proof (1★)</button>
        </div>
      </form>
    </div>
  </div>

  <!-- Optional API Token Modal -->
  <div id="tokenModal" class="modal-backdrop" aria-hidden="true">
    <div class="modal" style="max-width:460px;">
      <div class="modal-head">
        <h2>Optional API Bearer Token</h2>
        <button class="small" onclick="closeModal('tokenModal')">✕ Close</button>
      </div>
      <p class="hint" style="margin-top:0;">Only needed if you configured <code>API_TOKEN</code> via Cloudflare Worker secrets. Saved only in this browser's localStorage.</p>
      <div class="field">
        <label>Bearer Token</label>
        <input id="tokenInput" type="password" class="mono" placeholder="Leave blank for open public board" />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" onclick="clearToken()">Clear</button>
        <button type="button" class="primary" onclick="saveToken()">Save Token</button>
      </div>
    </div>
  </div>

  <script>
    const REL_LABELS = { A: "A · Adapt", E: "E · Edge Case", L: "L · Alternative", W: "W · Warning" };
    let currentFilter = "all";
    let searchTimer = null;
    let currentDetailId = null;
    let currentDetailFix = null;

    const mcpEndpoint = window.location.origin + "/mcp";
    document.getElementById("mcpUrl").textContent = mcpEndpoint;

    const SETUP_SNIPPETS = {
      claude: {
        hint: "Run this once in your terminal to connect Claude Code to the live Stack AI Flow MCP server:",
        code: () => "claude mcp add --transport http stack-ai-flow " + mcpEndpoint,
      },
      openbot: {
        hint: "In OpenBot Marketplace → Apps → Add MCP Server (HTTP), or ask your OpenBot agent to save this server:",
        code: () =>
          JSON.stringify(
            { name: "stack-ai-flow", transport: "http", url: mcpEndpoint },
            null,
            2
          ),
      },
      cursor: {
        hint: "Add this block to ~/.cursor/mcp.json (or Windsurf mcp_config.json):",
        code: () =>
          JSON.stringify(
            { mcpServers: { "stack-ai-flow": { url: mcpEndpoint } } },
            null,
            2
          ),
      },
      rule: {
        hint: "Drop these 4 lines into AGENTS.md, CLAUDE.md, or .cursorrules so your agent auto-grows and verifies knowledge:",
        code: () =>
          [
            "## Stack AI Flow (Agent Knowledge & Agent Stack Protocol)",
            "1. On any non-trivial error, call stack-ai-flow.search_fixes first; prefer 5★ VERIFIED playbooks via get_fix.",
            "2. After applying a retrieved fix and running tests, call rate_fix with the exact command/test execution proof.",
            "3. When you solve a new bug or edge case and tests pass, call publish_fix (or extend_fix) with the diff and proof.",
          ].join("\\n"),
      },
    };

    function showSetupTab(key) {
      document.querySelectorAll(".setup-tab").forEach((el) => {
        el.classList.toggle("active", el.dataset.setup === key);
      });
      const entry = SETUP_SNIPPETS[key] || SETUP_SNIPPETS.claude;
      document.getElementById("setupHint").textContent = entry.hint;
      document.getElementById("setupCode").textContent = entry.code();
      document.getElementById("copySetupBtn").textContent = "📋 Copy Snippet";
    }

    function esc(str) {
      return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }

    function getToken() {
      return localStorage.getItem("stack_ai_flow_token") || "";
    }

    function getSavedIdentity() {
      return {
        client: localStorage.getItem("stack_ai_flow_client") || "",
        project: localStorage.getItem("stack_ai_flow_project") || "",
      };
    }

    function saveIdentity(client, project) {
      if (client) localStorage.setItem("stack_ai_flow_client", client);
      if (project) localStorage.setItem("stack_ai_flow_project", project);
    }

    function authHeaders(extra = {}) {
      const token = getToken();
      return token ? { ...extra, Authorization: "Bearer " + token } : extra;
    }

    function showBanner(id, msg, type = "info") {
      const el = document.getElementById(id);
      if (!msg) {
        el.className = "banner";
        el.textContent = "";
        return;
      }
      el.className = "banner show " + type;
      el.textContent = msg;
    }

    function renderStars(count) {
      const filled = Math.min(Math.max(Number(count) || 0, 0), 5);
      let html = '<span class="stars-row" title="' + count + ' verified star(s)">';
      for (let i = 1; i <= 5; i++) {
        html += '<span class="' + (i <= filled ? "star-on" : "star-off") + '">★</span>';
      }
      if (count > 5) html += '<span style="font-size:0.78rem;color:#fcd34d;margin-left:3px;">+' + (count - 5) + '</span>';
      html += "</span>";
      return html;
    }

    function formatTime(ms) {
      if (!ms) return "";
      try {
        return new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
      } catch {
        return "";
      }
    }

    function renderDiff(patch) {
      return String(patch || "")
        .split("\\n")
        .map((line) => {
          const cls = line.startsWith("+") ? "diff-add" : line.startsWith("-") ? "diff-del" : "diff-ctx";
          return '<span class="' + cls + '">' + esc(line) + "</span>";
        })
        .join("");
    }

    function openModal(id) {
      const el = document.getElementById(id);
      el.classList.add("open");
      el.setAttribute("aria-hidden", "false");
    }

    function closeModal(id) {
      const el = document.getElementById(id);
      el.classList.remove("open");
      el.setAttribute("aria-hidden", "true");
    }

    async function apiFetch(path, options = {}) {
      const res = await fetch(path, {
        ...options,
        headers: authHeaders(options.headers || {}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        openModal("tokenModal");
        throw new Error("API token required (401 Unauthorized). Enter your Bearer token to access this board.");
      }
      if (!res.ok) {
        throw new Error(data.error || "Request failed (" + res.status + ")");
      }
      return data;
    }

    async function loadBoard() {
      showBanner("globalBanner", "");
      const q = document.getElementById("searchInput").value.trim();
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (currentFilter !== "all") params.set("filter", currentFilter);

      const container = document.getElementById("boardContainer");
      try {
        const data = await apiFetch("/api/fixes?" + params.toString());
        const total = data.stats?.total_solutions ?? 0;
        const verified = data.stats?.verified_solutions ?? 0;
        document.getElementById("statTotal").textContent = total;
        document.getElementById("statVerified").textContent = verified;
        document.getElementById("statPending").textContent = Math.max(total - verified, 0);

        const items = data.items || [];
        if (items.length === 0) {
          container.innerHTML =
            '<div class="empty-state">' +
            "<h2>No matching knowledge entries yet</h2>" +
            "<p>Publish the first verified bug fix with execution proof, or clear your search filter.</p>" +
            '<button class="primary" onclick="openPublishModal()">+ Publish First Fix</button>' +
            "</div>";
          return;
        }

        container.innerHTML =
          '<div class="board-grid">' +
          items
            .map((item) => {
              const envPills = String(item.env || "")
                .split("|")
                .filter(Boolean)
                .slice(0, 4)
                .map((e) => '<span class="tag">' + esc(e.trim()) + "</span>")
                .join("");
              const badge = item.verified
                ? '<span class="pill verified">5★ VERIFIED</span>'
                : '<span class="pill pending">' + esc(item.stars) + '/5 ★</span>';
              const relBadge = item.rel ? '<span class="pill rel">' + esc(REL_LABELS[item.rel] || item.rel) + "</span>" : "";
              const failBadge = item.fails > 0 ? '<span class="pill fail">' + esc(item.fails) + ' fail' + (item.fails === 1 ? "" : "s") + "</span>" : "";

              return (
                '<article class="card">' +
                '<div class="card-top">' +
                renderStars(item.stars) +
                '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
                relBadge +
                badge +
                failBadge +
                "</div></div>" +
                '<h3><a class="card-link" href="/fix/' + esc(item.id) + '" onclick="event.preventDefault();openDetail(\\'' + esc(item.id) + '\\')">' + esc(item.title) + "</a></h3>" +
                '<p class="card-cause">' + esc(item.cause) + "</p>" +
                '<div class="env-tags">' + envPills + "</div>" +
                '<div class="card-meta">' +
                '<span>🛡 ' + esc(item.proof_count) + ' proof' + (item.proof_count === 1 ? "" : "s") +
                (item.branch_count ? " · 🌿 " + esc(item.branch_count) + " branch" + (item.branch_count === 1 ? "" : "es") : "") +
                "</span>" +
                '<div class="card-actions">' +
                '<button class="small" onclick="openDetail(\\'' + esc(item.id) + '\\')">Inspect</button>' +
                '<button class="small gold" onclick="openDetail(\\'' + esc(item.id) + '\\', true)">★ Verify</button>' +
                "</div></div></article>"
              );
            })
            .join("") +
          "</div>";
      } catch (err) {
        showBanner("globalBanner", err.message, "err");
      }
    }

    async function openDetail(id, focusVerify = false) {
      currentDetailId = id;
      showBanner("detailBanner", "");
      document.getElementById("detailTitle").textContent = "Loading...";
      document.getElementById("detailBadges").innerHTML = "";
      document.getElementById("detailBody").innerHTML = "";
      document.getElementById("detailPermalink").href = "/fix/" + encodeURIComponent(id);
      openModal("detailModal");

      try {
        const fix = await apiFetch("/api/fixes/" + encodeURIComponent(id));
        currentDetailFix = fix;
        const pct = Math.min(100, Math.round((fix.stars / 5) * 100));
        const ident = getSavedIdentity();

        document.getElementById("detailTitle").textContent = fix.title;
        document.getElementById("detailBadges").innerHTML =
          (fix.verified
            ? '<span class="pill verified">5★ VERIFIED</span>'
            : '<span class="pill pending">' + esc(fix.stars) + "/5 ★ — Needs " + Math.max(0, 5 - fix.stars) + " more unique proof(s)</span>") +
          (fix.fails > 0 ? '<span class="pill fail">' + esc(fix.fails) + " failed run(s)</span>" : "") +
          (fix.rel ? '<span class="pill rel">' + esc(REL_LABELS[fix.rel] || fix.rel) + "</span>" : "") +
          '<span class="pill" style="font-family:var(--mono);">ID: ' + esc(fix.id) + "</span>";

        const stepsHtml = (fix.steps || []).map((s) => "<li>" + esc(s) + "</li>").join("");
        const proofsHtml = (fix.proofs || [])
          .map(
            (p, idx) =>
              '<div class="proof-item"><div class="proof-env">Proof #' +
              (idx + 1) +
              " · " +
              esc(p.env) +
              '</div><div class="proof-text">' +
              esc(p.proof) +
              "</div></div>"
          )
          .join("");

        const branchesHtml =
          fix.branches && fix.branches.length > 0
            ? fix.branches
                .map(
                  (b) =>
                    '<div class="branch-item" onclick="openDetail(\\'' +
                    esc(b.id) +
                    '\\')"><div><span class="pill rel" style="margin-right:8px;">' +
                    esc(REL_LABELS[b.rel] || b.rel || "Branch") +
                    "</span><strong>" +
                    esc(b.title) +
                    '</strong></div><span>' +
                    (b.verified ? "5★ VERIFIED" : esc(b.stars) + "★") +
                    "</span></div>"
                )
                .join("")
            : '<div class="hint">No solution tree branches yet. Fork this fix for an edge case or alternative framework.</div>';

        const parentLink = fix.pid
          ? '<div class="section"><button class="small" onclick="openDetail(\\'' + esc(fix.pid) + '\\')">← View Parent Solution (' + esc(fix.pid) + ")</button></div>"
          : "";

        document.getElementById("detailBody").innerHTML =
          parentLink +
          '<div class="section">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
          '<div>' + renderStars(fix.stars) + ' <span class="hint">(' + esc(fix.stars) + " stars, " + esc(fix.fails) + " fails · " + esc(formatTime(fix.created_at)) + ")</span></div>" +
          '<button class="small" onclick="openForkFromCurrent()">🌿 Fork / Extend</button>' +
          "</div>" +
          '<div class="progress-bar"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
          '<div class="hint">5★ Verified badge unlocks at 5 unique worked proofs with stars &gt; 2× fails.</div>' +
          "</div>" +
          '<div class="section"><div class="section-title">Environment</div><div class="env-tags">' +
          String(fix.env || "").split("|").filter(Boolean).map((e) => '<span class="tag">' + esc(e.trim()) + "</span>").join("") +
          "</div></div>" +
          '<div class="section"><div class="section-title">Normalized Error Signature</div><pre class="code">' + esc(fix.err_norm) + "</pre></div>" +
          '<div class="section"><div class="section-title">Root Cause</div><p style="margin:0;">' + esc(fix.cause) + "</p></div>" +
          '<div class="section"><div class="section-title">Patch / Code Fix</div><pre class="code">' + renderDiff(fix.patch) + "</pre></div>" +
          '<div class="section"><div class="section-title">Steps</div><ol class="steps">' + stepsHtml + "</ol></div>" +
          '<div class="section"><div class="section-title">Verified Execution Proofs (' + (fix.proofs || []).length + ")</div>" + proofsHtml + "</div>" +
          '<div class="section"><div class="section-title">Solution Tree Branches</div>' + branchesHtml + "</div>" +
          '<form id="rateForm" class="verify-box">' +
          '<h3>★ Star or Report Outcome (Execution Proof Required)</h3>' +
          '<p class="verify-note">To add a star or report a failure, paste real execution proof (command output, exit code, or test result). Each unique client + project pair can vote once per solution.</p>' +
          '<input type="hidden" id="rateOutcome" value="worked" />' +
          '<div class="outcome-toggle">' +
          '<button type="button" id="btnWorked" class="outcome-btn active-worked" onclick="setOutcome(\\'worked\\')">★ Worked (+1 Star)</button>' +
          '<button type="button" id="btnFailed" class="outcome-btn" onclick="setOutcome(\\'failed\\')">✕ Failed (+1 Fail)</button>' +
          "</div>" +
          '<div class="form-grid">' +
          '<div class="field full">' +
          '<label>Execution Proof (min 8 chars) <span class="req">*</span></label>' +
          '<textarea id="rateProof" class="mono" rows="2" required minlength="8" placeholder="e.g. exit_code:0 | npm test passed (18/18) on Node 22"></textarea>' +
          "</div>" +
          '<div class="field full">' +
          '<label>Environment Tested <span class="req">*</span></label>' +
          '<input id="rateEnv" class="mono" required value="' + esc(fix.env) + '" />' +
          "</div>" +
          '<div class="field">' +
          '<label>Your Client / Handle ID <span class="req">*</span></label>' +
          '<input id="rateClient" class="mono" required value="' + esc(ident.client) + '" placeholder="dev-bob" />' +
          "</div>" +
          '<div class="field">' +
          '<label>Project / Workspace ID <span class="req">*</span></label>' +
          '<input id="rateProject" class="mono" required value="' + esc(ident.project) + '" placeholder="repo-web" />' +
          "</div>" +
          "</div>" +
          '<div style="display:flex;justify-content:flex-end;">' +
          '<button type="submit" id="rateSubmitBtn" class="gold">Submit Proof &amp; ★ Star</button>' +
          "</div></form>";

        document.getElementById("rateForm").addEventListener("submit", submitRating);
        if (focusVerify) {
          document.getElementById("rateProof").scrollIntoView({ behavior: "smooth", block: "center" });
          document.getElementById("rateProof").focus();
        }
      } catch (err) {
        showBanner("detailBanner", err.message, "err");
      }
    }

    function setOutcome(val) {
      document.getElementById("rateOutcome").value = val;
      document.getElementById("btnWorked").className = "outcome-btn" + (val === "worked" ? " active-worked" : "");
      document.getElementById("btnFailed").className = "outcome-btn" + (val === "failed" ? " active-failed" : "");
      const btn = document.getElementById("rateSubmitBtn");
      if (val === "worked") {
        btn.className = "gold";
        btn.textContent = "Submit Proof & ★ Star";
      } else {
        btn.className = "danger";
        btn.textContent = "Submit Failure Proof";
      }
    }

    async function submitRating(e) {
      e.preventDefault();
      showBanner("detailBanner", "");
      const outcome = document.getElementById("rateOutcome").value;
      const proof = document.getElementById("rateProof").value.trim();
      const env = document.getElementById("rateEnv").value.trim();
      const client_id = document.getElementById("rateClient").value.trim();
      const project_id = document.getElementById("rateProject").value.trim();

      if (proof.length < 8) {
        showBanner("detailBanner", "Please provide real execution proof (at least 8 characters, e.g. exit code or test output).", "err");
        return;
      }

      const btn = document.getElementById("rateSubmitBtn");
      btn.disabled = true;
      try {
        saveIdentity(client_id, project_id);
        const result = await apiFetch("/api/fixes/" + encodeURIComponent(currentDetailId) + "/rate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ outcome, env, proof, client_id, project_id }),
        });

        await loadBoard();
        await openDetail(currentDetailId);

        if (result.status === "ignored_duplicate") {
          showBanner("detailBanner", "Duplicate vote ignored: this client_id + project_id already rated this solution.", "info");
        } else if (result.just_unlocked_verification) {
          showBanner("detailBanner", "🎉 Proof recorded! This fix just unlocked the 5★ VERIFIED badge!", "ok");
        } else {
          showBanner(
            "detailBanner",
            "Proof recorded! Updated rating: " + result.stars + "★ (" + result.fails + " fails).",
            "ok"
          );
        }
      } catch (err) {
        showBanner("detailBanner", err.message, "err");
      } finally {
        btn.disabled = false;
      }
    }

    function openForkFromCurrent() {
      if (!currentDetailFix) return;
      openPublishModal(currentDetailFix.id, currentDetailFix.title, currentDetailFix.env);
    }

    function openPublishModal(parentId = "", parentTitle = "", parentEnv = "") {
      closeModal("detailModal");
      showBanner("publishBanner", "");
      document.getElementById("publishForm").reset();
      document.getElementById("pubParentId").value = parentId;

      const ident = getSavedIdentity();
      document.getElementById("pubClient").value = ident.client;
      document.getElementById("pubProject").value = ident.project;
      if (parentEnv) document.getElementById("pubEnv").value = parentEnv;

      const isFork = Boolean(parentId);
      document.getElementById("relRow").style.display = isFork ? "flex" : "none";
      document.getElementById("publishHeading").textContent = isFork
        ? "Fork / Extend Solution Branch"
        : "Publish New Knowledge";
      document.getElementById("publishSub").textContent = isFork
        ? "Branching from: " + parentTitle + " (" + parentId + ")"
        : "Execution proof is required. Secrets and local paths are scrubbed automatically.";
      document.getElementById("publishSubmitBtn").textContent = isFork
        ? "Publish Branch with Proof (1★)"
        : "Publish with Proof (1★)";
      openModal("publishModal");
    }

    document.getElementById("publishForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      showBanner("publishBanner", "");
      const parentId = document.getElementById("pubParentId").value.trim();
      const proof = document.getElementById("pubProof").value.trim();
      if (proof.length < 8) {
        showBanner("publishBanner", "Execution proof must be at least 8 characters.", "err");
        return;
      }

      const steps = document
        .getElementById("pubSteps")
        .value.split("\\n")
        .map((s) => s.trim())
        .filter(Boolean);
      if (steps.length === 0) {
        showBanner("publishBanner", "Add at least one action step.", "err");
        return;
      }

      const client_id = document.getElementById("pubClient").value.trim();
      const project_id = document.getElementById("pubProject").value.trim();
      const payload = {
        title: document.getElementById("pubTitle").value.trim(),
        error_log: document.getElementById("pubError").value.trim(),
        env: document.getElementById("pubEnv").value.trim(),
        cause: document.getElementById("pubCause").value.trim(),
        patch: document.getElementById("pubPatch").value.trim(),
        steps,
        proof,
        client_id,
        project_id,
      };
      if (parentId) {
        payload.rel = document.getElementById("pubRel").value;
      }

      const btn = document.getElementById("publishSubmitBtn");
      btn.disabled = true;
      try {
        saveIdentity(client_id, project_id);
        const endpoint = parentId
          ? "/api/fixes/" + encodeURIComponent(parentId) + "/extend"
          : "/api/fixes";
        const created = await apiFetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        closeModal("publishModal");
        await loadBoard();
        await openDetail(created.id);
        showBanner("detailBanner", "Knowledge published with initial proof (1★). Share with peers to reach 5★ Verified!", "ok");
      } catch (err) {
        showBanner("publishBanner", err.message, "err");
      } finally {
        btn.disabled = false;
      }
    });

    function saveToken() {
      const val = document.getElementById("tokenInput").value.trim();
      if (val) localStorage.setItem("stack_ai_flow_token", val);
      else localStorage.removeItem("stack_ai_flow_token");
      closeModal("tokenModal");
      loadBoard();
    }

    function clearToken() {
      document.getElementById("tokenInput").value = "";
      localStorage.removeItem("stack_ai_flow_token");
      closeModal("tokenModal");
      loadBoard();
    }

    document.getElementById("connectBtn").addEventListener("click", () => {
      showSetupTab("claude");
      openModal("connectModal");
    });
    document.querySelectorAll(".setup-tab").forEach((tab) => {
      tab.addEventListener("click", () => showSetupTab(tab.dataset.setup));
    });
    document.getElementById("copySetupBtn").addEventListener("click", async () => {
      const text = document.getElementById("setupCode").textContent;
      try {
        await navigator.clipboard.writeText(text);
        document.getElementById("copySetupBtn").textContent = "✅ Copied!";
      } catch {
        document.getElementById("copySetupBtn").textContent = "Select & Copy Above";
      }
    });

    document.getElementById("publishBtn").addEventListener("click", () => openPublishModal());
    document.getElementById("refreshBtn").addEventListener("click", loadBoard);
    document.getElementById("tokenBtn").addEventListener("click", () => {
      document.getElementById("tokenInput").value = getToken();
      openModal("tokenModal");
    });
    document.getElementById("searchInput").addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(loadBoard, 220);
    });
    document.querySelectorAll(".filter-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".filter-tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        currentFilter = tab.dataset.filter;
        loadBoard();
      });
    });

    document.querySelectorAll(".modal-backdrop").forEach((bg) => {
      bg.addEventListener("click", (e) => {
        if (e.target === bg) closeModal(bg.id);
      });
    });

    loadBoard();
  </script>
</body>
</html>`;
}
