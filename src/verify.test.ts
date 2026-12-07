import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "stack-ai-flow-test-"));
const testDb = path.join(tmpDir, "test-brain.db");
process.env.STACK_AI_FLOW_DB = testDb;

// Dynamic imports after setting STACK_AI_FLOW_DB
const { scrubSecrets, normalizeError, computeSigHash } = await import("./utils.js");
const { createSolution, getSolutionById, rateSolution, searchSolutions, closeDb } = await import("./db.js");

try {
  // 1. Secret scrubber tests
  const dirty = [
    "key=sk-1234567890abcdef1234",
    "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.abc.def",
    "postgres://admin:supersecret@db.internal:5432/app",
    "OPENAI_API_KEY=my_secret_value_123",
    "Error at C:\\Users\\alice\\project\\index.ts:42:10",
    "Error at /Users/bob/app/main.ts:12:4",
  ].join("\n");

  const clean = scrubSecrets(dirty);
  assert.ok(!clean.includes("sk-1234567890abcdef1234"), "sk- key should be redacted");
  assert.ok(!clean.includes("eyJhbGciOiJIUzI1NiJ9"), "Bearer token should be redacted");
  assert.ok(!clean.includes("admin:supersecret"), "DB credentials should be redacted");
  assert.ok(!clean.includes("my_secret_value_123"), "env secret should be redacted");
  assert.ok(!clean.includes("alice"), "Windows user path should be redacted");
  assert.ok(!clean.includes("bob"), "macOS user path should be redacted");

  // 2. Normalization & O(1) sig_hash consistency
  const errA = "2026-12-08T10:15:30Z TypeError at 0x7fff5fbff8a0 id 550e8400-e29b-41d4-a716-446655440000 in C:\\Users\\alice\\app.ts:14:9";
  const errB = "2026-12-09T22:01:05Z TypeError at 0xdeadbeef id 123e4567-e89b-12d3-a456-426614174000 in C:\\Users\\bob\\app.ts:99:2";
  assert.equal(normalizeError(errA), normalizeError(errB), "Normalized errors should match");
  assert.equal(computeSigHash(normalizeError(errA)), computeSigHash(normalizeError(errB)), "sig_hash should match");

  // 3. Create, exact search, FTS5 fallback search, env ranking
  const created = createSolution({
    rawError: errA,
    title: "Fix TypeError on undefined session payload",
    env: "node:24|next:15.1",
    cause: "Session payload is null before hydration completes",
    patch: "- const id = session.user.id;\n+ const id = session?.user?.id ?? null;",
    steps: ["Guard session.user access with optional chaining", "Run npm test"],
    proof: "exit_code:0 | 12 tests passed",
    clientId: "agent-1",
    projectId: "proj-1",
  });
  assert.equal(created.stars, 1);
  assert.equal(created.verified, false);

  const exactHits = searchSolutions(errB, "next:15.1");
  assert.equal(exactHits.length, 1);
  assert.equal(exactHits[0].id, created.id);

  // FTS5 fallback (different error text, shares keywords)
  const ftsHits = searchSolutions("hydration payload undefined session crash");
  assert.ok(ftsHits.length >= 1, "FTS5 fallback should find matching solution");
  assert.equal(ftsHits[0].id, created.id);

  // 4. Duplicate vote guard & 5-star verification unlock
  const dup = rateSolution({
    id: created.id,
    outcome: "worked",
    env: "node:24|next:15.1",
    proof: "exit_code:0",
    clientId: "agent-1",
    projectId: "proj-1",
  });
  assert.equal(dup.status, "ignored_duplicate");
  assert.equal(dup.stars, 1);

  for (let i = 2; i <= 4; i++) {
    const res = rateSolution({
      id: created.id,
      outcome: "worked",
      env: "node:24|next:15.1",
      proof: `exit_code:0 | run ${i}`,
      clientId: `agent-${i}`,
      projectId: `proj-${i}`,
    });
    assert.equal(res.status, "recorded");
    assert.equal(res.stars, i);
    assert.equal(res.verified, false);
  }

  const fifth = rateSolution({
    id: created.id,
    outcome: "worked",
    env: "node:24|next:15.2",
    proof: "exit_code:0 | run 5",
    clientId: "agent-5",
    projectId: "proj-5",
  });
  assert.equal(fifth.stars, 5);
  assert.equal(fifth.verified, true);
  assert.equal(fifth.just_unlocked_verification, true);

  // 5. Solution Tree branch
  const branch = createSolution({
    pid: created.id,
    rel: "A",
    rawError: "Edge runtime session undefined in middleware",
    title: "Adapt fix for Next.js Edge middleware",
    env: "edge|next:15.1",
    cause: "Edge middleware reads cookies directly instead of session object",
    patch: "- const id = session?.user?.id;\n+ const id = req.cookies.get('uid')?.value ?? null;",
    steps: ["Read uid cookie in Edge middleware"],
    proof: "exit_code:0 | edge test passed",
    clientId: "agent-6",
    projectId: "proj-6",
  });

  const full = getSolutionById(created.id);
  assert.ok(full);
  assert.equal(full.badge, "5★ VERIFIED");
  assert.equal(full.branches.length, 1);
  assert.equal((full.branches[0] as { id: string; rel: string }).id, branch.id);
  assert.equal((full.branches[0] as { id: string; rel: string }).rel, "A");

  closeDb();

  // 6. Live MCP stdio server verification against compiled dist/index.js
  const mcpDb = path.join(tmpDir, "mcp-brain.db");
  const transport = new StdioClientTransport({
    command: "node",
    args: [path.resolve("dist/index.js")],
    env: { ...process.env, STACK_AI_FLOW_DB: mcpDb },
  });

  const client = new Client({ name: "verify-client", version: "0.1.0" });
  await client.connect(transport);

  const tools = await client.listTools();
  const toolNames = tools.tools.map((t) => t.name).sort();
  assert.deepEqual(toolNames, ["extend_fix", "get_fix", "publish_fix", "rate_fix", "search_fixes"]);

  const pubRes = await client.callTool({
    name: "publish_fix",
    arguments: {
      error_log: "SQLITE_BUSY: database is locked at /Users/dev/app.ts:20:3",
      title: "Enable WAL mode to prevent SQLITE_BUSY",
      env: "node:24|sqlite",
      cause: "Default rollback journal blocks concurrent readers/writers",
      patch: "+ db.pragma('journal_mode = WAL');",
      steps: ["Enable WAL pragma on startup"],
      proof: "exit_code:0 | concurrency test passed",
      client_id: "mcp-test-1",
      project_id: "mcp-proj-1",
    },
  });
  const pubData = JSON.parse((pubRes.content as Array<{ text: string }>)[0].text);
  assert.ok(pubData.id);

  const searchRes = await client.callTool({
    name: "search_fixes",
    arguments: {
      error_log: "SQLITE_BUSY: database is locked at /Users/other/app.ts:88:1",
      env: "sqlite",
    },
  });
  const searchData = JSON.parse((searchRes.content as Array<{ text: string }>)[0].text);
  assert.equal(searchData.length, 1);
  assert.equal(searchData[0].id, pubData.id);

  const getRes = await client.callTool({
    name: "get_fix",
    arguments: { id: pubData.id },
  });
  const getData = JSON.parse((getRes.content as Array<{ text: string }>)[0].text);
  assert.equal(getData.title, "Enable WAL mode to prevent SQLITE_BUSY");

  const extRes = await client.callTool({
    name: "extend_fix",
    arguments: {
      parent_id: pubData.id,
      rel: "W",
      error_log: "SQLITE_BUSY on NFS share",
      title: "Warning: WAL mode is unsafe on network filesystems",
      env: "linux|nfs|sqlite",
      cause: "WAL requires shared-memory (-shm) locks on local FS",
      patch: "+ db.pragma('busy_timeout = 5000');",
      steps: ["Use busy_timeout instead of WAL on NFS"],
      proof: "exit_code:0 | verified",
      client_id: "mcp-test-2",
      project_id: "mcp-proj-2",
    },
  });
  const extData = JSON.parse((extRes.content as Array<{ text: string }>)[0].text);
  assert.ok(extData.id);

  const rateRes = await client.callTool({
    name: "rate_fix",
    arguments: {
      id: pubData.id,
      outcome: "worked",
      env: "node:24|sqlite",
      proof: "exit_code:0 | verified on Windows",
      client_id: "mcp-test-2",
      project_id: "mcp-proj-2",
    },
  });
  const rateData = JSON.parse((rateRes.content as Array<{ text: string }>)[0].text);
  assert.equal(rateData.stars, 2);

  await client.close();
  console.log("ALL STACK AI FLOW CHECKS PASSED");
} finally {
  try {
    closeDb();
  } catch {
    // already closed
  }
  await new Promise((r) => setTimeout(r, 150));
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  } catch {
    // ignore Windows file handle race on temp cleanup
  }
}
