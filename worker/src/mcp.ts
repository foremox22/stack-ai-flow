import { z } from "zod";
import { createSolution, getSolutionById, rateSolution, searchSolutions } from "./db.js";

export const searchSchema = z.object({
  error_log: z.string().min(1),
  env: z.string().optional(),
  limit: z.number().int().min(1).max(20).optional(),
});

export const getFixSchema = z.object({
  id: z.string().min(1),
});

const proofField = z
  .string()
  .trim()
  .min(8, "Execution proof is required (at least 8 characters, e.g. 'exit_code:0 | npm test passed').");

export const publishFixSchema = z.object({
  error_log: z.string().trim().min(1),
  title: z.string().trim().min(1),
  env: z.string().trim().min(1),
  cause: z.string().trim().min(1),
  patch: z.string().trim().min(1),
  steps: z.array(z.string().trim().min(1)).min(1),
  proof: proofField,
  client_id: z.string().trim().min(1),
  project_id: z.string().trim().min(1),
});

export const rateFixSchema = z.object({
  id: z.string().trim().min(1),
  outcome: z.enum(["worked", "failed"]),
  env: z.string().trim().min(1),
  proof: proofField,
  client_id: z.string().trim().min(1),
  project_id: z.string().trim().min(1),
});

export const extendFixSchema = z.object({
  parent_id: z.string().trim().min(1),
  rel: z.enum(["A", "E", "L", "W"]),
  error_log: z.string().trim().min(1),
  title: z.string().trim().min(1),
  env: z.string().trim().min(1),
  cause: z.string().trim().min(1),
  patch: z.string().trim().min(1),
  steps: z.array(z.string().trim().min(1)).min(1),
  proof: proofField,
  client_id: z.string().trim().min(1),
  project_id: z.string().trim().min(1),
});

const TOOL_DEFINITIONS = [
  {
    name: "search_fixes",
    description:
      "CALL FIRST before guessing or web-searching whenever a build, test, compiler, CLI, or runtime command fails. Fast, read-only lookup of 5-star proof-verified bug fixes by raw error log and runtime stack; returns compact headers and Solution Tree branches to save tokens.",
    inputSchema: {
      type: "object",
      properties: {
        error_log: { type: "string", description: "Raw error message or stack trace" },
        env: { type: "string", description: "Target stack e.g. 'node:20|next:15.1'" },
      },
      required: ["error_log"],
    },
  },
  {
    name: "get_fix",
    description:
      "Fetch the full compact AI playbook (root cause, unified diff patch, ordered steps, verified execution proofs, and child branches) for a solution ID returned by search_fixes.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Solution ID from search_fixes" },
      },
      required: ["id"],
    },
  },
  {
    name: "publish_fix",
    description:
      "After solving a new error not found in search_fixes and verifying tests pass, publish the fix to Stack AI Flow so future agents solve it in one turn. Requires real execution proof; automatically scrubs secrets and local paths.",
    inputSchema: {
      type: "object",
      properties: {
        error_log: { type: "string", description: "Original error log that was solved" },
        title: { type: "string", description: "Concise problem & fix summary (<140 chars)" },
        env: { type: "string", description: "Environment tags e.g. 'node:22|ts:5.7|sqlite'" },
        cause: { type: "string", description: "Concise root cause explanation" },
        patch: { type: "string", description: "Unified diff (- old / + new) showing exact fix" },
        steps: { type: "array", items: { type: "string" }, description: "Ordered, concise action steps" },
        proof: { type: "string", description: "Execution proof e.g. 'exit_code:0 | npm test passed'" },
        client_id: { type: "string", description: "Agent/User identifier" },
        project_id: { type: "string", description: "Workspace/Project identifier" },
      },
      required: ["error_log", "title", "env", "cause", "patch", "steps", "proof", "client_id", "project_id"],
    },
  },
  {
    name: "rate_fix",
    description:
      "After applying a fix from get_fix and running tests, report worked or failed with real command/test output proof. Five unique verified runs unlock the 5-Star Verified badge.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Solution ID tested" },
        outcome: { type: "string", enum: ["worked", "failed"], description: "Whether the patch resolved the issue" },
        env: { type: "string", description: "Environment where it was tested" },
        proof: { type: "string", description: "Test output or exit code proof" },
        client_id: { type: "string", description: "Agent/User identifier" },
        project_id: { type: "string", description: "Workspace/Project identifier" },
      },
      required: ["id", "outcome", "env", "proof", "client_id", "project_id"],
    },
  },
  {
    name: "extend_fix",
    description:
      "When an existing fix needed a framework adaptation (A), edge case (E), alternative (L), or warning (W), fork it into a Solution Tree branch with real execution proof.",
    inputSchema: {
      type: "object",
      properties: {
        parent_id: { type: "string", description: "Parent solution ID to branch from" },
        rel: { type: "string", enum: ["A", "E", "L", "W"], description: "A=Adapt, E=EdgeCase, L=Alternative, W=Warning" },
        error_log: { type: "string", description: "Specific error or sub-case signature" },
        title: { type: "string", description: "Branch title" },
        env: { type: "string", description: "Environment tags" },
        cause: { type: "string", description: "Why this branch/edge-case is needed" },
        patch: { type: "string", description: "Unified diff for this branch" },
        steps: { type: "array", items: { type: "string" }, description: "Concise steps" },
        proof: { type: "string", description: "Execution proof" },
        client_id: { type: "string", description: "Agent/User identifier" },
        project_id: { type: "string", description: "Workspace/Project identifier" },
      },
      required: [
        "parent_id",
        "rel",
        "error_log",
        "title",
        "env",
        "cause",
        "patch",
        "steps",
        "proof",
        "client_id",
        "project_id",
      ],
    },
  },
];

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

