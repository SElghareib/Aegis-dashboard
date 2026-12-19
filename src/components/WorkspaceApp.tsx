"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, AlertCircle, ArrowUpRight, BookOpen, Check, CheckCircle2, ChevronDown,
  Database, Download, FileText, History, LayoutDashboard, Loader2, LogOut,
  Plus, Search, ShieldCheck, Trash2, Upload, X, XCircle, Code2,
} from "lucide-react";
import { api, ApiError, DEMO_MODE, getToken, setToken } from "@/lib/api";
import type { Approval, AuditEvent, DocumentItem, Run, User, Workspace } from "@/lib/types";
import ApiReference from "@/components/ApiReference";

type View = "overview" | "knowledge" | "runs" | "governance" | "api";
const viewItems: { id: View; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", shortLabel: "Home", icon: LayoutDashboard },
  { id: "knowledge", label: "Knowledge", shortLabel: "Files", icon: BookOpen },
  { id: "runs", label: "Answer history", shortLabel: "History", icon: History },
  { id: "governance", label: "Governance", shortLabel: "Review", icon: ShieldCheck },
  { id: "api", label: "API reference", shortLabel: "API", icon: Code2 },
];

function preferredWorkspace(spaces: Workspace[]) {
  // The shared demo workspace should open first for the seeded portfolio accounts.
  return spaces.find(space => space.name === "Platform Demo Workspace") || spaces[0] || null;
}

function formatDate(value: string, compact = false) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown date";
  return compact ? date.toLocaleDateString() : date.toLocaleString();
}

function Brand() {
  return (
    <div className="brand">
      <div className="brand-mark"><ShieldCheck size={19} strokeWidth={2.2} /></div>
      <div><strong>AEGIS</strong><span>PRIVATE KNOWLEDGE</span></div>
    </div>
  );
}

function Status({ value }: { value: string }) {
  const normalized = value.toLowerCase();
  const tone = ["indexed", "completed", "approved", "active", "ready"].includes(normalized)
    ? "good"
    : ["pending", "waiting_approval", "processing"].includes(normalized)
      ? "warn"
      : ["failed", "rejected", "error"].includes(normalized) ? "bad" : "neutral";
  return <span className={`status-pill ${tone}`}><i />{value.replaceAll("_", " ")}</span>;
}

function Notice({ kind, children, onClose }: { kind: "success" | "error" | "info"; children: React.ReactNode; onClose?: () => void }) {
  const Icon = kind === "success" ? CheckCircle2 : kind === "error" ? AlertCircle : Activity;
  return (
    <div className={`notice ${kind}`} role={kind === "error" ? "alert" : "status"}>
      <Icon size={17} />
      <div>{children}</div>
      {onClose && <button className="icon-button notice-close" onClick={onClose} aria-label="Dismiss notification"><X size={15} /></button>}
    </div>
  );
}

function AuthScreen({ onAuthenticated }: { onAuthenticated: (user: User) => Promise<void> | void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "register") await api.register(email, password, name.trim());
      const result = await api.login(email, password);
      setToken(result.access_token);
      await onAuthenticated(await api.me());
    } catch (cause) {
      setToken(null);
      setError(cause instanceof ApiError ? cause.message : "Authentication failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-screen">
      <div className="auth-backdrop" />
      <section className="auth-card">
        <Brand />
        <div className="auth-intro">
          <span className="eyebrow">Evidence-backed answers, with access you control</span>
          <h1>Knowledge you can<br /><em>verify.</em></h1>
          <p>Search private documents, inspect the evidence behind every answer, and keep sensitive actions behind human review.</p>
        </div>
        <div className="auth-tabs" role="tablist" aria-label="Authentication">
          <button role="tab" aria-selected={mode === "login"} className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setError(""); }}>Sign in</button>
          <button role="tab" aria-selected={mode === "register"} className={mode === "register" ? "active" : ""} onClick={() => { setMode("register"); setError(""); }}>Create account</button>
        </div>
        {mode === "login" && <div className="demo-account-picker">
          <span>EXPLORE WITH A DEMO ROLE</span>
          <div>
            <button type="button" onClick={() => { setEmail("admin@nexus.dev"); setPassword("NexusAdmin123!"); }}>Owner</button>
            <button type="button" onClick={() => { setEmail("operator@nexus.dev"); setPassword("NexusOperator123!"); }}>Administrator</button>
            <button type="button" onClick={() => { setEmail("viewer@nexus.dev"); setPassword("NexusViewer123!"); }}>Viewer</button>
          </div>
          <small>Click a role to fill its sample credentials. No backend required.</small>
        </div>}
        <form onSubmit={submit} className="auth-form">
          {mode === "register" && <label className="field"><span>Full name</span><input value={name} onChange={event => setName(event.target.value)} autoComplete="name" maxLength={120} required /></label>}
          <label className="field"><span>Work email</span><input type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" required /></label>
          <label className="field"><span>Password</span><input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={10} maxLength={128} required /></label>
          {error && <Notice kind="error">{error}</Notice>}
          <button className="button primary full-width" disabled={busy}>{busy ? <><Loader2 className="spin" size={16} /> Please wait</> : mode === "login" ? "Sign in to Aegis" : "Create secure workspace"}<ArrowUpRight size={16} /></button>
        </form>
        <div className="auth-foot"><ShieldCheck size={14} /> Frontend-only demo · Mock data saved in this browser.</div>
      </section>
    </main>
  );
}

