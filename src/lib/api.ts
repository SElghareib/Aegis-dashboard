// Browser-only demo data adapter.
//
// The demo branch intentionally contains no live API calls. It simulates
// authentication, workspace data, document indexing, retrieval, approvals,
// audit events, and exports in localStorage so the complete interface can be
// explored without starting a backend or database.

import type { Approval, AuditEvent, DocumentItem, Run, Source, User, Workspace } from "./types";

export const DEMO_MODE = true;

const TOKEN_KEY = "aegis.demo.access_token";
const STORE_KEY = "aegis.frontend-demo.v1";

type DemoRole = "owner" | "admin" | "member" | "viewer";
type DemoAccount = User & { password: string };
type StoredDocument = DocumentItem & { content: string };
type StoredApproval = Approval & { requested_by: number };
type DemoStore = {
  users: DemoAccount[];
  workspaces: Workspace[];
  documents: StoredDocument[];
  runs: Run[];
  approvals: StoredApproval[];
  audit: AuditEvent[];
  nextUserId: number;
  nextWorkspaceId: number;
  nextDocumentId: number;
  nextRunId: number;
  nextApprovalId: number;
  nextAuditId: number;
};

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

function dateAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

const returnsText = "Customers may request a return for an unused item within 30 calendar days of confirmed delivery. The item must be in its original packaging and include the order reference. Final-sale items are not eligible for a standard return. After the returned item is received and inspection is approved, the refund is issued to the original payment method within five business days.";
const fulfilmentText = "A paid order with reserved inventory should enter picking promptly. The warehouse target is to complete picking and packing within one business day after payment confirmation and inventory reservation. Standard domestic delivery typically takes two to five business days from dispatch. A carrier tracking record with no new scan for 48 hours is a delayed-shipment exception. Verify the carrier reference, open a carrier trace, record the case, and notify the customer.";
const exceptionText = "When an order is held for address verification, keep the order in its current held state. Compare the submitted address with the customer's latest confirmed details, record the discrepancy, and request clarification. Do not edit the shipping destination or release the hold based on an unverified message. Every exception investigation should leave a factual note identifying what was checked and what remains unresolved.";
const accessText = "Owners manage the workspace and can review governed exports. Administrators can manage operational work and review requests, subject to the rule that an administrator cannot approve their own request. Members can read workspace material, ask questions, and request a governed export. Viewers can inspect documents and saved answers but cannot upload files or decide approvals.";

function source(documentId: number, documentName: string, excerpt: string, score: number): Source {
  return { document_id: documentId, document_name: documentName, chunk_index: 0, excerpt, score };
}

