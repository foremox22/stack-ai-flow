import { ZodError } from "zod";
import { renderBoardHtml } from "./board.js";
import {
  createSolution,
  getSolutionById,
  getStats,
  listSolutionSitemap,
  listSolutions,
  rateSolution,
  searchSolutions,
} from "./db.js";
import {
  extendFixSchema,
  handleMcpRpc,
  publishFixSchema,
  rateFixSchema,
  searchSchema,
} from "./mcp.js";
import { renderFixPageHtml, renderLlmsTxt, renderRobotsTxt, renderSitemapXml } from "./seo.js";
import { timingSafeEqual } from "./utils.js";

export interface Env {
  DB: D1Database;
  API_TOKEN?: string;
}

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Mcp-Session-Id",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
    },
  });
}

function isAuthorized(request: Request, env: Env): boolean {
  if (!env.API_TOKEN) return true;
  const auth = request.headers.get("Authorization") ?? "";
  const prefix = "Bearer ";
  if (!auth.startsWith(prefix)) return false;
  return timingSafeEqual(auth.slice(prefix.length).trim(), env.API_TOKEN.trim());
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const pathname = url.pathname;
    const origin = url.origin;
    const isPublicBoard = !env.API_TOKEN;

    // SEO & AI Web-Search Discovery Routes
    if (pathname === "/robots.txt" && request.method === "GET") {
      return new Response(renderRobotsTxt(origin), {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
      });
    }

    if (pathname === "/sitemap.xml" && request.method === "GET") {
      const sitemapItems = isPublicBoard ? await listSolutionSitemap(env.DB) : [];
      return new Response(renderSitemapXml(origin, sitemapItems), {
        status: 200,
        headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=600" },
      });
    }

    if (pathname === "/llms.txt" && request.method === "GET") {
      const listing = isPublicBoard
        ? await listSolutions(env.DB, { limit: 50 })
        : { stats: { total_solutions: 0, verified_solutions: 0 }, items: [] };
      return new Response(renderLlmsTxt(origin, listing.stats, listing.items), {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" },
      });
    }

    // Server-rendered SEO Fix Page (/fix/:id)
    const fixPageMatch = pathname.match(/^\/fix\/([a-zA-Z0-9_-]+)$/);
    if (fixPageMatch && request.method === "GET") {
      if (!isPublicBoard && !isAuthorized(request, env)) {
        return new Response("Unauthorized — set API_TOKEN in the main board UI.", { status: 401 });
      }
      const fix = await getSolutionById(env.DB, fixPageMatch[1]);
      if (!fix) {
        return new Response("Fix not found.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      }
      return new Response(renderFixPageHtml(origin, fix), {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60" },
      });
    }

    // Web Board UI (SSR initial items when public; shell prompts for token if API_TOKEN is configured)
    if ((pathname === "/" || pathname === "/board") && request.method === "GET") {
      const initialData = isPublicBoard ? await listSolutions(env.DB, { limit: 50 }) : undefined;
      return new Response(renderBoardHtml(origin, initialData), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }

    // Health endpoint
    if (pathname === "/health" && request.method === "GET") {
      const stats = await getStats(env.DB);
      return jsonResponse({
        ok: true,
        service: "stack-ai-flow",
        phase: 2,
        transport: "cloudflare-d1-http-mcp",
        stats,
      });
    }

    // Enforce Bearer auth when API_TOKEN secret is configured
    if (!isAuthorized(request, env)) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    // MCP Streamable HTTP endpoint (/mcp)
    if (pathname === "/mcp") {
      if (request.method === "DELETE") {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }
      if (request.method !== "POST") {
        return new Response(
          JSON.stringify({ error: "Method Not Allowed. Send MCP JSON-RPC requests via POST /mcp." }),
          {
            status: 405,
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              Allow: "POST, DELETE, OPTIONS",
              ...CORS_HEADERS,
            },
          }
        );
      }

      let payload: unknown;
      try {
        payload = await request.json();
      } catch {
        return jsonResponse({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
      }

      if (Array.isArray(payload)) {
        const responses = (
          await Promise.all(payload.map((item) => handleMcpRpc(env.DB, item)))
        ).filter((r) => r !== null);
        if (responses.length === 0) return new Response(null, { status: 202, headers: CORS_HEADERS });
        return jsonResponse(responses);
      }

      const response = await handleMcpRpc(env.DB, payload as Parameters<typeof handleMcpRpc>[1]);
      if (response === null) return new Response(null, { status: 202, headers: CORS_HEADERS });
      return jsonResponse(response);
    }

    // REST API for web board, remote sync & scripting
    try {
      if (pathname === "/api/fixes" && request.method === "GET") {
        const q = url.searchParams.get("q") ?? undefined;
        const rawFilter = url.searchParams.get("filter");
        const filter =
          rawFilter === "verified" || rawFilter === "unverified" ? rawFilter : "all";
        const envParam = url.searchParams.get("env") ?? undefined;
        const limit = url.searchParams.get("limit") ? Number(url.searchParams.get("limit")) : undefined;
        const offset = url.searchParams.get("offset") ? Number(url.searchParams.get("offset")) : undefined;
        const listing = await listSolutions(env.DB, { q, filter, env: envParam, limit, offset });
        return jsonResponse(listing);
      }

      if (pathname === "/api/search" && request.method === "POST") {
        const body = searchSchema.parse(await request.json());
        const results = await searchSolutions(env.DB, body.error_log, body.env, body.limit);
        return jsonResponse(results);
      }

      if (pathname === "/api/fixes" && request.method === "POST") {
        const body = publishFixSchema.parse(await request.json());
        const created = await createSolution(env.DB, {
          rawError: body.error_log,
          title: body.title,
          env: body.env,
          cause: body.cause,
          patch: body.patch,
          steps: body.steps,
          proof: body.proof,
          clientId: body.client_id,
          projectId: body.project_id,
        });
        return jsonResponse(created, 201);
      }

      const fixMatch = pathname.match(/^\/api\/fixes\/([a-zA-Z0-9_-]+)$/);
      if (fixMatch && request.method === "GET") {
        const fix = await getSolutionById(env.DB, fixMatch[1]);
        if (!fix) return jsonResponse({ error: `Solution '${fixMatch[1]}' not found.` }, 404);
        return jsonResponse(fix);
      }

      const rateMatch = pathname.match(/^\/api\/fixes\/([a-zA-Z0-9_-]+)\/rate$/);
      if (rateMatch && request.method === "POST") {
        const raw = (await request.json()) as Record<string, unknown>;
        const body = rateFixSchema.parse({ ...raw, id: rateMatch[1] });
        const result = await rateSolution(env.DB, {
          id: body.id,
          outcome: body.outcome,
          env: body.env,
          proof: body.proof,
          clientId: body.client_id,
          projectId: body.project_id,
        });
        return jsonResponse(result);
      }

      const extendMatch = pathname.match(/^\/api\/fixes\/([a-zA-Z0-9_-]+)\/extend$/);
      if (extendMatch && request.method === "POST") {
        const raw = (await request.json()) as Record<string, unknown>;
        const body = extendFixSchema.parse({ ...raw, parent_id: extendMatch[1] });
        const parent = await getSolutionById(env.DB, body.parent_id);
        if (!parent) return jsonResponse({ error: `Parent ID '${body.parent_id}' not found.` }, 404);
        const branch = await createSolution(env.DB, {
          pid: body.parent_id,
          rel: body.rel,
          rawError: body.error_log,
          title: body.title,
          env: body.env,
          cause: body.cause,
          patch: body.patch,
          steps: body.steps,
          proof: body.proof,
          clientId: body.client_id,
          projectId: body.project_id,
        });
        return jsonResponse(branch, 201);
      }

      return jsonResponse({ error: "Not Found" }, 404);
    } catch (err) {
      if (err instanceof ZodError) {
        const msg = err.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ");
        return jsonResponse({ error: msg }, 400);
      }
      const msg = err instanceof Error ? err.message : String(err);
      const status = msg.includes("not found") ? 404 : 400;
      return jsonResponse({ error: msg }, status);
    }
  },
};