function Metric({ label, value, note, icon: Icon, tone = "mint" }: { label: string; value: string | number; note: string; icon: typeof Database; tone?: string }) {
  return (
    <article className="metric-card">
      <div className={`metric-icon ${tone}`}><Icon size={18} /></div>
      <span className="metric-label">{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </article>
  );
}

function EmptyState({ icon: Icon, title, detail, action }: { icon: typeof FileText; title: string; detail: string; action?: React.ReactNode }) {
  return <div className="empty-state"><div className="empty-icon"><Icon size={22} /></div><strong>{title}</strong><p>{detail}</p>{action}</div>;
}

function WorkspaceModal({ initialName, onClose, onCreate, busy }: { initialName: string; onClose: () => void; onCreate: (name: string, description: string) => void; busy: boolean }) {
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState("");
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="workspace-dialog-title">
        <div className="section-heading"><div><span className="eyebrow">Organize your knowledge</span><h2 id="workspace-dialog-title">New workspace</h2></div><button className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <form onSubmit={event => { event.preventDefault(); onCreate(name.trim(), description.trim()); }} className="modal-form">
          <label className="field"><span>Workspace name</span><input autoFocus value={name} onChange={event => setName(event.target.value)} maxLength={120} required /></label>
          <label className="field"><span>Description <small>Optional</small></span><textarea rows={3} value={description} onChange={event => setDescription(event.target.value)} maxLength={1000} placeholder="What knowledge belongs here?" /></label>
          <div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>Cancel</button><button className="button primary" disabled={busy || !name.trim()}>{busy ? <Loader2 className="spin" size={15} /> : <Plus size={15} />}Create workspace</button></div>
        </form>
      </section>
    </div>
  );
}