function seedStore(): DemoStore {
  const documents: StoredDocument[] = [
    { id: 1, workspace_id: 1, filename: "demo_returns_and_refunds.md", content_type: "text/markdown", size_bytes: returnsText.length, status: "indexed", created_at: dateAgo(180), content: returnsText },
    { id: 2, workspace_id: 1, filename: "demo_fulfilment_and_delivery.md", content_type: "text/markdown", size_bytes: fulfilmentText.length, status: "indexed", created_at: dateAgo(160), content: fulfilmentText },
    { id: 3, workspace_id: 1, filename: "demo_exception_playbook.md", content_type: "text/markdown", size_bytes: exceptionText.length, status: "indexed", created_at: dateAgo(140), content: exceptionText },
    { id: 4, workspace_id: 1, filename: "demo_roles_and_approvals.md", content_type: "text/markdown", size_bytes: accessText.length, status: "indexed", created_at: dateAgo(120), content: accessText },
  ];

  const runs: Run[] = [
    {
      id: 1, workspace_id: 1, query: "What is the return window for an unused item?",
      answer: "An unused item may be returned within 30 calendar days of confirmed delivery. It must be in its original packaging and include the order reference. Final-sale items are excluded from the standard return policy.",
      status: "completed", created_at: dateAgo(95),
      sources: [source(1, documents[0].filename, returnsText, 0.941)],
    },
    {
      id: 2, workspace_id: 1, query: "How soon should a standard order be dispatched after payment?",
      answer: "The warehouse target is to complete picking and packing within one business day after payment confirmation and inventory reservation. Standard domestic delivery typically takes two to five business days from dispatch.",
      status: "completed", created_at: dateAgo(82),
      sources: [source(2, documents[1].filename, fulfilmentText, 0.928)],
    },
    {
      id: 3, workspace_id: 1, query: "What should operations do when carrier tracking has no scan for 48 hours?",
      answer: "Treat this as a delayed-shipment exception. Verify the carrier reference, open a carrier trace, record the case in the order timeline, and notify the customer. Escalate if there is still no movement after 72 hours.",
      status: "completed", created_at: dateAgo(70),
      sources: [source(2, documents[1].filename, fulfilmentText, 0.916)],
    },
    {
      id: 4, workspace_id: 1, query: "Who can approve a grounded summary export?",
      answer: "An owner or an authorized administrator can review a governed export. An administrator cannot approve their own request. Members may request an export, while viewers can inspect documents and saved answers but cannot decide approvals.",
      status: "completed", created_at: dateAgo(56),
      sources: [source(4, documents[3].filename, accessText, 0.904)],
    },
    {
      id: 5, workspace_id: 1, query: "What evidence should be checked before cancelling an order because of an address mismatch?",
      answer: "Keep the address-verification hold in place. Compare the submitted address with the customer's latest confirmed details, record the discrepancy, and request clarification. Verify the current order state and relevant carrier or payment evidence before any protected action.",
      status: "waiting_approval", created_at: dateAgo(42),
      sources: [source(3, documents[2].filename, exceptionText, 0.932), source(4, documents[3].filename, accessText, 0.861)],
    },
  ];

  return {
    users: [
      { id: 1, email: "admin@nexus.dev", full_name: "Nexus Demo Owner", role: "owner", password: "NexusAdmin123!" },
      { id: 2, email: "operator@nexus.dev", full_name: "Nexus Demo Operator", role: "admin", password: "NexusOperator123!" },
      { id: 3, email: "viewer@nexus.dev", full_name: "Nexus Demo Viewer", role: "viewer", password: "NexusViewer123!" },
    ],
    workspaces: [{
      id: 1,
      name: "Platform Demo Workspace",
      description: "A shared sample workspace for returns, fulfilment, operational exceptions, and approval controls.",
    }],
    documents,
    runs,
    approvals: [{
      id: 1, run_id: 5, action: "Export grounded summary", status: "pending",
      comment: null, created_at: dateAgo(40), requested_by: 2,
    }],
    audit: [
      { id: 1, actor_id: 1, action: "workspace.created", resource_type: "workspace", resource_id: 1, created_at: dateAgo(200) },
      { id: 2, actor_id: 1, action: "document.indexed", resource_type: "document", resource_id: 1, created_at: dateAgo(180) },
      { id: 3, actor_id: 1, action: "document.indexed", resource_type: "document", resource_id: 2, created_at: dateAgo(160) },
      { id: 4, actor_id: 1, action: "document.indexed", resource_type: "document", resource_id: 3, created_at: dateAgo(140) },
      { id: 5, actor_id: 1, action: "document.indexed", resource_type: "document", resource_id: 4, created_at: dateAgo(120) },
      { id: 6, actor_id: 2, action: "approval.requested", resource_type: "approval", resource_id: 1, created_at: dateAgo(40) },
    ],
    nextUserId: 4,
    nextWorkspaceId: 2,
    nextDocumentId: 5,
    nextRunId: 6,
    nextApprovalId: 2,
    nextAuditId: 7,
  };
}

let volatileStore: DemoStore | null = null;

function readStore(): DemoStore {
  if (typeof window === "undefined") return seedStore();
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoStore;
      if (Array.isArray(parsed.users) && Array.isArray(parsed.documents) && Array.isArray(parsed.runs)) {
        volatileStore = parsed;
        return parsed;
      }
    }
  } catch {
    // Continue with an in-memory demo if browser storage is unavailable.
  }
  if (!volatileStore) volatileStore = seedStore();
  writeStore(volatileStore);
  return volatileStore;
}

function writeStore(store: DemoStore): void {
  volatileStore = store;
  try { window.localStorage.setItem(STORE_KEY, JSON.stringify(store)); }
  catch { /* The current tab remains usable without persistent browser storage. */ }
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  try { return window.localStorage.getItem(TOKEN_KEY); } catch { return null; }
}

export function setToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Authentication remains available for this page session via volatile state.
  }
}

function currentUser(): DemoAccount {
  const token = getToken();
  const email = token && token.startsWith("demo:") ? token.slice(5).toLowerCase() : "";
  const user = readStore().users.find((item) => item.email === email);
  if (!user) throw new ApiError("Your local demo session has expired. Sign in again.", 401);
  return user;
}

