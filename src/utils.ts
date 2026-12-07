import crypto from "node:crypto";

/**
 * Scrub secrets (API keys, tokens, passwords, connection strings, local user paths) before storing in DB.
 */
export function scrubSecrets(input: string): string {
  return input
    // Common API keys & tokens (sk-..., ghp_..., AKIA..., xox...)
    .replace(
      /\b(sk-[a-zA-Z0-9_-]{16,}|gh[pousr]_[a-zA-Z0-9]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[a-zA-Z0-9-]{10,})\b/g,
      "[REDACTED_KEY]"
    )
    .replace(/(Bearer\s+)[a-zA-Z0-9._-]+/gi, "$1[REDACTED_TOKEN]")
    // Connection strings (postgres://, mongodb+srv://, redis://)
    .replace(/([a-zA-Z+]+:\/\/)[^:\s]+:[^@\s]+@/g, "$1[USER]:[PASS]@")
    // Sensitive keys in .env or JSON
    .replace(
      /((?:API_KEY|SECRET|TOKEN|PASSWORD|PRIVATE_KEY|AUTH)[A-Z0-9_]*\s*[:=]\s*["']?)[^\s"'\n]+/gi,
      "$1[REDACTED]"
    )
    // Personal machine paths (/Users/name/..., /home/name/..., C:\Users\name\...)
    .replace(/(\/Users\/|\/home\/|C:\\Users\\)[^\\/\s]+/g, "$1[USER]");
}

/**
 * Normalize an error log into a canonical signature (strip UUIDs, memory addresses, line numbers, timestamps).
 */
export function normalizeError(rawError: string): string {
  return scrubSecrets(rawError)
    .replace(/\b\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/g, "<TIME>")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<UUID>")
    .replace(/0x[0-9a-f]+/gi, "<HEX>")
    .replace(/(:\d+:\d+|line\s+\d+)/gi, ":<LINE>")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 500);
}

/**
 * Create a 16-character sig_hash for O(1) exact-match error lookup.
 */
export function computeSigHash(normError: string): string {
  return crypto.createHash("sha256").update(normError.toLowerCase()).digest("hex").slice(0, 16);
}

/**
 * Hash client_id + project_id to prevent duplicate votes from the same machine/project.
 */
export function computeVoterHash(clientId: string, projectId: string): string {
  return crypto
    .createHash("sha256")
    .update(`${clientId.trim()}:${projectId.trim()}`)
    .digest("hex")
    .slice(0, 12);
}

export function generateId(): string {
  return crypto.randomBytes(5).toString("hex"); // 10 chars compact ID
}
