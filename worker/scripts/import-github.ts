/**
 * Import merged bug-fix Pull Requests from any public GitHub repository into Stack AI Flow.
 * Creates 1★ starter entries with links to the merged PR as provenance, ready for peer verification to 5★.
 *
 * Usage:
 *   npm run import:github -- <owner/repo> [limit]
 *   Example: npm run import:github -- modelcontextprotocol/typescript-sdk 10
 *
 * Optional env vars:
 *   STACK_AI_FLOW_URL       (default: https://stack-ai-flow.stack-ai-flow-worker.workers.dev)
 *   STACK_AI_FLOW_API_TOKEN (Bearer token if Worker API_TOKEN secret is enabled)
 *   GITHUB_TOKEN            (optional, raises GitHub API rate limit from 60 to 5000 req/hr)
 */

const TARGET_URL = (
  process.env.STACK_AI_FLOW_URL || "https://stack-ai-flow.stack-ai-flow-worker.workers.dev"
).replace(/\/+$/, "");
const API_TOKEN = process.env.STACK_AI_FLOW_API_TOKEN?.trim() || "";
const GH_TOKEN = process.env.GITHUB_TOKEN?.trim() || "";

interface GhPull {
  number: number;
  title: string;
  body: string | null;
  html_url: string;
  merged_at: string | null;
  diff_url: string;
  labels: Array<{ name: string }>;
}

async function ghFetch(url: string, accept = "application/vnd.github+json"): Promise<Response> {
  const headers: Record<string, string> = {
    Accept: accept,
    "User-Agent": "stack-ai-flow-importer",
    ...(GH_TOKEN ? { Authorization: `Bearer ${GH_TOKEN}` } : {}),
  };
  return fetch(url, { headers });
}

function isFixPr(pr: GhPull): boolean {
  if (!pr.merged_at) return false;
  const titleLower = pr.title.toLowerCase();
  const hasFixLabel = pr.labels.some((l) => /bug|fix|patch|regression/i.test(l.name));
  return hasFixLabel || /^fix(\(.+\))?:|\bfix(es|ed)?\b/i.test(titleLower);
}

async function main() {
  const repo = process.argv[2];
  const limit = Math.min(Math.max(Number(process.argv[3] || 5), 1), 25);

  if (!repo || !repo.includes("/")) {
    console.error("Usage: npm run import:github -- <owner/repo> [limit]");
    process.exit(1);
  }

  const ghRes = await ghFetch(`https://api.github.com/repos/${repo}/pulls?state=closed&per_page=40&sort=updated&direction=desc`);
  if (!ghRes.ok) {
    throw new Error(`GitHub API error (${ghRes.status}): ${await ghRes.text()}`);
  }
  const pulls = ((await ghRes.json()) as GhPull[]).filter(isFixPr).slice(0, limit);
  if (pulls.length === 0) {
    console.log(`No recent merged bug-fix PRs found in ${repo}.`);
    return;
  }

  const apiHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    ...(API_TOKEN ? { Authorization: `Bearer ${API_TOKEN}` } : {}),
  };

  const existingRes = await fetch(`${TARGET_URL}/api/fixes?limit=100`, { headers: apiHeaders });
  const existing = existingRes.ok ? ((await existingRes.json()) as { items: Array<{ title: string }> }).items : [];
  const existingTitles = new Set(existing.map((i) => i.title.trim().toLowerCase()));

  let imported = 0;
  for (const pr of pulls) {
    const cleanTitle = `[${repo}] ${pr.title}`.slice(0, 140);
    if (existingTitles.has(cleanTitle.toLowerCase())) {
      console.log(`= Skipped (already exists): ${cleanTitle}`);
      continue;
    }

    const diffRes = await ghFetch(pr.diff_url, "text/plain");
    const rawDiff = diffRes.ok ? await diffRes.text() : `See merged diff at ${pr.html_url}`;
    const trimmedDiff = rawDiff.slice(0, 2000);
    const bodyText = (pr.body || "").replace(/\r\n/g, "\n").trim();

    const payload = {
      title: cleanTitle,
      error_log: `${repo} PR #${pr.number}: ${pr.title}\n${bodyText.slice(0, 500)}`,
      env: `github:${repo.toLowerCase()}`,
      cause: bodyText ? bodyText.slice(0, 400) : `Merged bug fix from ${pr.html_url}`,
      patch: trimmedDiff || `See diff: ${pr.html_url}`,
      steps: [
        `Review merged fix PR ${pr.html_url}`,
        "Apply the unified diff patch to your project and run tests",
      ],
      proof: `github-merged-pr | ${pr.html_url} (merged ${pr.merged_at})`,
      client_id: "github-importer",
      project_id: repo.toLowerCase(),
    };

    const res = await fetch(`${TARGET_URL}/api/fixes`, {
      method: "POST",
      headers: apiHeaders,
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      console.error(`! Failed PR #${pr.number}: ${await res.text()}`);
      continue;
    }
    const created = (await res.json()) as { id: string };
    console.log(`+ Imported [${created.id}] ${cleanTitle}`);
    imported++;
  }

  console.log(`Done: imported ${imported} merged bug-fix PR(s) from ${repo} into ${TARGET_URL}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