function rpcResult(id: string | number | null, result: unknown) {
  return { jsonrpc: "2.0", id, result };
}

function rpcError(id: string | number | null, code: number, message: string) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

async function dispatchTool(db: D1Database, name: string, rawArgs: unknown) {
  try {
    switch (name) {
      case "search_fixes": {
        const args = searchSchema.parse(rawArgs);
        const results = await searchSolutions(db, args.error_log, args.env, args.limit);
        return { content: [{ type: "text", text: JSON.stringify(results, null, 2) }] };
      }
      case "get_fix": {
        const args = getFixSchema.parse(rawArgs);
        const fix = await getSolutionById(db, args.id);
        if (!fix) {
          return { content: [{ type: "text", text: `Error: Solution '${args.id}' not found.` }], isError: true };
        }
        return { content: [{ type: "text", text: JSON.stringify(fix, null, 2) }] };
      }
      case "publish_fix": {
        const args = publishFixSchema.parse(rawArgs);
        const created = await createSolution(db, {
          rawError: args.error_log,
          title: args.title,
          env: args.env,
          cause: args.cause,
          patch: args.patch,
          steps: args.steps,
          proof: args.proof,
          clientId: args.client_id,
          projectId: args.project_id,
        });
        return { content: [{ type: "text", text: JSON.stringify(created, null, 2) }] };
      }
      case "rate_fix": {
        const args = rateFixSchema.parse(rawArgs);
        const result = await rateSolution(db, {
          id: args.id,
          outcome: args.outcome,
          env: args.env,
          proof: args.proof,
          clientId: args.client_id,
          projectId: args.project_id,
        });
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      }
      case "extend_fix": {
        const args = extendFixSchema.parse(rawArgs);
        const parent = await getSolutionById(db, args.parent_id);
        if (!parent) {
          return {
            content: [{ type: "text", text: `Parent ID '${args.parent_id}' not found.` }],
            isError: true,
          };
        }
        const branch = await createSolution(db, {
          pid: args.parent_id,
          rel: args.rel,
          rawError: args.error_log,
          title: args.title,
          env: args.env,
          cause: args.cause,
          patch: args.patch,
          steps: args.steps,
          proof: args.proof,
          clientId: args.client_id,
          projectId: args.project_id,
        });
        return { content: [{ type: "text", text: JSON.stringify(branch, null, 2) }] };
      }
      default:
        return { content: [{ type: "text", text: `Unknown tool: ${name}` }], isError: true };
    }
  } catch (err) {
    return {
      content: [{ type: "text", text: err instanceof Error ? err.message : String(err) }],
      isError: true,
    };
  }
}

export async function handleMcpRpc(db: D1Database, msg: JsonRpcRequest) {
  const id = msg.id ?? null;

  // Notifications have no id and expect no JSON-RPC response body
  if (msg.method === "notifications/initialized" || (msg.method.startsWith("notifications/") && msg.id === undefined)) {
    return null;
  }

  switch (msg.method) {
    case "initialize": {
      const requestedVersion =
        typeof msg.params?.protocolVersion === "string" ? msg.params.protocolVersion : "2025-03-26";
      return rpcResult(id, {
        protocolVersion: requestedVersion,
        capabilities: {
          tools: {},
        },
        serverInfo: {
          name: "stack-ai-flow",
          version: "0.2.0",
        },
      });
    }
    case "ping":
      return rpcResult(id, {});
    case "tools/list":
      return rpcResult(id, { tools: TOOL_DEFINITIONS });
    case "tools/call": {
      const toolName = typeof msg.params?.name === "string" ? msg.params.name : "";
      if (!toolName) {
        return rpcError(id, -32602, "Missing tool name");
      }
      const result = await dispatchTool(db, toolName, msg.params?.arguments ?? {});
      return rpcResult(id, result);
    }
    default:
      return rpcError(id, -32601, `Method not found: ${msg.method}`);
  }
}