export default function WorkspaceApp() {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [view, setView] = useState<View>("overview");
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [governanceNotice, setGovernanceNotice] = useState("");
  const [query, setQuery] = useState("");
  const [requestAction, setRequestAction] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [workspaceBusy, setWorkspaceBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [documentSearch, setDocumentSearch] = useState("");
  const [runSearch, setRunSearch] = useState("");
  const [workspaceDialog, setWorkspaceDialog] = useState(false);
  const [apiConnected, setApiConnected] = useState<boolean | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async (id: number) => {
    const [docs, history] = await Promise.all([api.documents(id), api.runs(id)]);
    setDocuments(docs);
    setRuns(history);
    const [pending, events] = await Promise.allSettled([api.approvals(id), api.audit(id)]);
    const denied = [pending, events].some(result => result.status === "rejected" && result.reason instanceof ApiError && result.reason.status === 403);
    setGovernanceNotice(denied ? "Governance details require an administrator or owner role." : "");
    setApprovals(pending.status === "fulfilled" ? pending.value : []);
    setAudit(events.status === "fulfilled" ? events.value : []);
  }, []);

  const checkHealth = useCallback(async () => {
    try { await api.health(); setApiConnected(true); }
    catch { setApiConnected(false); }
  }, []);

  useEffect(() => {
    let active = true;
    async function boot() {
      if (!getToken()) { setBooting(false); return; }
      try {
        const me = await api.me();
        const spaces = await api.workspaces();
        if (!active) return;
        setUser(me);
        setWorkspaces(spaces);
        const firstWorkspace = preferredWorkspace(spaces);
        setWorkspace(firstWorkspace);
        if (firstWorkspace) await refresh(firstWorkspace.id);
        await checkHealth();
      } catch {
        setToken(null);
      } finally {
        if (active) setBooting(false);
      }
    }
    void boot();
    return () => { active = false; };
  }, [refresh, checkHealth]);

  async function acceptAuthentication(me: User) {
    const spaces = await api.workspaces();
    setWorkspaces(spaces);
    const firstWorkspace = preferredWorkspace(spaces);
    setWorkspace(firstWorkspace);
    if (firstWorkspace) await refresh(firstWorkspace.id);
    await checkHealth();
    setUser(me);
  }

  async function createWorkspace(name: string, description: string) {
    setWorkspaceBusy(true);
    setError("");
    try {
      const created = await api.createWorkspace(name, description || null);
      const spaces = await api.workspaces();
      setWorkspaces(spaces);
      setWorkspace(created);
      await refresh(created.id);
      setView("overview");
      setWorkspaceDialog(false);
      setSuccess("Workspace created.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create workspace");
    } finally {
      setWorkspaceBusy(false);
    }
  }

  async function selectWorkspace(id: number) {
    const selected = workspaces.find(item => item.id === id);
    if (!selected) return;
    setWorkspace(selected);
    setError("");
    setSuccess("");
    setDocumentSearch("");
    setRunSearch("");
    setWorkspaceBusy(true);
    try {
      await refresh(id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load workspace");
    } finally {
      setWorkspaceBusy(false);
    }
  }

  async function upload(file: File | undefined) {
    if (!file || !workspace) return;
    const extension = file.name.split(".").pop()?.toLowerCase();
    if (!["txt", "md", "csv"].includes(extension || "")) {
      setError("Choose a UTF-8 TXT, Markdown, or CSV file.");
      return;
    }
    if (file.size > 1_048_576) {
      setError("The file is larger than the 1 MiB upload limit.");
      return;
    }
    setUploading(true);
    setError("");
    setSuccess("");
    try {
      await api.upload(workspace.id, file);
      await refresh(workspace.id);
      setSuccess(`${file.name} was indexed successfully.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function removeDocument(document: DocumentItem) {
    if (!workspace || !window.confirm(`Delete “${document.filename}” and its indexed chunks?`)) return;
    setError("");
    try {
      await api.deleteDocument(document.id);
      await refresh(workspace.id);
      setSuccess(`${document.filename} was removed.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Delete failed");
    }
  }

  async function ask(event: FormEvent) {
    event.preventDefault();
    if (!workspace || !query.trim() || busy) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api.ask(workspace.id, query.trim(), requestAction);
      setQuery("");
      await refresh(workspace.id);
      setSuccess(requestAction ? "Answer saved. An authorized reviewer must approve the export." : "Grounded answer added to history.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  async function decide(approval: Approval, approved: boolean) {
    setError("");
    try {
      await api.decide(approval.id, approved);
      if (workspace) await refresh(workspace.id);
      setSuccess(approved ? "Approval recorded. The summary is now available to workspace members." : "Request rejected. No export was created.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Decision failed");
    }
  }

  async function exportSummary(approval: Approval) {
    setError("");
    try {
      const blob = await api.exportSummary(approval.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `aegis-run-${approval.run_id}-grounded-summary.txt`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setSuccess("Approved summary downloaded.");
      if (workspace) await refresh(workspace.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Export failed");
    }
  }

  function logout() {
    setToken(null);
    setUser(null);
    setWorkspace(null);
    setWorkspaces([]);
    setDocuments([]);
    setRuns([]);
    setApprovals([]);
    setAudit([]);
    setView("overview");
  }

  const pending = approvals.filter(item => item.status === "pending").length;
  const latest = runs[0];
  const filteredDocuments = useMemo(() => {
    const term = documentSearch.trim().toLowerCase();
    return documents.filter(item => !term || item.filename.toLowerCase().includes(term));
  }, [documents, documentSearch]);
  const filteredRuns = useMemo(() => {
    const term = runSearch.trim().toLowerCase();
    return runs.filter(item => !term || item.query.toLowerCase().includes(term) || (item.answer || "").toLowerCase().includes(term));
  }, [runs, runSearch]);

  if (booting) {
    return <main className="boot-screen"><div className="boot-mark"><ShieldCheck size={22} /></div><span className="eyebrow">Aegis workspace</span><strong>Opening your private workspace…</strong><div className="boot-bar"><i /></div></main>;
  }
  if (!user) return <AuthScreen onAuthenticated={acceptAuthentication} />;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <div className="workspace-label">WORKSPACE</div>
        <div className="workspace-select-wrap">
          <select aria-label="Active workspace" value={workspace?.id || ""} onChange={event => void selectWorkspace(Number(event.target.value))}>
            {workspaces.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <ChevronDown className="select-chevron" size={14} />
        </div>
        <nav className="primary-nav" aria-label="Main navigation">
          {viewItems.map(item => <button key={item.id} aria-label={item.id === "governance" ? "Governance" : item.label} className={view === item.id ? "active" : ""} onClick={() => setView(item.id)} aria-current={view === item.id ? "page" : undefined}><item.icon size={17} /><span>{item.label}</span>{item.id === "governance" && pending > 0 && <b>{pending}</b>}</button>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="privacy-card"><div><ShieldCheck size={16} /><span>Local demo workspace</span></div><p>Sample content and changes are stored in this browser. No backend or database is required.</p></div>
          <div className="account-card"><div className="avatar">{(user.full_name || user.email).slice(0, 1).toUpperCase()}</div><div className="account-copy"><strong>{user.full_name || "Workspace user"}</strong><span>{user.email}</span></div><button className="icon-button" onClick={logout} aria-label="Sign out" title="Sign out"><LogOut size={16} /></button></div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="mobile-brand"><Brand /></div>
          <div className="mobile-workspace-select"><select aria-label="Active workspace" value={workspace?.id || ""} onChange={event => void selectWorkspace(Number(event.target.value))}>{workspaces.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
          <div className="topbar-context"><span className="eyebrow">Workspace</span><strong>{workspace?.name || "No workspace selected"}</strong></div>
          <div className="topbar-actions">
            <span className="connection-pill online"><i />{DEMO_MODE ? "Mock data · local" : apiConnected === true ? "API connected" : apiConnected === false ? "API unavailable" : "Checking API"}</span>
            {user.role !== "viewer" && <button className="button secondary small hide-mobile" onClick={() => setWorkspaceDialog(true)}><Plus size={15} />New workspace</button>}
            <button className="icon-button mobile-signout" onClick={logout} aria-label="Sign out"><LogOut size={17} /></button>
          </div>
        </header>

        <div className="page-content">
          <div className="page-heading">
            <div><span className="eyebrow">Evidence workspace</span><h1>{view === "overview" ? "Knowledge you can verify." : viewItems.find(item => item.id === view)?.label}</h1><p>{view === "overview" ? (workspace?.description || "A clear view of your documents, answers, and controlled actions.") : view === "knowledge" ? "Manage the source material behind every answer." : view === "runs" ? "Inspect previous questions, answers, and supporting evidence." : view === "api" ? "Explore the versioned service contract, permissions, and copy-ready requests." : "Review sensitive actions and inspect the workspace audit trail."}</p></div>
            {view !== "api" && user.role !== "viewer" && <button className="button secondary page-new-workspace" onClick={() => setWorkspaceDialog(true)}><Plus size={16} />New workspace</button>}
          </div>

          {error && <Notice kind="error" onClose={() => setError("")}>{error}</Notice>}
          {success && <Notice kind="success" onClose={() => setSuccess("")}>{success}</Notice>}
          {workspaceBusy && <div className="inline-loading"><Loader2 size={15} className="spin" />Updating workspace…</div>}

          {!workspace && view !== "api" && (
            <section className="panel onboarding-card">
              <div className="empty-icon"><Database size={22} /></div><h2>Create your first workspace</h2><p>Keep documents, questions, and approval history organized in one private knowledge space.</p><button className="button primary" onClick={() => setWorkspaceDialog(true)}><Plus size={16} />Create workspace</button>
            </section>
          )}

          {workspace && <>
            {view !== "api" && <section className="metric-grid" aria-label="Workspace metrics">
              <Metric label="Indexed documents" value={documents.length} note="Private source material" icon={FileText} />
              <Metric label="Questions" value={runs.length} note="Saved answer history" icon={Activity} tone="blue" />
              <Metric label="Pending review" value={pending} note="Awaiting a decision" icon={ShieldCheck} tone="amber" />
              <Metric label="Data source" value="Mock mode" note="No backend requests" icon={Database} tone="violet" />
            </section>}

            {view === "overview" && (
              <div className="overview-grid">
                <section className="panel ask-panel">
                  <div className="section-heading"><div><span className="eyebrow">Ask your knowledge base</span><h2>Find an answer with evidence.</h2></div><div className="heading-icon"><BookOpen size={18} /></div></div>
                  {user.role === "viewer" ? <Notice kind="info">Read-only viewer access. You can inspect the saved answers and their citations, but cannot submit new questions or request exports.</Notice> : <form onSubmit={ask}>
                    <label className="field"><span>Your question</span><textarea rows={4} value={query} onChange={event => setQuery(event.target.value)} placeholder="What does our refund policy say about…" minLength={3} maxLength={2000} required /></label>
                    <div className="prompt-chips"><span>Try:</span>{["What is the refund window?", "How is access controlled?", "What evidence is required?"].map(prompt => <button type="button" key={prompt} onClick={() => setQuery(prompt)}>{prompt}</button>)}</div>
                    <div className="ask-footer"><label className="approval-toggle"><input aria-label="Require approval before exporting this summary" type="checkbox" checked={requestAction} onChange={event => setRequestAction(event.target.checked)} /><span><strong>Require approval to export</strong><small>A reviewer must approve before a download is available.</small></span></label><button className="button primary ask-button" disabled={busy || !query.trim() || documents.length === 0}>{busy ? <><Loader2 size={16} className="spin" />Searching…</> : <>Get grounded answer <ArrowUpRight size={16} /></>}</button></div>
                  </form>}
                  {latest ? <div className="latest-answer">
                    <div className="answer-topline"><span className="eyebrow">Latest answer · Run #{latest.id}</span><Status value={latest.status} /></div>
                    <p className="answer-question">{latest.query}</p>
                    <p className="answer-text">{latest.answer || "No answer was returned for this question."}</p>
                    <div className="citation-heading"><span>Supporting evidence</span><small>{latest.sources.length} source{latest.sources.length === 1 ? "" : "s"}</small></div>
                    {latest.sources.length ? latest.sources.map(source => <article className="citation-card" key={`${source.document_id}-${source.chunk_index}`}><div className="citation-meta"><strong><FileText size={14} />{source.document_name}</strong><span>Chunk {source.chunk_index + 1} · {(source.score * 100).toFixed(0)}% match</span></div><p>{source.excerpt}</p></article>) : <p className="muted-copy">No relevant source passages were found.</p>}
                  </div> : <EmptyState icon={BookOpen} title="Your first answer starts here" detail={documents.length ? "Ask a question above. Aegis will retrieve the most relevant passages and show where the answer came from." : "Add a TXT, Markdown, or CSV source first. Then ask a question and inspect the supporting passages."} action={documents.length === 0 ? <button className="button secondary" onClick={() => { setView("knowledge"); fileRef.current?.click(); }}><Upload size={15} />Add a document</button> : undefined} />}
                </section>

                <section className="panel source-panel">
                  <div className="section-heading"><div><span className="eyebrow">Knowledge base</span><h2>Source documents</h2></div><button className="icon-button" onClick={() => setView("knowledge")} aria-label="Open knowledge library"><ArrowUpRight size={17} /></button></div>
                  <div className="source-summary"><strong>{documents.length}</strong><span>indexed source{documents.length === 1 ? "" : "s"}</span>{user.role !== "viewer" && <button className="button secondary small" onClick={() => { setView("knowledge"); fileRef.current?.click(); }}><Upload size={14} />Upload</button>}</div>
                  {documents.length ? <div className="source-list">{documents.slice(0, 5).map(document => <div className="source-row" key={document.id}><div className="file-icon"><FileText size={16} /></div><div className="source-info"><strong>{document.filename}</strong><span>{(document.size_bytes / 1024).toFixed(1)} KB · {formatDate(document.created_at, true)}</span></div><Status value={document.status} /></div>)}</div> : <EmptyState icon={FileText} title="No sources added" detail="Upload a policy, support guide, or product document to begin." />}
                  {documents.length > 5 && <button className="text-link" onClick={() => setView("knowledge")}>View all {documents.length} documents <ArrowUpRight size={14} /></button>}
                  <div className="panel-note"><ShieldCheck size={16} /><span>Answers are extractive and deterministic in local mode. No external model calls are made.</span></div>
                </section>
              </div>
            )}

            {view === "knowledge" && (
              <section className="panel page-panel">
                <div className="section-heading library-heading"><div><span className="eyebrow">Source library</span><h2>Documents</h2><p>UTF-8 TXT, Markdown, and CSV · Maximum 1 MiB per file</p></div>{user.role !== "viewer" && <button className="button primary" onClick={() => fileRef.current?.click()} disabled={uploading}>{uploading ? <><Loader2 size={15} className="spin" />Indexing…</> : <><Upload size={15} />Upload document</>}</button>}</div>
                <div className="toolbar"><div className="search-field"><Search size={16} /><input aria-label="Search documents" placeholder="Search by filename…" value={documentSearch} onChange={event => setDocumentSearch(event.target.value)} /><kbd>/</kbd></div><span>{filteredDocuments.length} of {documents.length} documents</span></div>
                {filteredDocuments.length ? <div className="document-table"><div className="table-head"><span>Document</span><span>Size</span><span>Added</span><span>Status</span><span /></div>{filteredDocuments.map(document => <div className="document-row" key={document.id}><div className="document-name"><div className="file-icon"><FileText size={17} /></div><div><strong>{document.filename}</strong><small>{document.content_type}</small></div></div><span>{(document.size_bytes / 1024).toFixed(1)} KB</span><span>{formatDate(document.created_at, true)}</span><Status value={document.status} />{user.role !== "viewer" && <button className="icon-button danger-icon" aria-label={`Delete ${document.filename}`} title="Delete document" onClick={() => void removeDocument(document)}><Trash2 size={16} /></button>}</div>)}</div> : <EmptyState icon={Search} title={documentSearch ? "No matching documents" : "Your library is empty"} detail={documentSearch ? "Try a shorter filename or clear the search." : "Upload your first source. Aegis will validate it, split it into chunks, and index it for retrieval."} action={!documentSearch ? <button className="button primary" onClick={() => fileRef.current?.click()}><Upload size={15} />Choose a document</button> : <button className="button secondary" onClick={() => setDocumentSearch("")}>Clear search</button>} />}
              </section>
            )}

            {view === "runs" && (
              <section className="panel page-panel">
                <div className="section-heading"><div><span className="eyebrow">Saved work</span><h2>Answer history</h2><p>Questions and cited answers saved in this workspace.</p></div><span className="count-chip">{runs.length} runs</span></div>
                <div className="toolbar"><div className="search-field"><Search size={16} /><input aria-label="Search answer history" placeholder="Search questions or answers…" value={runSearch} onChange={event => setRunSearch(event.target.value)} /></div><span>{filteredRuns.length} results</span></div>
                {filteredRuns.length ? <div className="history-list">{filteredRuns.map(run => <article className="history-card" key={run.id}><div className="history-header"><div><span className="eyebrow">Run #{run.id} · {formatDate(run.created_at)}</span><h3>{run.query}</h3></div><Status value={run.status} /></div><p className="answer-text">{run.answer}</p><details className="history-sources"><summary><BookOpen size={15} />{run.sources.length} supporting source{run.sources.length === 1 ? "" : "s"}</summary>{run.sources.length ? run.sources.map(source => <div className="citation-card" key={`${run.id}-${source.document_id}-${source.chunk_index}`}><div className="citation-meta"><strong><FileText size={14} />{source.document_name}</strong><span>Chunk {source.chunk_index + 1} · {(source.score * 100).toFixed(0)}% match</span></div><p>{source.excerpt}</p></div>) : <p className="muted-copy">No supporting passages were recorded.</p>}</details></article>)}</div> : <EmptyState icon={History} title={runSearch ? "No matching answers" : "No questions yet"} detail={runSearch ? "Try different search terms." : "Ask your knowledge base to build a traceable answer history."} action={runSearch ? <button className="button secondary" onClick={() => setRunSearch("")}>Clear search</button> : <button className="button primary" onClick={() => setView("overview")}>Ask a question</button>} />}
              </section>
            )}

            {view === "governance" && (
              <div className="governance-grid">
                <section className="panel page-panel">
                  <div className="section-heading"><div><span className="eyebrow">Human in the loop</span><h2>Approval queue</h2><p>Review before a grounded summary can be exported.</p></div><span className="count-chip amber">{pending} pending</span></div>
                  {governanceNotice && <Notice kind="info">{governanceNotice}</Notice>}
                  {approvals.length ? <div className="approval-list">{approvals.map(approval => <article className="approval-card" key={approval.id}><div className="approval-top"><div><span className="eyebrow">Approval #{approval.id} · Run #{approval.run_id}</span><h3>{approval.action}</h3><small>Requested {formatDate(approval.created_at)}</small></div><Status value={approval.status} /></div>{approval.comment && <p className="approval-comment">“{approval.comment}”</p>}{approval.status === "pending" ? approval.requested_by === user.id && user.role !== "owner" ? <p className="muted-copy">You requested this export. An owner must review it.</p> : <div className="approval-actions"><button className="button primary" onClick={() => void decide(approval, true)}><Check size={15} />Approve</button><button className="button danger" onClick={() => void decide(approval, false)}><XCircle size={15} />Reject</button></div> : approval.status === "approved" ? <button className="button secondary" onClick={() => void exportSummary(approval)}><Download size={15} />Download approved summary</button> : <span className="muted-copy">This request was rejected. No download is available.</span>}</article>)}</div> : <EmptyState icon={CheckCircle2} title="No approval requests" detail={governanceNotice || "When a question requests a governed export, it will appear here for review."} />}
                </section>
                <section className="panel page-panel audit-panel">
                  <div className="section-heading"><div><span className="eyebrow">Traceability</span><h2>Audit trail</h2><p>Latest recorded workspace events.</p></div><span className="count-chip">{audit.length} events</span></div>
                  {audit.length ? <div className="audit-list">{audit.map(event => <div className="audit-row" key={event.id}><div className="audit-dot"><Activity size={14} /></div><div><strong>{event.action.replaceAll(".", " · ")}</strong><span>{event.resource_type} #{event.resource_id ?? "—"}</span><small>{formatDate(event.created_at)}</small></div></div>)}</div> : <EmptyState icon={Activity} title="No events to show" detail={governanceNotice || "Workspace events appear here as documents are indexed, answers are created, and approvals are reviewed."} />}
                </section>
              </div>
            )}
          </>}
          {view === "api" && <ApiReference />}
          <footer className="app-footer"><span>AEGIS · FRONTEND DEMO</span><span><ShieldCheck size={13} /> Mock data · simulated retrieval · browser-local changes</span></footer>
        </div>
      </main>

      <input ref={fileRef} type="file" className="visually-hidden" accept=".txt,.md,.csv,text/plain,text/markdown,text/csv" disabled={user.role === "viewer"} onChange={event => void upload(event.target.files?.[0])} />
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {viewItems.map(item => <button key={item.id} aria-label={item.id === "governance" ? "Governance" : item.label} className={view === item.id ? "active" : ""} onClick={() => setView(item.id)} aria-current={view === item.id ? "page" : undefined}><item.icon size={18} /><span>{item.shortLabel}</span>{item.id === "governance" && pending > 0 && <i>{pending}</i>}</button>)}
      </nav>
      {workspaceDialog && <WorkspaceModal initialName={user.full_name ? `${user.full_name.split(" ")[0]}'s workspace` : "New workspace"} onClose={() => setWorkspaceDialog(false)} onCreate={(name, description) => void createWorkspace(name, description)} busy={workspaceBusy} />}
    </div>
  );
}