function requireRole(minimum: DemoRole): DemoAccount {
  const user = currentUser();
  const levels: Record<DemoRole, number> = { viewer: 1, member: 2, admin: 3, owner: 4 };
  if (levels[user.role] < levels[minimum]) throw new ApiError("This demo account does not have permission to perform that action.", 403);
  return user;
}

function addAudit(store: DemoStore, actorId: number, action: string, resourceType: string, resourceId: number): void {
  store.audit.unshift({
    id: store.nextAuditId++,
    actor_id: actorId,
    action,
    resource_type: resourceType,
    resource_id: resourceId,
    created_at: new Date().toISOString(),
  });
}

function evidenceFor(query: string, store: DemoStore): Source[] {
  const normalized = query.toLowerCase();
  const preferred = normalized.includes("return") || normalized.includes("refund") ? [1]
    : normalized.includes("delivery") || normalized.includes("carrier") || normalized.includes("dispatch") || normalized.includes("tracking") ? [2]
    : normalized.includes("address") || normalized.includes("cancel") || normalized.includes("exception") || normalized.includes("evidence") ? [3, 4]
    : normalized.includes("role") || normalized.includes("approval") || normalized.includes("export") || normalized.includes("permission") ? [4]
    : [1, 2, 3, 4];
  return preferred.map((id, index) => {
    const doc = store.documents.find((item) => item.id === id);
    if (!doc) return null;
    return source(doc.id, doc.filename, doc.content, Math.max(0.72, 0.94 - index * 0.07));
  }).filter((item): item is Source => item !== null);
}

