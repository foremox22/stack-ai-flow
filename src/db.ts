import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { computeSigHash, computeVoterHash, generateId, normalizeError, scrubSecrets } from "./utils.js";

export type RelationType = "A" | "E" | "L" | "W"; // A=Adapt, E=EdgeCase, L=Alternative, W=Warning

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

const DB_PATH =
  process.env.STACK_AI_FLOW_DB ||
  process.env.AI_OVERFLOW_DB ||
  path.join(process.cwd(), "brain.db");

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new Database(DB_PATH);

// Enable WAL mode for fast concurrent reads/writes
db.pragma("journal_mode = WAL");
db.pragma("synchronous = NORMAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS solutions (
    id TEXT PRIMARY KEY,
    pid TEXT NULL,
    rel TEXT NULL,
    sig_hash TEXT NOT NULL,
    err_norm TEXT NOT NULL,
    title TEXT NOT NULL,
    env TEXT NOT NULL,
    cause TEXT NOT NULL,
    patch TEXT NOT NULL,
    steps TEXT NOT NULL,
    stars INTEGER NOT NULL DEFAULT 1,
    fails INTEGER NOT NULL DEFAULT 0,
    verified INTEGER NOT NULL DEFAULT 0,
    voters TEXT NOT NULL DEFAULT '',
    proofs TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sig_hash ON solutions(sig_hash, verified DESC, stars DESC);
  CREATE INDEX IF NOT EXISTS idx_pid ON solutions(pid);

  CREATE VIRTUAL TABLE IF NOT EXISTS solutions_fts USING fts5(
    id UNINDEXED,
    title,
    err_norm,
    cause,
    env,
    content='solutions',
    content_rowid='rowid'
  );

  CREATE TRIGGER IF NOT EXISTS solutions_ai AFTER INSERT ON solutions BEGIN
    INSERT INTO solutions_fts(rowid, id, title, err_norm, cause, env)
    VALUES (new.rowid, new.id, new.title, new.err_norm, new.cause, new.env);
  END;

  CREATE TRIGGER IF NOT EXISTS solutions_ad AFTER DELETE ON solutions BEGIN
    INSERT INTO solutions_fts(solutions_fts, rowid, id, title, err_norm, cause, env)
    VALUES('delete', old.rowid, old.id, old.title, old.err_norm, old.cause, old.env);
  END;

  CREATE TRIGGER IF NOT EXISTS solutions_au AFTER UPDATE OF title, err_norm, cause, env ON solutions BEGIN
    INSERT INTO solutions_fts(solutions_fts, rowid, id, title, err_norm, cause, env)
    VALUES('delete', old.rowid, old.id, old.title, old.err_norm, old.cause, old.env);
    INSERT INTO solutions_fts(rowid, id, title, err_norm, cause, env)
    VALUES (new.rowid, new.id, new.title, new.err_norm, new.cause, new.env);
  END;
`);

export function closeDb() {
  db.close();
}

export function searchSolutions(rawError: string, envFilter?: string, limit = 5) {
  const normError = normalizeError(rawError);
  const sigHash = computeSigHash(normError);

  // 1. Exact Match lookup via sig_hash first (O(1))
  let rows = db
    .prepare(
      `SELECT id, pid, rel, title, env, stars, fails, verified
       FROM solutions
       WHERE sig_hash = ?
       ORDER BY verified DESC, stars DESC, fails ASC
       LIMIT ?`
    )
    .all(sigHash, limit) as Partial<SolutionRow>[];

  // 2. Fallback: FTS5 keyword search on normalized error tokens
  if (rows.length === 0) {
    const tokens = Array.from(new Set(normError.match(/[a-zA-Z0-9_]{3,}/g) || [])).slice(0, 8);
    if (tokens.length > 0) {
      const ftsQuery = tokens.map((t) => `"${t}"`).join(" OR ");
      rows = db
        .prepare(
          `SELECT s.id, s.pid, s.rel, s.title, s.env, s.stars, s.fails, s.verified
           FROM solutions_fts
           JOIN solutions s ON s.rowid = solutions_fts.rowid
           WHERE solutions_fts MATCH ?
           ORDER BY s.verified DESC, s.stars DESC, rank
           LIMIT ?`
        )
        .all(ftsQuery, limit) as Partial<SolutionRow>[];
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

  // Attach child branch headers (lazy-loaded without patch to save tokens)
  const getChildren = db.prepare(
    `SELECT id, rel, title, env, stars, verified FROM solutions WHERE pid = ? ORDER BY verified DESC, stars DESC`
  );

  return rows.map((r) => ({
    ...r,
    badge: r.verified ? "5★ VERIFIED" : `${r.stars}★`,
    branches: getChildren.all(r.id),
  }));
}

export function getSolutionById(id: string) {
  const row = db.prepare(`SELECT * FROM solutions WHERE id = ?`).get(id) as SolutionRow | undefined;
  if (!row) return null;

  const branches = db
    .prepare(
      `SELECT id, rel, title, env, stars, verified FROM solutions WHERE pid = ? ORDER BY verified DESC, stars DESC`
    )
    .all(id);

  return {
    id: row.id,
    pid: row.pid,
    rel: row.rel,
    badge: row.verified ? "5★ VERIFIED" : `${row.stars}★ (${row.fails} fails)`,
    title: row.title,
    env: row.env,
    cause: row.cause,
    patch: row.patch,
    steps: JSON.parse(row.steps) as string[],
    proofs: JSON.parse(row.proofs) as Array<{ env: string; proof: string }>,
    branches,
  };
}

export function createSolution(params: {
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
}) {
  const id = generateId();
  const errNorm = normalizeError(params.rawError);
  const sigHash = computeSigHash(errNorm);
  const voterHash = computeVoterHash(params.clientId, params.projectId);

  const cleanTitle = scrubSecrets(params.title).slice(0, 140);
  const cleanEnv = scrubSecrets(params.env).slice(0, 120);
  const cleanCause = scrubSecrets(params.cause);
  const cleanPatch = scrubSecrets(params.patch);
  const cleanSteps = JSON.stringify(params.steps.map((s) => scrubSecrets(s)));
  const initialProofs = JSON.stringify([{ env: cleanEnv, proof: scrubSecrets(params.proof) }]);

  db.prepare(
    `INSERT INTO solutions (id, pid, rel, sig_hash, err_norm, title, env, cause, patch, steps, stars, fails, verified, voters, proofs, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 0, ?, ?, ?)`
  ).run(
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
  );

  return { id, sig_hash: sigHash, stars: 1, verified: false };
}

export function rateSolution(params: {
  id: string;
  outcome: "worked" | "failed";
  env: string;
  proof: string;
  clientId: string;
  projectId: string;
}) {
  const row = db.prepare(`SELECT * FROM solutions WHERE id = ?`).get(params.id) as SolutionRow | undefined;
  if (!row) throw new Error(`Solution ID '${params.id}' not found.`);

  const voterHash = computeVoterHash(params.clientId, params.projectId);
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
  // Unlock 5★ Verification when stars >= 5 from unique sources and stars > fails * 2
  const isVerified = newStars >= 5 && newStars > newFails * 2 ? 1 : 0;

  const proofs = JSON.parse(row.proofs) as Array<{ env: string; proof: string }>;
  if (params.outcome === "worked" && proofs.length < 10) {
    proofs.push({
      env: scrubSecrets(params.env).slice(0, 100),
      proof: scrubSecrets(params.proof).slice(0, 200),
    });
  }

  db.prepare(
    `UPDATE solutions
     SET stars = ?, fails = ?, verified = ?, voters = ?, proofs = ?
     WHERE id = ?`
  ).run(newStars, newFails, isVerified, voterList.join(","), JSON.stringify(proofs), params.id);

  return {
    status: "recorded",
    stars: newStars,
    fails: newFails,
    verified: Boolean(isVerified),
    just_unlocked_verification: !row.verified && Boolean(isVerified),
  };
}
