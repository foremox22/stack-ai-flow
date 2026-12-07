/**
 * Scrub secrets (API keys, tokens, passwords, connection strings, local user paths) before storing in D1.
 */
export function scrubSecrets(input: string): string {
  return input
    .replace(
      /\b(sk-[a-zA-Z0-9_-]{16,}|gh[pousr]_[a-zA-Z0-9]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[a-zA-Z0-9-]{10,})\b/g,
      "[REDACTED_KEY]"
    )
    .replace(/(Bearer\s+)[a-zA-Z0-9._-]+/gi, "$1[REDACTED_TOKEN]")
    .replace(/([a-zA-Z+]+:\/\/)[^:\s]+:[^@\s]+@/g, "$1[USER]:[PASS]@")
    .replace(
      /((?:API_KEY|SECRET|TOKEN|PASSWORD|PRIVATE_KEY|AUTH)[A-Z0-9_]*\s*[:=]\s*["']?)[^\s"'\n]+/gi,
      "$1[REDACTED]"
    )
    .replace(/(\/Users\/|\/home\/|C:\\Users\\)[^\\/\s]+/g, "$1[USER]");
}

/**
 * Normalize an error log into a canonical signature (strip timestamps, UUIDs, memory addresses, line numbers).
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

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Create a 16-character sig_hash for O(1) exact-match lookup (matches local Phase 1 hash).
 */
export async function computeSigHash(normError: string): Promise<string> {
  return (await sha256Hex(normError.toLowerCase())).slice(0, 16);
}

/**
 * Hash client_id + project_id to prevent duplicate votes from the same machine/project.
 */
export async function computeVoterHash(clientId: string, projectId: string): Promise<string> {
  return (await sha256Hex(`${clientId.trim()}:${projectId.trim()}`)).slice(0, 12);
}

export function generateId(): string {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Constant-time string comparison for Bearer API token auth.
 */
export function timingSafeEqual(a: string, b: string): boolean {
  const aBytes = new TextEncoder().encode(a);
  const bBytes = new TextEncoder().encode(b);
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) {
    diff |= aBytes[i] ^ bBytes[i];
  }
  return diff === 0;
}
