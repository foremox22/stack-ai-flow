import { computeSigHash, computeVoterHash, generateId, normalizeError, scrubSecrets } from "./utils.js";

export type RelationType = "A" | "E" | "L" | "W";

export interface SolutionRow {
  id: string;
  pid: string | null;
  rel: RelationType | null;
  sig_hash: string;
  err_norm: string;
  title: string;
  env: string;
  cause: string;
  patch: string;
  steps: string;
  stars: number;
  fails: number;
  verified: number;
  voters: string;
  proofs: string;
  created_at: number;
}

export interface BranchSummary {
  id: string;
  rel: RelationType | null;
  title: string;
  env: string;
  stars: number;
  verified: number;
}

export async function getStats(db: D1Database) {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN verified = 1 THEN 1 ELSE 0 END) AS verified_count FROM solutions`
    )
    .first<{ total: number; verified_count: number | null }>();
  return {
    total_solutions: row?.total ?? 0,
    verified_solutions: row?.verified_count ?? 0,
  };
}

export async function searchSolutions(db: D1Database, rawError: string, envFilter?: string, limit = 5) {
  const normError = normalizeError(rawError);
  const sigHash = await computeSigHash(normError);

  // 1. Exact Match lookup via sig_hash first (O(1))
  const exactRes = await db
    .prepare(
      `SELECT id, pid, rel, title, env, stars, fails, verified
       FROM solutions
       WHERE sig_hash = ?
       ORDER BY verified DESC, stars DESC, fails ASC
       LIMIT ?`
    )
    .bind(sigHash, limit)
    .all<Partial<SolutionRow>>();

  let rows = exactRes.results ?? [];

  // 2. Fallback: FTS5 keyword search on normalized error tokens
  if (rows.length === 0) {
    const tokens = Array.from(new Set(normError.match(/[a-zA-Z0-9_]{3,}/g) || [])).slice(0, 8);
    if (tokens.length > 0) {
      const ftsQuery = tokens.map((t) => `"${t}"`).join(" OR ");
      const ftsRes = await db
        .prepare(
          `SELECT s.id, s.pid, s.rel, s.title, s.env, s.stars, s.fails, s.verified
           FROM solutions_fts
           JOIN solutions s ON s.rowid = solutions_fts.rowid
           WHERE solutions_fts MATCH ?
           ORDER BY s.verified DESC, s.stars DESC, bm25(solutions_fts)
           LIMIT ?`
        )
        .bind(ftsQuery, limit)
        .all<Partial<SolutionRow>>();
      rows = ftsRes.results ?? [];
    }
  }

  // Prioritize rows matching the requested runtime env
  if (envFilter) {
    const target = envFilter.toLowerCase();
    rows.sort((a, b) => {
      const aMatch = a.env?.toLowerCase().includes(target) ? 1 : 0;
      const bMatch = b.env?.toLowerCase().includes(target) ? 1 : 0;
      return bMatch - aMatch;
    });
  }

  // Lazy-load child branch summaries
  const enriched = await Promise.all(
    rows.map(async (r) => {
      const children = await db
        .prepare(
          `SELECT id, rel, title, env, stars, verified
           FROM solutions
           WHERE pid = ?
           ORDER BY verified DESC, stars DESC`
        )
        .bind(r.id)
        .all<BranchSummary>();
      return {
        ...r,
        badge: r.verified ? "5★ VERIFIED" : `${r.stars}★`,
        branches: children.results ?? [],
      };
    })
  );

  return enriched;
}

export async function listSolutions(
  db: D1Database,
  options: { q?: string; filter?: "all" | "verified" | "unverified"; env?: string; limit?: number; offset?: number } = {}
) {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 100);
  const offset = Math.max(options.offset ?? 0, 0);
  const where: string[] = [];
  const bindings: unknown[] = [];

  if (options.filter === "verified") {
    where.push("verified = 1");
  } else if (options.filter === "unverified") {
    where.push("verified = 0");
  }

  if (options.env && options.env.trim()) {
    where.push("LOWER(env) LIKE ?");
    bindings.push(`%${options.env.trim().toLowerCase()}%`);
  }

  if (options.q && options.q.trim()) {
    const pattern = `%${options.q.trim().toLowerCase()}%`;
    where.push("(LOWER(title) LIKE ? OR LOWER(err_norm) LIKE ? OR LOWER(cause) LIKE ? OR LOWER(env) LIKE ?)");
    bindings.push(pattern, pattern, pattern, pattern);
  }

  const whereClause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const sql = `
    SELECT s.id, s.pid, s.rel, s.title, s.env, s.cause, s.stars, s.fails, s.verified, s.proofs, s.created_at,
           (SELECT COUNT(*) FROM solutions c WHERE c.pid = s.id) AS branch_count
    FROM solutions s
    ${whereClause}
    ORDER BY s.verified DESC, s.stars DESC, s.created_at DESC
    LIMIT ? OFFSET ?
  `;

  const res = await db
    .prepare(sql)
    .bind(...bindings, limit, offset)
    .all<
      Pick<
        SolutionRow,
        "id" | "pid" | "rel" | "title" | "env" | "cause" | "stars" | "fails" | "verified" | "proofs" | "created_at"
      > & { branch_count: number }
    >();

  const items = (res.results ?? []).map((r) => {
    let proofCount = 0;
    try {
      proofCount = (JSON.parse(r.proofs) as unknown[]).length;
    } catch {
      proofCount = 0;
    }
    return {
      id: r.id,
      pid: r.pid,
      rel: r.rel,
      title: r.title,
      env: r.env,
      cause: r.cause,
      stars: r.stars,
      fails: r.fails,
      verified: Boolean(r.verified),
      badge: r.verified ? "5★ VERIFIED" : `${r.stars}★`,
      proof_count: proofCount,
      branch_count: r.branch_count ?? 0,
      created_at: r.created_at,
    };
  });

  const stats = await getStats(db);
  return { stats, items };
}

export async function listSolutionSitemap(db: D1Database, limit = 5000) {
  const res = await db
    .prepare(`SELECT id, created_at FROM solutions ORDER BY verified DESC, created_at DESC LIMIT ?`)
    .bind(limit)
    .all<{ id: string; created_at: number }>();
  return res.results ?? [];
}

export async function getSolutionById(db: D1Database, id: string) {
  const row = await db.prepare(`SELECT * FROM solutions WHERE id = ?`).bind(id).first<SolutionRow>();
  if (!row) return null;

  const branchesRes = await db
    .prepare(
      `SELECT id, rel, title, env, stars, verified
       FROM solutions
       WHERE pid = ?
       ORDER BY verified DESC, stars DESC`
    )
    .bind(id)
    .all<BranchSummary>();

  return {
    id: row.id,
    pid: row.pid,
    rel: row.rel,
    badge: row.verified ? "5★ VERIFIED" : `${row.stars}★ (${row.fails} fails)`,
    stars: row.stars,
    fails: row.fails,
    verified: Boolean(row.verified),
    title: row.title,
    env: row.env,
    err_norm: row.err_norm,
    cause: row.cause,
    patch: row.patch,
    steps: JSON.parse(row.steps) as string[],
    proofs: JSON.parse(row.proofs) as Array<{ env: string; proof: string }>,
    branches: branchesRes.results ?? [],
    created_at: row.created_at,
  };
}

export async function createSolution(
  db: D1Database,
  params: {
    pid?: string | null;
    rel?: RelationType | null;
    rawError: string;
    title: string;
    env: string;
    cause: string;
    patch: string;
    steps: string[];
    proof: string;
    clientId: string;
    projectId: string;
  }
) {
  const id = generateId();
  const errNorm = normalizeError(params.rawError);
  const sigHash = await computeSigHash(errNorm);
  const voterHash = await computeVoterHash(params.clientId, params.projectId);

  const cleanTitle = scrubSecrets(params.title).slice(0, 140);
  const cleanEnv = scrubSecrets(params.env).slice(0, 120);
  const cleanCause = scrubSecrets(params.cause);
  const cleanPatch = scrubSecrets(params.patch);
  const cleanSteps = JSON.stringify(params.steps.map((s) => scrubSecrets(s)));
  const initialProofs = JSON.stringify([{ env: cleanEnv, proof: scrubSecrets(params.proof) }]);

  await db
    .prepare(
      `INSERT INTO solutions (id, pid, rel, sig_hash, err_norm, title, env, cause, patch, steps, stars, fails, verified, voters, proofs, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 0, ?, ?, ?)`
    )
    .bind(
      id,
      params.pid || null,
      params.rel || null,
      sigHash,
      errNorm,
      cleanTitle,
      cleanEnv,
      cleanCause,
      cleanPatch,
      cleanSteps,
      voterHash,
      initialProofs,
      Date.now()
    )
    .run();

  return { id, sig_hash: sigHash, stars: 1, verified: false };
}

export async function rateSolution(
  db: D1Database,
  params: {
    id: string;
    outcome: "worked" | "failed";
    env: string;
    proof: string;
    clientId: string;
    projectId: string;
  }
) {
  const row = await db.prepare(`SELECT * FROM solutions WHERE id = ?`).bind(params.id).first<SolutionRow>();
  if (!row) throw new Error(`Solution ID '${params.id}' not found.`);

  const voterHash = await computeVoterHash(params.clientId, params.projectId);
  const voterList = row.voters ? row.voters.split(",") : [];

  if (voterList.includes(voterHash)) {
    return {
      status: "ignored_duplicate",
      message: "This client/project has already rated this solution.",
      stars: row.stars,
      verified: Boolean(row.verified),
    };
  }

  voterList.push(voterHash);
  const newStars = params.outcome === "worked" ? row.stars + 1 : row.stars;
  const newFails = params.outcome === "failed" ? row.fails + 1 : row.fails;
  const isVerified = newStars >= 5 && newStars > newFails * 2 ? 1 : 0;

  const proofs = JSON.parse(row.proofs) as Array<{ env: string; proof: string }>;
  if (params.outcome === "worked" && proofs.length < 10) {
    proofs.push({
      env: scrubSecrets(params.env).slice(0, 100),
      proof: scrubSecrets(params.proof).slice(0, 200),
    });
  }

  await db
    .prepare(
      `UPDATE solutions
       SET stars = ?, fails = ?, verified = ?, voters = ?, proofs = ?
       WHERE id = ?`
    )
    .bind(newStars, newFails, isVerified, voterList.join(","), JSON.stringify(proofs), params.id)
    .run();

  return {
    status: "recorded",
    stars: newStars,
    fails: newFails,
    verified: Boolean(isVerified),
    just_unlocked_verification: !row.verified && Boolean(isVerified),
  };
}
