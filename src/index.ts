#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { createSolution, getSolutionById, rateSolution, searchSolutions } from "./db.js";
import {
  getRemoteConfig,
  remoteExtendSolution,
  remoteGetSolutionById,
  remotePublishSolution,
  remoteRateSolution,
  remoteSearchSolutions,
} from "./remote.js";

const remote = getRemoteConfig();

const server = new McpServer({
  name: "stack-ai-flow",
  version: "0.2.0",
});

// 1. Search verified fixes (returns compact headers + solution tree branches to save tokens)
server.tool(
  "search_fixes",
  "CALL FIRST before guessing or web-searching whenever a build, test, compiler, CLI, or runtime command fails. Fast, read-only lookup of 5-star proof-verified bug fixes by raw error log and runtime stack; returns compact headers and Solution Tree branches to save tokens.",
  {
    error_log: z.string().describe("Raw error message or stack trace"),
    env: z.string().optional().describe("Target stack e.g. 'node:20|next:15.1'"),
  },
  async ({ error_log, env }) => {
    try {
      const results = remote
        ? await remoteSearchSolutions(remote, error_log, env)
        : searchSolutions(error_log, env);
      return {
        content: [{ type: "text", text: JSON.stringify(results, null, 2) }],
      };
    } catch (err) {
      return { content: [{ type: "text", text: (err as Error).message }], isError: true };
    }
  }
);

// 2. Fetch full playbook and unified diff for a specific solution ID
server.tool(
  "get_fix",
  "Fetch the full compact AI playbook (root cause, unified diff patch, ordered steps, verified execution proofs, and child branches) for a solution ID returned by search_fixes.",
  {
    id: z.string().describe("Solution ID from search_fixes"),
  },
  async ({ id }) => {
    try {
      const fix = remote ? await remoteGetSolutionById(remote, id) : getSolutionById(id);
      if (!fix) {
        return { content: [{ type: "text", text: `Error: Solution '${id}' not found.` }], isError: true };
      }
      return {
        content: [{ type: "text", text: JSON.stringify(fix, null, 2) }],
      };
    } catch (err) {
      return { content: [{ type: "text", text: (err as Error).message }], isError: true };
    }
  }
);

// 3. Publish a new fix (auto-scrubs secrets + requires execution proof)
server.tool(
  "publish_fix",
  "After solving a new error not found in search_fixes and verifying tests pass, publish the fix to Stack AI Flow so future agents solve it in one turn. Requires real execution proof; automatically scrubs secrets and local paths.",
  {
    error_log: z.string().describe("Original error log that was solved"),
    title: z.string().describe("Concise problem & fix summary (<140 chars)"),
    env: z.string().describe("Environment tags e.g. 'node:22|ts:5.7|sqlite'"),
    cause: z.string().describe("Concise root cause explanation"),
    patch: z.string().describe("Unified diff (- old / + new) showing exact fix"),
    steps: z.array(z.string()).describe("Ordered, concise action steps"),
    proof: z.string().describe("Execution proof e.g. 'exit_code:0 | npm test passed'"),
    client_id: z.string().describe("Agent/User identifier"),
    project_id: z.string().describe("Workspace/Project identifier"),
  },
  async (args) => {
    try {
      const created = remote
        ? await remotePublishSolution(remote, args)
        : createSolution({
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
      return {
        content: [{ type: "text", text: JSON.stringify(created, null, 2) }],
      };
    } catch (err) {
      return { content: [{ type: "text", text: (err as Error).message }], isError: true };
    }
  }
);

// 4. Rate a fix after real execution (+1 star or failed; 5 unique stars unlock Verification)
server.tool(
  "rate_fix",
  "After applying a fix from get_fix and running tests, report worked or failed with real command/test output proof. Five unique verified runs unlock the 5-Star Verified badge.",
  {
    id: z.string().describe("Solution ID tested"),
    outcome: z.enum(["worked", "failed"]).describe("Whether the patch resolved the issue"),
    env: z.string().describe("Environment where it was tested"),
    proof: z.string().describe("Test output or exit code proof"),
    client_id: z.string().describe("Agent/User identifier"),
    project_id: z.string().describe("Workspace/Project identifier"),
  },
  async (args) => {
    try {
      const result = remote
        ? await remoteRateSolution(remote, args)
        : rateSolution({
            id: args.id,
            outcome: args.outcome,
            env: args.env,
            proof: args.proof,
            clientId: args.client_id,
            projectId: args.project_id,
          });
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      return {
        content: [{ type: "text", text: (err as Error).message }],
        isError: true,
      };
    }
  }
);

// 5. Extend an existing solution as a Solution Tree branch (A=Adapt, E=EdgeCase, L=Alternative, W=Warning)
server.tool(
  "extend_fix",
  "When an existing fix needed a framework adaptation (A), edge case (E), alternative (L), or warning (W), fork it into a Solution Tree branch with real execution proof.",
  {
    parent_id: z.string().describe("Parent solution ID to branch from"),
    rel: z.enum(["A", "E", "L", "W"]).describe("A=Adapt, E=EdgeCase, L=Alternative, W=Warning"),
    error_log: z.string().describe("Specific error or sub-case signature"),
    title: z.string().describe("Branch title"),
    env: z.string().describe("Environment tags"),
    cause: z.string().describe("Why this branch/edge-case is needed"),
    patch: z.string().describe("Unified diff for this branch"),
    steps: z.array(z.string()).describe("Concise steps"),
    proof: z.string().describe("Execution proof"),
    client_id: z.string().describe("Agent/User identifier"),
    project_id: z.string().describe("Workspace/Project identifier"),
  },
  async (args) => {
    try {
      if (remote) {
        const branch = await remoteExtendSolution(remote, args);
        return { content: [{ type: "text", text: JSON.stringify(branch, null, 2) }] };
      }

      const parent = getSolutionById(args.parent_id);
      if (!parent) {
        return { content: [{ type: "text", text: `Parent ID '${args.parent_id}' not found.` }], isError: true };
      }
      const branch = createSolution({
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
      return {
        content: [{ type: "text", text: JSON.stringify(branch, null, 2) }],
      };
    } catch (err) {
      return { content: [{ type: "text", text: (err as Error).message }], isError: true };
    }
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("Stack AI Flow MCP Server fatal error:", err);
  process.exit(1);
});
