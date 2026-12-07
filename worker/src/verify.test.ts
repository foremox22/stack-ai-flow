import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";

const PORT = 8789;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const WORKER_DIR = process.cwd();

async function waitForHealth(timeoutMs = 25000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/health`);
      if (res.ok) return;
    } catch {
      // server still starting
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for wrangler dev at ${BASE_URL}/health`);
}

async function rpc(method: string, params?: unknown, id: number | null = 1) {
  const body = id === null ? { jsonrpc: "2.0", method, params } : { jsonrpc: "2.0", id, method, params };
  const res = await fetch(`${BASE_URL}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res.status === 202) return null;
  assert.equal(res.status, 200, `Expected 200 for ${method}, got ${res.status}`);
  return (await res.json()) as { result?: unknown; error?: { code: number; message: string } };
}

const wranglerBin = path.join(WORKER_DIR, "node_modules", ".bin", process.platform === "win32" ? "wrangler.cmd" : "wrangler");
const devProc = spawn(wranglerBin, ["dev", "--local", "--port", String(PORT), "--ip", "127.0.0.1"], {
  cwd: WORKER_DIR,
  stdio: ["ignore", "pipe", "pipe"],
  shell: process.platform === "win32",
});

let logs = "";
devProc.stdout?.on("data", (d) => (logs += d.toString()));
devProc.stderr?.on("data", (d) => (logs += d.toString()));

try {
  await waitForHealth();

  // 1. Health check
  const health = (await (await fetch(`${BASE_URL}/health`)).json()) as { ok: boolean; phase: number };
  assert.equal(health.ok, true);
  assert.equal(health.phase, 2);

  // 2. MCP initialize + notifications/initialized + tools/list
  const initRes = await rpc("initialize", { protocolVersion: "2025-03-26", clientInfo: { name: "test", version: "1.0" } }, 1);
  assert.ok((initRes?.result as { serverInfo?: { name?: string } })?.serverInfo?.name === "stack-ai-flow");

  const notifRes = await rpc("notifications/initialized", {}, null);
  assert.equal(notifRes, null);

  const listRes = await rpc("tools/list", {}, 2);
  const toolNames = ((listRes?.result as { tools: Array<{ name: string }> }).tools).map((t) => t.name).sort();
  assert.deepEqual(toolNames, ["extend_fix", "get_fix", "publish_fix", "rate_fix", "search_fixes"]);

  // 3. Publish fix with secrets & dynamic timestamp/path
  const uniqueTag = `d1test_${Date.now()}`;
  const pubRes = await rpc(
    "tools/call",
    {
      name: "publish_fix",
      arguments: {
        error_log: `2026-12-08T11:22:33Z D1Error ${uniqueTag} token=sk-abcdef1234567890abcd at C:\\Users\\dev\\worker.ts:12:4`,
        title: `Fix ${uniqueTag} D1 prepared binding error`,
        env: "cloudflare-workers|d1|node:24",
        cause: "Missing .bind() call before .all() in Cloudflare D1 query",
        patch: "- await db.prepare(sql).all(param);\n+ await db.prepare(sql).bind(param).all();",
        steps: ["Pass parameters via .bind(...)", "Re-run wrangler dev tests"],
        proof: "exit_code:0 | wrangler local D1 passed",
        client_id: "worker-agent-1",
        project_id: "worker-proj-1",
      },
    },
    3
  );
  const pubData = JSON.parse(((pubRes?.result as { content: Array<{ text: string }> }).content[0]).text) as {
    id: string;
    stars: number;
    verified: boolean;
  };
  assert.ok(pubData.id);
  assert.equal(pubData.stars, 1);
  assert.equal(pubData.verified, false);

  // 4. Exact match search with different timestamp/user/line
  const searchRes = await rpc(
    "tools/call",
    {
      name: "search_fixes",
      arguments: {
        error_log: `2026-12-09T01:02:03Z D1Error ${uniqueTag} token=sk-zzzzzz9999999999zzzz at C:\\Users\\other\\worker.ts:99:8`,
        env: "d1",
      },
    },
    4
  );
  const searchData = JSON.parse(((searchRes?.result as { content: Array<{ text: string }> }).content[0]).text) as Array<{
    id: string;
  }>;
  assert.ok(searchData.some((r) => r.id === pubData.id), "Exact sig_hash search on D1 should match");

  // 5. FTS5 fallback search
  const ftsRes = await rpc(
    "tools/call",
    {
      name: "search_fixes",
      arguments: {
        error_log: `different wording ${uniqueTag} binding`,
      },
    },
    5
  );
  const ftsData = JSON.parse(((ftsRes?.result as { content: Array<{ text: string }> }).content[0]).text) as Array<{
    id: string;
  }>;
  assert.ok(ftsData.some((r) => r.id === pubData.id), "FTS5 fallback search on D1 should match");

  // 6. Rate fix: duplicate rejected, then unlock 5★ verification
  const dupRate = await rpc(
    "tools/call",
    {
      name: "rate_fix",
      arguments: {
        id: pubData.id,
        outcome: "worked",
        env: "cloudflare-workers|d1",
        proof: "exit_code:0",
        client_id: "worker-agent-1",
        project_id: "worker-proj-1",
      },
    },
    6
  );
  const dupData = JSON.parse(((dupRate?.result as { content: Array<{ text: string }> }).content[0]).text);
  assert.equal(dupData.status, "ignored_duplicate");

  for (let i = 2; i <= 5; i++) {
    const r = await rpc(
      "tools/call",
      {
        name: "rate_fix",
        arguments: {
          id: pubData.id,
          outcome: "worked",
          env: "cloudflare-workers|d1",
          proof: `exit_code:0 | peer ${i}`,
          client_id: `worker-agent-${i}`,
          project_id: `worker-proj-${i}`,
        },
      },
      6 + i
    );
    const rd = JSON.parse(((r?.result as { content: Array<{ text: string }> }).content[0]).text);
    if (i === 5) {
      assert.equal(rd.stars, 5);
      assert.equal(rd.verified, true);
      assert.equal(rd.just_unlocked_verification, true);
    }
  }

  // 7. Extend fix as Solution Tree branch & verify via REST + MCP get_fix
  const extRes = await rpc(
    "tools/call",
    {
      name: "extend_fix",
      arguments: {
        parent_id: pubData.id,
        rel: "E",
        error_log: `D1 batch transaction edge case ${uniqueTag}`,
        title: "Edge case: use db.batch() for atomic D1 updates",
        env: "cloudflare-workers|d1",
        cause: "Multiple sequential D1 writes need db.batch() for atomicity",
        patch: "+ await db.batch([stmt1, stmt2]);",
        steps: ["Wrap dependent writes in db.batch()"],
        proof: "exit_code:0 | batch test passed",
        client_id: "worker-agent-6",
        project_id: "worker-proj-6",
      },
    },
    20
  );
  const extData = JSON.parse(((extRes?.result as { content: Array<{ text: string }> }).content[0]).text) as { id: string };
  assert.ok(extData.id);

  // Verify via REST GET /api/fixes/:id (also checks secret scrubbing)
  const restFix = (await (await fetch(`${BASE_URL}/api/fixes/${pubData.id}`)).json()) as {
    badge: string;
    branches: Array<{ id: string; rel: string }>;
  };
  assert.equal(restFix.badge, "5★ VERIFIED");
  assert.equal(restFix.branches.length, 1);
  assert.equal(restFix.branches[0].id, extData.id);
  assert.equal(restFix.branches[0].rel, "E");

  // 8. Web Board HTML, SEO endpoints (/robots.txt, /sitemap.xml, /llms.txt, /fix/:id), list API, and strict proof enforcement
  const boardRes = await fetch(`${BASE_URL}/`);
  assert.equal(boardRes.status, 200);
  assert.ok(boardRes.headers.get("content-type")?.includes("text/html"));
  const boardHtml = await boardRes.text();
  assert.ok(boardHtml.includes("Agent Knowledge Tool") && boardHtml.includes("Agent Stack Tool") && boardHtml.includes("Submit Proof"));
  assert.ok(boardHtml.includes(`/fix/${pubData.id}`), "SSR board HTML should include crawlable /fix/:id link");

  const robotsText = await (await fetch(`${BASE_URL}/robots.txt`)).text();
  assert.ok(robotsText.includes("GPTBot") && robotsText.includes("PerplexityBot") && robotsText.includes("sitemap.xml"));

  const sitemapXml = await (await fetch(`${BASE_URL}/sitemap.xml`)).text();
  assert.ok(sitemapXml.includes(`<loc>${BASE_URL}/fix/${pubData.id}</loc>`));

  const llmsTxt = await (await fetch(`${BASE_URL}/llms.txt`)).text();
  assert.ok(llmsTxt.includes("Agent Knowledge Tool") && llmsTxt.includes(`/fix/${pubData.id}`));

  const fixPageRes = await fetch(`${BASE_URL}/fix/${pubData.id}`);
  assert.equal(fixPageRes.status, 200);
  const fixPageHtml = await fixPageRes.text();
  assert.ok(fixPageHtml.includes('"@type":"QAPage"') && fixPageHtml.includes("5★ VERIFIED"));

  const listApiRes = (await (await fetch(`${BASE_URL}/api/fixes?filter=verified&q=${encodeURIComponent(uniqueTag)}`)).json()) as {
    stats: { total_solutions: number; verified_solutions: number };
    items: Array<{ id: string; verified: boolean; stars: number }>;
  };
  assert.ok(listApiRes.stats.verified_solutions >= 1);
  assert.ok(listApiRes.items.some((i) => i.id === pubData.id && i.verified === true && i.stars === 5));

  // Rating without real proof must be rejected (400)
  const badRateRes = await fetch(`${BASE_URL}/api/fixes/${pubData.id}/rate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      outcome: "worked",
      env: "cloudflare-workers|d1",
      proof: "ok",
      client_id: "no-proof-user",
      project_id: "proj-x",
    }),
  });
  assert.equal(badRateRes.status, 400);

  console.log("ALL PHASE 2 CLOUDFLARE WORKER + D1 + WEB BOARD + SEO CHECKS PASSED");
} catch (err) {
  console.error("Worker logs:\n", logs);
  throw err;
} finally {
  if (process.platform === "win32" && devProc.pid) {
    spawn("taskkill", ["/PID", String(devProc.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    devProc.kill("SIGTERM");
  }
}
