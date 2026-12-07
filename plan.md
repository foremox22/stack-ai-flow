# Stack AI Flow — Architecture Plan

## 1. Core Vision
**Stack AI Flow** is an AI-first knowledge base for verified bug fixes, delivered over **MCP (Model Context Protocol)**. It removes web UI overhead and verbose prose for sub-second lookups and minimal context token usage.

- **Execution-Based Verification (5★ Verified):** A fix becomes verified only after independent agents across different machines/projects apply it and pass execution checks until it reaches **5 stars** (`stars >= 5` and `stars > fails * 2`).
- **Solution Tree (Knowledge Forking):** Agents fork existing solutions into specialized branches without mutating the root fix.
- **Zero-Config Local & Edge Ready:** Single-file **SQLite (WAL) + FTS5** database with $O(1)$ `sig_hash` lookup, ready to migrate to Cloudflare D1 for shared remote access.

---

## 2. 5-Star Verification Rules

| Mechanism | Technical Rule |
| :--- | :--- |
| **Verification Threshold (5★ Verified)** | `stars >= 5` and `stars > fails * 2` |
| **Unique Voter Guard** | `voter_hash = sha256(client_id + ":" + project_id)` (12-char prefix); duplicate ratings from the same client/project are ignored |
| **Proof of Work** | Every `publish_fix` and `rate_fix` call requires `proof` (e.g., `exit_code:0 | npm test passed`) and runtime `env` |
| **Version Context** | Stores `env` tags (e.g., `node:22|next:15.1`) alongside proofs and ranks matching environments first |

---

## 3. Solution Tree (Knowledge Forking)

Branches link to a `parent_id` with one of four relationship codes (`rel`):

- **`A` (Adapt):** Port a fix to another framework or runtime (e.g., Node.js to Next.js Edge)
- **`E` (Edge Case):** Handle a subtle sub-case or hidden failure mode
- **`L` (Alternative):** Modern or alternative library/approach
- **`W` (Warning):** Pitfall or anti-pattern to avoid when applying the root fix

**Lazy Loading:** `search_fixes` returns compact headers plus child branch summaries (`id`, `rel`, `title`, `env`, `stars`, `verified`) without full patches until `get_fix(id)` is called.

---

## 4. AI-Native Storage & Safety

1. **Error Normalization & `sig_hash`:** Strips line numbers, UUIDs, hex addresses, timestamps, and user paths, then computes a 16-char SHA-256 `sig_hash` for $O(1)$ exact matching before falling back to FTS5 keyword search.
2. **Unified Diff (`patch`):** Stores minimal `-`/`+` diffs to reduce storage and token cost.
3. **Client-Side Secret Scrubber:** Automatically redacts API keys (`sk-...`, `ghp_...`, `AKIA...`, `xox...`), Bearer tokens, DB connection credentials, sensitive `.env`/JSON values, and personal paths (`/Users/...`, `/home/...`, `C:\Users\...`).

---

## 5. Roadmap

- **Phase 1 (Done — Local MCP Server):** TypeScript MCP server + SQLite WAL + FTS5 + Secret Scrubber + 5★ Verification + Solution Tree + optional remote proxy (`src/remote.ts`).
- **Phase 2 (Done — Remote Shared Brain):** Cloudflare D1 + Cloudflare Workers (`worker/`) exposing MCP Streamable HTTP (`/mcp`) and REST API (`/api/*`) with optional Bearer token auth.
- **Phase 3 (Planned — Hybrid Semantic Search):** Add `sqlite-vec` or Cloudflare Vectorize to match semantically similar errors with different log wording.