export const api = {
  login: async (email: string, password: string): Promise<{ access_token: string }> => {
    const normalized = email.trim().toLowerCase();
    const user = readStore().users.find((item) => item.email === normalized && item.password === password);
    if (!user) throw new ApiError("Incorrect email or password.", 401);
    return { access_token: "demo:" + user.email };
  },

  register: async (email: string, password: string, full_name: string): Promise<unknown> => {
    const store = readStore();
    const normalized = email.trim().toLowerCase();
    if (store.users.some((item) => item.email === normalized)) throw new ApiError("Email already registered.", 409);
    if (password.length < 10) throw new ApiError("Password must contain at least 10 characters.", 422);
    const user: DemoAccount = {
      id: store.nextUserId++,
      email: normalized,
      full_name: full_name.trim() || normalized.split("@")[0],
      role: "member",
      password,
    };
    store.users.push(user);
    writeStore(store);
    return { id: user.id, email: user.email, full_name: user.full_name, role: user.role };
  },

  me: async (): Promise<User> => {
    const { password: _password, ...user } = currentUser();
    return user;
  },

  workspaces: async (): Promise<Workspace[]> => {
    currentUser();
    return readStore().workspaces;
  },

  createWorkspace: async (name: string, description: string | null = null): Promise<Workspace> => {
    const actor = requireRole("member");
    const store = readStore();
    const workspace: Workspace = { id: store.nextWorkspaceId++, name: name.trim(), description };
    store.workspaces.push(workspace);
    addAudit(store, actor.id, "workspace.created", "workspace", workspace.id);
    writeStore(store);
    return workspace;
  },

  health: async (): Promise<{ status: string }> => {
    currentUser();
    return { status: "mock" };
  },

  documents: async (id: number): Promise<DocumentItem[]> => {
    currentUser();
    return readStore().documents
      .filter((item) => item.workspace_id === id)
      .map(({ content: _content, ...document }) => document);
  },

  upload: async (id: number, file: File): Promise<DocumentItem> => {
    const actor = requireRole("member");
    if (!file.name.trim()) throw new ApiError("Choose a file with a name.", 422);
    if (file.size > 1_048_576) throw new ApiError("File exceeds the 1 MiB demo limit.", 413);
    const extension = file.name.split(".").pop()?.toLowerCase();
    if (!["txt", "md", "csv"].includes(extension || "")) throw new ApiError("Only TXT, Markdown, and CSV files are supported.", 415);
    const content = await file.text();
    if (!content.trim()) throw new ApiError("Document is empty.", 422);
    const store = readStore();
    const document: StoredDocument = {
      id: store.nextDocumentId++,
      workspace_id: id,
      filename: file.name,
      content_type: file.type || "text/plain",
      size_bytes: file.size,
      status: "indexed",
      created_at: new Date().toISOString(),
      content,
    };
    store.documents.unshift(document);
    addAudit(store, actor.id, "document.indexed", "document", document.id);
    writeStore(store);
    const { content: _content, ...response } = document;
    return response;
  },

  deleteDocument: async (id: number): Promise<void> => {
    const actor = requireRole("member");
    const store = readStore();
    const index = store.documents.findIndex((item) => item.id === id);
    if (index < 0) throw new ApiError("Document not found.", 404);
    const [document] = store.documents.splice(index, 1);
    addAudit(store, actor.id, "document.deleted", "document", document.id);
    writeStore(store);
  },

  ask: async (workspaceId: number, query: string, requestAction: boolean): Promise<Run> => {
    const actor = requireRole("member");
    const store = readStore();
    const sources = evidenceFor(query, store);
    const firstSource = sources[0];
    const answer = firstSource
      ? "Based on the indexed workspace documents: " + firstSource.excerpt.slice(0, 650)
      : "I could not find relevant evidence in the current demo workspace.";
    const run: Run = {
      id: store.nextRunId++,
      workspace_id: workspaceId,
      query,
      answer,
      status: requestAction ? "waiting_approval" : "completed",
      created_at: new Date().toISOString(),
      sources,
    };
    store.runs.unshift(run);
    addAudit(store, actor.id, "run.created", "run", run.id);
    if (requestAction) {
      const approval: StoredApproval = {
        id: store.nextApprovalId++,
        run_id: run.id,
        action: "Export grounded summary",
        status: "pending",
        comment: null,
        created_at: new Date().toISOString(),
        requested_by: actor.id,
      };
      store.approvals.unshift(approval);
      addAudit(store, actor.id, "approval.requested", "approval", approval.id);
    }
    writeStore(store);
    return run;
  },

  runs: async (id: number): Promise<Run[]> => {
    currentUser();
    return readStore().runs
      .filter((item) => item.workspace_id === id)
      .sort((left, right) => right.id - left.id);
  },

  approvals: async (id: number): Promise<Approval[]> => {
    requireRole("admin");
    return readStore().approvals
      .filter((item) => readStore().workspaces.some((space) => space.id === id))
      .map(({ requested_by: _requestedBy, ...approval }) => approval);
  },

  decide: async (id: number, approved: boolean): Promise<Approval> => {
    const actor = requireRole("admin");
    const store = readStore();
    const approval = store.approvals.find((item) => item.id === id);
    if (!approval) throw new ApiError("Approval not found.", 404);
    if (approval.status !== "pending") throw new ApiError("This approval has already been reviewed.", 409);
    if (actor.id === approval.requested_by && actor.role !== "owner") {
      throw new ApiError("Administrators cannot approve their own request; ask an owner.", 403);
    }
    approval.status = approved ? "approved" : "rejected";
    approval.comment = approved ? "Approved in the local demo." : "Rejected in the local demo.";
    const run = store.runs.find((item) => item.id === approval.run_id);
    if (run) run.status = approved ? "completed" : "rejected";
    addAudit(store, actor.id, "approval." + approval.status, "approval", approval.id);
    writeStore(store);
    const { requested_by: _requestedBy, ...response } = approval;
    return response;
  },

  audit: async (id: number): Promise<AuditEvent[]> => {
    requireRole("admin");
    const store = readStore();
    if (!store.workspaces.some((space) => space.id === id)) throw new ApiError("Workspace not found.", 404);
    return store.audit;
  },

  exportSummary: async (approvalId: number): Promise<Blob> => {
    requireRole("member");
    const store = readStore();
    const approval = store.approvals.find((item) => item.id === approvalId);
    if (!approval) throw new ApiError("Approval not found.", 404);
    if (approval.status !== "approved") throw new ApiError("The summary is not approved for export.", 409);
    const run = store.runs.find((item) => item.id === approval.run_id);
    if (!run) throw new ApiError("Source run not found.", 404);
    const lines = [
      "AEGIS — GROUNDED SUMMARY",
      "========================",
      "",
      "Question",
      run.query,
      "",
      "Answer",
      run.answer || "",
      "",
      "Evidence",
      ...run.sources.map((item) => "- " + item.document_name + " · chunk " + (item.chunk_index + 1) + "\n  " + item.excerpt),
      "",
      "Approval",
      "Status: approved",
      approval.comment || "",
    ];
    const actor = currentUser();
    addAudit(store, actor.id, "approval.exported", "approval", approval.id);
    writeStore(store);
    return new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
  },
};
