export interface RemoteConfig {
  baseUrl: string;
  apiToken?: string;
}

export function getRemoteConfig(): RemoteConfig | null {
  const raw = process.env.STACK_AI_FLOW_REMOTE_URL?.trim();
  if (!raw) return null;
  return {
    baseUrl: raw.replace(/\/+$/, ""),
    apiToken: process.env.STACK_AI_FLOW_API_TOKEN?.trim() || undefined,
  };
}

async function remoteRequest<T>(config: RemoteConfig, path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(config.apiToken ? { Authorization: `Bearer ${config.apiToken}` } : {}),
  };

  const res = await fetch(`${config.baseUrl}${path}`, {
    ...init,
    headers: { ...headers, ...(init?.headers as Record<string, string> | undefined) },
  });

  const text = await res.text();
  let parsed: unknown;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }

  if (!res.ok) {
    const errMsg =
      typeof parsed === "object" && parsed !== null && "error" in parsed
        ? String((parsed as { error: unknown }).error)
        : `Remote request failed (${res.status}): ${text}`;
    throw new Error(errMsg);
  }

  return parsed as T;
}

export function remoteSearchSolutions(config: RemoteConfig, error_log: string, env?: string) {
  return remoteRequest<unknown[]>(config, "/api/search", {
    method: "POST",
    body: JSON.stringify({ error_log, env }),
  });
}

export function remoteGetSolutionById(config: RemoteConfig, id: string) {
  return remoteRequest<unknown>(config, `/api/fixes/${encodeURIComponent(id)}`, {
    method: "GET",
  });
}

export function remotePublishSolution(
  config: RemoteConfig,
  payload: {
    error_log: string;
    title: string;
    env: string;
    cause: string;
    patch: string;
    steps: string[];
    proof: string;
    client_id: string;
    project_id: string;
  }
) {
  return remoteRequest<unknown>(config, "/api/fixes", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function remoteRateSolution(
  config: RemoteConfig,
  payload: {
    id: string;
    outcome: "worked" | "failed";
    env: string;
    proof: string;
    client_id: string;
    project_id: string;
  }
) {
  return remoteRequest<unknown>(config, `/api/fixes/${encodeURIComponent(payload.id)}/rate`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function remoteExtendSolution(
  config: RemoteConfig,
  payload: {
    parent_id: string;
    rel: "A" | "E" | "L" | "W";
    error_log: string;
    title: string;
    env: string;
    cause: string;
    patch: string;
    steps: string[];
    proof: string;
    client_id: string;
    project_id: string;
  }
) {
  return remoteRequest<unknown>(config, `/api/fixes/${encodeURIComponent(payload.parent_id)}/extend`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
