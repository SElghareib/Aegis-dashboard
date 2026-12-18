export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const TOKEN_KEY = "aegis.access_token";

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export function getToken() { return typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY); }
export function setToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) localStorage.setItem(TOKEN_KEY, token); else localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(options.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (options.body && !(options.body instanceof FormData) && !(options.body instanceof URLSearchParams)) {
    headers.set("Content-Type", "application/json");
  }
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api/v1${path}`, { ...options, headers });
  } catch {
    throw new ApiError("Cannot reach the Aegis API. Check that the backend is running.", 0);
  }
  if (response.status === 204) return undefined as T;
  const data: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    let detail = "Request failed";
    if (typeof data === "object" && data && "detail" in data) {
      const value = data.detail;
      if (typeof value === "string") detail = value;
      else if (Array.isArray(value)) detail = value.map(item => typeof item === "object" && item && "msg" in item ? String(item.msg) : "Invalid input").join("; ");
    }
    throw new ApiError(detail, response.status);
  }
  return data as T;
}

async function download(path: string): Promise<Blob> {
  const headers = new Headers();
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_URL}/api/v1${path}`, { headers });
  } catch {
    throw new ApiError("Cannot reach the Aegis API. Check that the backend is running.", 0);
  }

  if (!response.ok) {
    const data: unknown = await response.json().catch(() => ({}));
    const detail =
      typeof data === "object" && data !== null && "detail" in data && typeof data.detail === "string"
        ? data.detail
        : "Download failed";
    throw new ApiError(detail, response.status);
  }

  return response.blob();
}

export const api = {
  login: (email: string, password: string) => {
    const body = new URLSearchParams({ username: email, password });
    return request<{ access_token: string }>("/auth/login", { method: "POST", body, headers: { "Content-Type": "application/x-www-form-urlencoded" } });
  },
  register: (email: string, password: string, full_name: string) =>
    request<unknown>("/auth/register", { method: "POST", body: JSON.stringify({ email, password, full_name }) }),
  me: () => request<import("./types").User>("/auth/me"),
  workspaces: () => request<import("./types").Workspace[]>("/workspaces"),
  createWorkspace: (name: string, description: string | null = null) => request<import("./types").Workspace>("/workspaces", { method: "POST", body: JSON.stringify({ name, description }) }),
  health: async () => {
    let response: Response;
    try { response = await fetch(`${API_URL}/health/ready`, { cache: "no-store" }); }
    catch { throw new ApiError("Cannot reach the Aegis API.", 0); }
    if (!response.ok) throw new ApiError("Aegis API is not ready.", response.status);
    return response.json() as Promise<{ status: string }>;
  },
  documents: (id: number) => request<import("./types").DocumentItem[]>(`/knowledge/${id}/documents`),
  upload: (id: number, file: File) => { const body = new FormData(); body.append("file", file); return request<import("./types").DocumentItem>(`/knowledge/${id}/documents`, { method: "POST", body }); },
  deleteDocument: (id: number) => request<void>(`/knowledge/documents/${id}`, { method: "DELETE" }),
  ask: (workspaceId: number, query: string, requestAction: boolean) => request<import("./types").Run>("/runs", { method: "POST", body: JSON.stringify({ workspace_id: workspaceId, query, request_action: requestAction }) }),
  runs: (id: number) => request<import("./types").Run[]>(`/workspaces/${id}/runs`),
  approvals: (id: number) => request<import("./types").Approval[]>(`/workspaces/${id}/approvals`),
  decide: (id: number, approved: boolean) => request<import("./types").Approval>(`/approvals/${id}/decision`, { method: "POST", body: JSON.stringify({ approved }) }),
  audit: (id: number) => request<import("./types").AuditEvent[]>(`/workspaces/${id}/audit`),
  exportSummary: (approvalId: number) => download(`/approvals/${approvalId}/export`),
};
