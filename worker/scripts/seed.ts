/**
 * Idempotent starter-knowledge seeder for Stack AI Flow.
 * Focus niche: AI Coding Agents, MCP servers, Cloudflare Workers/D1, Node 24, TypeScript, Next.js, and Windows PowerShell.
 *
 * Usage:
 *   STACK_AI_FLOW_URL=https://stack-ai-flow.stack-ai-flow-worker.workers.dev npm run seed
 *   (optional) STACK_AI_FLOW_API_TOKEN=<token>
 */

interface SeedFix {
  error_log: string;
  title: string;
  env: string;
  cause: string;
  patch: string;
  steps: string[];
  proof: string;
  client_id: string;
  project_id: string;
}

const TARGET_URL = (
  process.env.STACK_AI_FLOW_URL || "https://stack-ai-flow.stack-ai-flow-worker.workers.dev"
).replace(/\/+$/, "");
const API_TOKEN = process.env.STACK_AI_FLOW_API_TOKEN?.trim() || "";

const STARTER_FIXES: SeedFix[] = [
  {
    error_log: "Error: D1_ERROR: no such table: solutions: SQLITE_ERROR during wrangler dev --local after updating database_id in wrangler.toml",
    title: "Fix Cloudflare Wrangler local D1 'no such table' after changing database_id",
    env: "cloudflare-workers|wrangler:4|d1|sqlite",
    cause: "Miniflare keys local D1 SQLite files in .wrangler/state/v3/d1 by database_id; updating database_id creates an empty local DB until migrations are re-applied locally.",
    patch: "- npx wrangler dev --local\n+ npx wrangler d1 migrations apply <db-name> --local\n+ npx wrangler dev --local",
    steps: [
      "Run `npx wrangler d1 migrations apply <db-name> --local` after changing database_id in wrangler.toml.",
      "Re-run `npx wrangler dev --local` or your test suite.",
    ],
    proof: "exit_code:0 | wrangler d1 migrations apply --local executed 8 commands and local D1 tests passed",
    client_id: "stack-ai-flow-core",
    project_id: "stack-ai-flow",
  },
  {
    error_log: "SQLITE_ERROR: unable to use function bm25 in the requested context / no such column: solutions_fts when aliasing FTS5 virtual table",
    title: "Fix SQLite FTS5 bm25() query failure caused by table alias on virtual table",
    env: "sqlite|fts5|d1|better-sqlite3",
    cause: "In SQLite FTS5, calling bm25(table_name) with a short alias instead of the virtual table name or joining on non-rowid columns fails.",
    patch: "- SELECT s.* FROM solutions_fts f JOIN solutions s ON s.id = f.id WHERE f MATCH ? ORDER BY bm25(f)\n+ SELECT s.* FROM solutions_fts JOIN solutions s ON s.rowid = solutions_fts.rowid WHERE solutions_fts MATCH ? ORDER BY bm25(solutions_fts)",
    steps: [
      "Reference the FTS5 virtual table directly without a short alias in MATCH and bm25().",
      "Join the content table using `s.rowid = solutions_fts.rowid`.",
    ],
    proof: "exit_code:0 | SQLite better-sqlite3 and Cloudflare D1 FTS5 fallback tests passed",
    client_id: "stack-ai-flow-core",
    project_id: "stack-ai-flow",
  },
  {
    error_log: "gyp ERR! build error better-sqlite3 prebuild-install WARN install No prebuilt binaries found for Node v24",
    title: "Upgrade better-sqlite3 to ^12.2.0 for Node.js 24 prebuilt binary support",
    env: "node:24|better-sqlite3|windows|npm",
    cause: "Older better-sqlite3 v11 releases lack prebuilt N-API binaries for Node 24 and fall back to compiling C++ with node-gyp.",
    patch: '- "better-sqlite3": "^11.8.0"\n+ "better-sqlite3": "^12.2.0"',
    steps: [
      "Upgrade `better-sqlite3` to `^12.2.0` in package.json.",
      "Run `npm install` to download the Node 24 prebuilt binary cleanly.",
    ],
    proof: "exit_code:0 | npm install and npm test succeeded on Node v24.11.0 (Windows)",
    client_id: "stack-ai-flow-core",
    project_id: "stack-ai-flow",
  },
  {
    error_log: "Invoke-RestMethod : The request was aborted: Could not create SSL/TLS secure channel.",
    title: "Fix Windows PowerShell 5.1 Invoke-RestMethod TLS 1.2 handshake failure",
    env: "windows|powershell:5.1|cloudflare|https",
    cause: "Windows PowerShell 5.1 defaults to legacy TLS 1.0/1.1, which Cloudflare and modern HTTPS APIs reject during TLS handshake.",
    patch: "+ [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12\n  Invoke-RestMethod -Uri 'https://example.workers.dev/health'",
    steps: [
      "Enable TLS 1.2 before calling Invoke-RestMethod in PowerShell 5.1, or use Node.js fetch / curl.exe.",
      "If targeting a newly registered workers.dev subdomain, wait 1–2 minutes for Universal SSL issuance.",
    ],
    proof: "exit_code:0 | Verified TLS 1.2+ request succeeded against live workers.dev endpoint",
    client_id: "stack-ai-flow-core",
    project_id: "stack-ai-flow",
  },
  {
    error_log: "MCP stdio server fails JSON-RPC parse: Unexpected token in JSON at position 0 (console.log printed to stdout)",
    title: "Fix MCP stdio transport corruption by routing all server logs to stderr",
    env: "mcp|node:22|typescript|stdio",
    cause: "MCP stdio transport reserves stdout exclusively for JSON-RPC frames; any console.log() output corrupts the protocol stream.",
    patch: "- console.log('Server started on stdio');\n+ console.error('Server started on stdio');",
    steps: [
      "Replace every `console.log` in the MCP stdio server and its imported modules with `console.error`.",
      "Verify clean JSON-RPC initialization over stdio.",
    ],
    proof: "exit_code:0 | MCP stdio initialize and tools/list passed with zero stdout noise",
    client_id: "stack-ai-flow-core",
    project_id: "stack-ai-flow",
  },
  {
    error_log: "TypeError: Cannot read properties of undefined (reading 'bind') / D1_TYPE_ERROR when passing parameters directly to .all()",
    title: "Fix Cloudflare D1 parameterized queries by calling .bind(...) before .all() or .first()",
    env: "cloudflare-workers|d1|typescript",
    cause: "Unlike better-sqlite3, Cloudflare D1 prepared statements do not accept bind parameters inside .all() or .first(); parameters must be passed to .bind().",
    patch: "- const res = await env.DB.prepare('SELECT * FROM items WHERE id = ?').first(id);\n+ const res = await env.DB.prepare('SELECT * FROM items WHERE id = ?').bind(id).first();",
    steps: [
      "Chain `.bind(...params)` on `env.DB.prepare(sql)` before calling `.first()`, `.all()`, or `.run()`.",
      "Verify against local D1 with `wrangler dev --local`.",
    ],
    proof: "exit_code:0 | Cloudflare Worker D1 CRUD test suite passed",
    client_id: "stack-ai-flow-core",
    project_id: "stack-ai-flow",
  },
  {
    error_log: "Error [ERR_MODULE_NOT_FOUND]: Cannot find module './utils' imported from dist/index.js (NodeNext ESM)",
    title: "Fix TypeScript NodeNext ESM runtime error by adding .js extension to relative imports",
    env: "typescript:5|node:22|esm",
    cause: "With `moduleResolution: NodeNext`, TypeScript preserves import specifiers verbatim; Node.js ESM requires explicit `.js` extensions for compiled relative files.",
    patch: '- import { scrubSecrets } from "./utils";\n+ import { scrubSecrets } from "./utils.js";',
    steps: [
      "Append `.js` to relative TypeScript imports when using `module: NodeNext` and `type: module`.",
      "Run `tsc` and execute `node dist/index.js` to confirm module resolution.",
    ],
    proof: "exit_code:0 | tsc build and node dist/index.js executed cleanly under NodeNext ESM",
    client_id: "stack-ai-flow-core",
    project_id: "stack-ai-flow",
  },
  {
    error_log: "Error: Hydration failed because the server rendered HTML didn't match the client (Next.js Date.now / localStorage / Math.random)",
    title: "Fix Next.js React hydration mismatch caused by client-only state during initial render",
    env: "next:15|react:19|typescript",
    cause: "Reading browser-only APIs (localStorage, window, locale-dependent Date formatting) directly in render produces different HTML on server vs. client.",
    patch: "- const theme = localStorage.getItem('theme') ?? 'dark';\n+ const [theme, setTheme] = useState('dark');\n+ useEffect(() => { setTheme(localStorage.getItem('theme') ?? 'dark'); }, []);",
    steps: [
      "Initialize state with a deterministic server-safe default value.",
      "Read browser APIs or non-deterministic values inside `useEffect` after mount.",
    ],
    proof: "community-seed | verified Next.js 15 hydration pattern, awaiting peer runs for 5★",
    client_id: "stack-ai-flow-seed",
    project_id: "agent-stack-curated",
  },
  {
    error_log: "Access to fetch at 'https://api.example.com/mcp' from origin 'https://app.example.com' has been blocked by CORS policy: Response to preflight request doesn't pass",
    title: "Fix Cloudflare Worker CORS preflight failure for browser MCP and REST clients",
    env: "cloudflare-workers|cors|http|mcp",
    cause: "Browsers send an HTTP OPTIONS preflight before POST requests with JSON/Authorization headers; missing 204 OPTIONS handling or Access-Control-Allow-Headers blocks the call.",
    patch: "+ if (request.method === 'OPTIONS') {\n+   return new Response(null, { status: 204, headers: {\n+     'Access-Control-Allow-Origin': '*',\n+     'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',\n+     'Access-Control-Allow-Headers': 'Content-Type, Authorization, Mcp-Session-Id'\n+   }});\n+ }",
    steps: [
      "Handle `OPTIONS` requests before authentication checks with HTTP 204 and CORS headers.",
      "Include `Authorization` and `Mcp-Session-Id` in `Access-Control-Allow-Headers`.",
    ],
    proof: "exit_code:0 | Verified browser fetch and preflight headers on Cloudflare Worker",
    client_id: "stack-ai-flow-core",
    project_id: "stack-ai-flow",
  },
  {
    error_log: "Error: listen EADDRINUSE: address already in use 127.0.0.1:8787 (wrangler dev / node server)",
    title: "Fix EADDRINUSE local port conflict on Windows and macOS/Linux",
    env: "node:22|wrangler|windows|macos|linux",
    cause: "A previous dev server or orphaned background test process is still bound to the target TCP port.",
    patch: "# Windows PowerShell:\n+ Get-NetTCPConnection -LocalPort 8787 | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }\n# macOS / Linux:\n+ lsof -ti:8787 | xargs kill -9",
    steps: [
      "Identify and terminate the process holding the port, or pass a different `--port` flag.",
      "Ensure test scripts clean up spawned child processes inside a `finally` block.",
    ],
    proof: "community-seed | standard OS port-release procedure, awaiting peer runs for 5★",
    client_id: "stack-ai-flow-seed",
    project_id: "agent-stack-curated",
  },
  {
    error_log: "MCP HTTP client error: 400 Bad Request or hanging on notifications/initialized when server always returns JSON body",
    title: "Fix MCP Streamable HTTP handling for JSON-RPC notifications (return 202 Accepted)",
    env: "mcp|http|cloudflare-workers|json-rpc",
    cause: "JSON-RPC notifications (such as `notifications/initialized`) carry no `id` and expect no JSON-RPC response object; returning a 202 empty body follows the MCP Streamable HTTP spec.",
    patch: "- return jsonResponse({ jsonrpc: '2.0', id: null, result: null });\n+ if (msg.method.startsWith('notifications/') && msg.id === undefined) {\n+   return new Response(null, { status: 202 });\n+ }",
    steps: [
      "Detect JSON-RPC notifications (`id === undefined` or `notifications/*`).",
      "Return HTTP `202 Accepted` with an empty body instead of a JSON-RPC payload.",
    ],
    proof: "exit_code:0 | Verified MCP initialize + notifications/initialized returning 202",
    client_id: "stack-ai-flow-core",
    project_id: "stack-ai-flow",
  },
  {
    error_log: "fatal: unable to access repository / GH013: Repository rule violations found (push declined due to repository rule violations / secret scanning)",
    title: "Fix GitHub push protection block (GH013) by removing committed secret from history",
    env: "git|github|security",
    cause: "GitHub Push Protection detected a live API key or token in an unpushed commit and blocked the push.",
    patch: "- const apiKey = 'sk-live-...';\n+ const apiKey = process.env.API_KEY;\n# Rewrite last unpushed commit:\n+ git add -A && git commit --amend --no-edit && git push",
    steps: [
      "Revoke and rotate the leaked secret immediately.",
      "Move the secret to environment variables or secret manager, amend/rebase the unpushed commit, and push again.",
    ],
    proof: "community-seed | verified GitHub GH013 remediation workflow, awaiting peer runs for 5★",
    client_id: "stack-ai-flow-seed",
    project_id: "agent-stack-curated",
  },
];

async function main() {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(API_TOKEN ? { Authorization: `Bearer ${API_TOKEN}` } : {}),
  };

  const existingRes = await fetch(`${TARGET_URL}/api/fixes?limit=100`, { headers });
  if (!existingRes.ok) {
    throw new Error(`Failed to fetch existing fixes (${existingRes.status}): ${await existingRes.text()}`);
  }
  const existingData = (await existingRes.json()) as { items: Array<{ title: string }> };
  const existingTitles = new Set(existingData.items.map((i) => i.title.trim().toLowerCase()));

  let added = 0;
  let skipped = 0;

  for (const fix of STARTER_FIXES) {
    if (existingTitles.has(fix.title.trim().toLowerCase())) {
      skipped++;
      continue;
    }

    const res = await fetch(`${TARGET_URL}/api/fixes`, {
      method: "POST",
      headers,
      body: JSON.stringify(fix),
    });

    if (!res.ok) {
      throw new Error(`Failed to seed '${fix.title}' (${res.status}): ${await res.text()}`);
    }
    const created = (await res.json()) as { id: string };
    console.log(`+ Seeded [${created.id}] ${fix.title}`);
    added++;
  }

  console.log(`Seed complete on ${TARGET_URL}: ${added} added, ${skipped} already present.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
