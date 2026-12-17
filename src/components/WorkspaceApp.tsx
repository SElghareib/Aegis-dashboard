"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Activity, ArrowUp, BookOpen, CheckCircle2, Database, Download, FileText, LayoutDashboard, LogOut, Plus, ScrollText, ShieldCheck, Trash2, Upload, XCircle } from "lucide-react";
import { api, ApiError, getToken, setToken } from "@/lib/api";
import type { Approval, AuditEvent, DocumentItem, Run, User, Workspace } from "@/lib/types";

type View = "overview" | "knowledge" | "runs" | "governance";
const viewItems: { id: View; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "knowledge", label: "Knowledge", icon: BookOpen },
  { id: "runs", label: "Answer history", icon: Activity },
  { id: "governance", label: "Governance", icon: ShieldCheck },
];

function Brand() {
  return <div className="brand"><div className="brand-mark"><ShieldCheck size={19} /></div><span>AEGIS</span><span className="mobile-brand eyebrow">AI WORKSPACE</span></div>;
}

function Status({ value }: { value: string }) {
  const tone = ["indexed", "completed", "approved", "active"].includes(value) ? "good" : ["pending", "waiting_approval"].includes(value) ? "warn" : ["failed", "rejected"].includes(value) ? "bad" : "";
  return <span className={`badge ${tone}`}>{value.replaceAll("_", " ")}</span>;
}

function AuthScreen({ onAuthenticated }: { onAuthenticated: (user: User) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      if (mode === "register") await api.register(email, password, name);
      const result = await api.login(email, password);
      setToken(result.access_token);
      onAuthenticated(await api.me());
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Authentication failed");
    } finally { setBusy(false); }
  }

  return <main className="auth-wrap"><section className="panel auth">
    <Brand />
    <p className="muted" style={{ lineHeight: 1.6, margin: "18px 0 24px" }}>Your team&apos;s knowledge, with answers you can trace and actions you can govern.</p>
    <div className="tabs"><button className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>Sign in</button><button className={mode === "register" ? "active" : ""} onClick={() => setMode("register")}>Create account</button></div>
    <form onSubmit={submit}>
      {mode === "register" && <label className="field">Full name<input value={name} onChange={e => setName(e.target.value)} autoComplete="name" /></label>}
      <label className="field">Work email<input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required /></label>
      <label className="field">Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={10} required /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary" style={{ width: "100%", marginTop: 8 }} disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in to Aegis" : "Create secure workspace"}</button>
    </form>
    <p className="muted" style={{ fontSize: 12, marginTop: 22 }}>Passwords require at least 10 characters. Local mode uses deterministic retrieval; no document content leaves your deployment.</p>
  </section></main>;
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
  const [query, setQuery] = useState("");
  const [requestAction, setRequestAction] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async (id: number) => {
    const [docs, history] = await Promise.all([api.documents(id), api.runs(id)]);
    setDocuments(docs); setRuns(history);
    const [pending, events] = await Promise.allSettled([api.approvals(id), api.audit(id)]);
    setApprovals(pending.status === "fulfilled" ? pending.value : []);
    setAudit(events.status === "fulfilled" ? events.value : []);
  }, []);

  useEffect(() => {
    async function boot() {
      if (!getToken()) { setBooting(false); return; }
      try {
        const me = await api.me(); setUser(me);
        const spaces = await api.workspaces(); setWorkspaces(spaces); setWorkspace(spaces[0] || null);
        if (spaces[0]) await refresh(spaces[0].id);
      } catch { setToken(null); }
      finally { setBooting(false); }
    }
    void boot();
  }, [refresh]);

  async function createWorkspace() {
    const name = window.prompt("Workspace name");
    if (!name?.trim()) return;
    try { const created = await api.createWorkspace(name.trim()); setWorkspaces(await api.workspaces()); setWorkspace(created); await refresh(created.id); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create workspace"); }
  }

  async function selectWorkspace(id: number) {
    const selected = workspaces.find(item => item.id === id);
    if (!selected) return;
    setWorkspace(selected); setError(""); setView("overview");
    try { await refresh(id); } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load workspace"); }
  }

  async function upload(file: File | undefined) {
    if (!file || !workspace) return;
    setUploading(true); setError("");
    try { await api.upload(workspace.id, file); await refresh(workspace.id); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Upload failed"); }
    finally { setUploading(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  async function removeDocument(id: number) {
    if (!workspace || !window.confirm("Delete this document and its indexed chunks?")) return;
    try { await api.deleteDocument(id); await refresh(workspace.id); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Delete failed"); }
  }

  async function ask(event: FormEvent) {
    event.preventDefault();
    if (!workspace || !query.trim()) return;
    setBusy(true); setError("");
    try { await api.ask(workspace.id, query.trim(), requestAction); setQuery(""); await refresh(workspace.id); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Request failed"); }
    finally { setBusy(false); }
  }

  async function decide(approval: Approval, approved: boolean) {
    try { await api.decide(approval.id, approved); if (workspace) await refresh(workspace.id); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Decision failed"); }
  }

  async function exportSummary(approval: Approval) {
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
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Export failed");
    }
  }

  function logout() { setToken(null); setUser(null); setWorkspace(null); setDocuments([]); setRuns([]); setApprovals([]); setAudit([]); }

  if (booting) return <main className="auth-wrap"><div className="muted">Initializing secure workspace…</div></main>;
  if (!user) return <AuthScreen onAuthenticated={async me => { setUser(me); const spaces = await api.workspaces(); setWorkspaces(spaces); setWorkspace(spaces[0] || null); if (spaces[0]) await refresh(spaces[0].id); }} />;

  const pending = approvals.filter(item => item.status === "pending").length;
  const latest = runs[0];
  return <div className="shell">
    <aside className="sidebar">
      <Brand />
      <nav className="nav" aria-label="Main navigation">{viewItems.map(item => <button key={item.id} className={view === item.id ? "active" : ""} onClick={() => setView(item.id)}><item.icon size={17} />{item.label}</button>)}</nav>
      <div className="user-box" style={{ marginTop: "auto" }}>
        <p className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Signed in as</p><p style={{ fontSize: 13, wordBreak: "break-all" }}>{user.email}</p>
        <button className="btn" style={{ marginTop: 14, width: "100%" }} onClick={logout}><LogOut size={15} style={{ display: "inline", marginRight: 7 }} />Sign out</button>
      </div>
    </aside>
    <main className="main">
      <header className="topbar"><div><span className="eyebrow">Workspace</span><select aria-label="Active workspace" style={{ width: "auto", minWidth: 210, border: 0, background: "transparent", padding: "3px 0", fontWeight: 600 }} value={workspace?.id || ""} onChange={e => void selectWorkspace(Number(e.target.value))}>{workspaces.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div><div className="row" style={{ gap: 8 }}><select aria-label="Current view" style={{ width: "auto" }} value={view} onChange={e => setView(e.target.value as View)}>{viewItems.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select><button className="btn" aria-label="Sign out" onClick={logout}><LogOut size={15} /></button><button className="btn" onClick={() => void createWorkspace()}><Plus size={15} style={{ display: "inline", marginRight: 6 }} />New workspace</button></div></header>
      <div className="content">
        <div className="row"><div><span className="eyebrow">Grounded intelligence</span><h1>{view === "overview" ? "Knowledge you can verify." : viewItems.find(item => item.id === view)?.label}</h1><p className="muted" style={{ margin: 0 }}>{workspace?.description || "Ask questions across indexed documents. Every answer links back to its source."}</p></div></div>
        {error && <p className="error" role="alert" style={{ marginTop: 18 }}>{error}</p>}
        <section className="grid metrics" aria-label="Workspace metrics">
          <div className="panel metric"><span className="muted">Indexed documents</span><strong>{documents.length}</strong><span className="muted" style={{ fontSize: 12 }}>Local text retrieval</span></div>
          <div className="panel metric"><span className="muted">Questions answered</span><strong>{runs.length}</strong><span className="muted" style={{ fontSize: 12 }}>Cited source passages</span></div>
          <div className="panel metric"><span className="muted">Pending approvals</span><strong>{pending}</strong><span className="muted" style={{ fontSize: 12 }}>Human review required</span></div>
          <div className="panel metric"><span className="muted">System status</span><strong style={{ color: "var(--accent)", fontSize: 22 }}>Operational</strong><span className="muted" style={{ fontSize: 12 }}>API-backed workspace</span></div>
        </section>

        {view === "overview" && <div className="grid two-col">
          <section className="panel pad"><div className="row" style={{ marginBottom: 18 }}><h2>Ask your knowledge base</h2><Database size={18} className="muted" /></div>
            <form onSubmit={ask}><label className="field">Question<textarea rows={5} value={query} onChange={e => setQuery(e.target.value)} placeholder="What does our policy say about…" minLength={3} maxLength={2000} required /></label>
              <label className="muted" style={{ display: "flex", gap: 9, alignItems: "center", fontSize: 13, marginBottom: 16 }}><input type="checkbox" checked={requestAction} onChange={e => setRequestAction(e.target.checked)} style={{ width: "auto" }} />Require approval before exporting this summary</label>
              <button className="btn primary" disabled={busy || !query.trim()}>{busy ? "Retrieving…" : "Get grounded answer"}<ArrowUp size={16} style={{ display: "inline", marginLeft: 8 }} /></button>
            </form>
            {latest && <div style={{ marginTop: 24, paddingTop: 22, borderTop: "1px solid var(--line)" }}><div className="row"><h2>Latest answer</h2><Status value={latest.status} /></div><p className="muted" style={{ fontSize: 13 }}>{latest.query}</p><p className="answer">{latest.answer}</p>{latest.sources.map((source, index) => <div className="source" key={`${source.document_id}-${source.chunk_index}`} style={{ marginTop: 10 }}><strong>{source.document_name}</strong> · chunk {source.chunk_index + 1} · relevance {source.score.toFixed(3)}<br />{source.excerpt}{index === 0 ? "…" : ""}</div>)}</div>}
            {!latest && <div className="empty">Upload a document, then ask a question to see a cited answer here.</div>}
          </section>
          <section className="panel pad"><div className="row" style={{ marginBottom: 18 }}><h2>Knowledge sources</h2><button className="btn" onClick={() => fileRef.current?.click()} disabled={uploading}><Upload size={15} style={{ display: "inline", marginRight: 6 }} />{uploading ? "Indexing…" : "Upload"}</button><input ref={fileRef} type="file" accept=".txt,.md,.csv,text/plain,text/markdown,text/csv" hidden onChange={e => void upload(e.target.files?.[0])} /></div>
            {documents.length === 0 ? <div className="empty"><FileText size={28} style={{ margin: "0 auto 12px" }} /><br />No documents yet.<br />Add a policy, FAQ, or product note.</div> : documents.map(document => <div className="list-item row" key={document.id}><div><strong style={{ fontSize: 14 }}>{document.filename}</strong><p className="muted" style={{ fontSize: 12, margin: "4px 0 0" }}>{(document.size_bytes / 1024).toFixed(1)} KB · {new Date(document.created_at).toLocaleDateString()}</p></div><div className="row" style={{ gap: 7 }}><Status value={document.status} /><button className="btn danger" aria-label={`Delete ${document.filename}`} onClick={() => void removeDocument(document.id)}><Trash2 size={14} /></button></div></div>)}
          </section>
        </div>}

        {view === "knowledge" && <section className="panel pad"><div className="row" style={{ marginBottom: 12 }}><h2>Indexed knowledge</h2><button className="btn primary" onClick={() => fileRef.current?.click()}><Upload size={15} style={{ display: "inline", marginRight: 6 }} />Upload document</button><input ref={fileRef} type="file" accept=".txt,.md,.csv,text/plain,text/markdown,text/csv" hidden onChange={e => void upload(e.target.files?.[0])} /></div><p className="muted" style={{ fontSize: 13 }}>Supported: UTF-8 TXT, Markdown, CSV. Maximum 1 MiB. Files are chunked and indexed on upload.</p>{documents.map(document => <div className="list-item row" key={document.id}><div><strong>{document.filename}</strong><p className="muted" style={{ fontSize: 12, margin: "4px 0 0" }}>{document.content_type} · {document.size_bytes.toLocaleString()} bytes</p></div><div className="row"><Status value={document.status} /><button className="btn danger" onClick={() => void removeDocument(document.id)}>Delete</button></div></div>)}{documents.length === 0 && <div className="empty">Your indexed documents will appear here.</div>}</section>}

        {view === "runs" && <section className="panel pad"><h2 style={{ marginBottom: 10 }}>Answer history</h2>{runs.length === 0 && <div className="empty">No questions have been asked in this workspace.</div>}{runs.map(run => <article className="list-item" key={run.id}><div className="row"><strong>{run.query}</strong><Status value={run.status} /></div><p className="answer" style={{ fontSize: 14 }}>{run.answer}</p><p className="muted" style={{ fontSize: 12 }}>{run.sources.length} sources · {new Date(run.created_at).toLocaleString()}</p></article>)}</section>}

        {view === "governance" && <div className="grid two-col"><section className="panel pad"><h2 style={{ marginBottom: 8 }}>Approval queue</h2><p className="muted" style={{ fontSize: 13 }}>Sensitive exports remain gated until an authorized reviewer decides.</p>{approvals.length === 0 && <div className="empty"><CheckCircle2 size={27} style={{ margin: "0 auto 10px" }} />No approval requests.</div>}{approvals.map(approval => <div className="list-item" key={approval.id}><div className="row"><strong>{approval.action}</strong><Status value={approval.status} /></div><p className="muted" style={{ fontSize: 12 }}>Run #{approval.run_id} · {new Date(approval.created_at).toLocaleString()}</p>{approval.status === "pending" ? <div className="row" style={{ justifyContent: "flex-start" }}><button className="btn primary" onClick={() => void decide(approval, true)}>Approve</button><button className="btn danger" onClick={() => void decide(approval, false)}><XCircle size={14} style={{ display: "inline", marginRight: 5 }} />Reject</button></div> : approval.status === "approved" ? <button className="btn" onClick={() => void exportSummary(approval)}><Download size={14} style={{ display: "inline", marginRight: 5 }} />Download approved summary</button> : null}</div>)}</section><section className="panel pad"><h2 style={{ marginBottom: 8 }}>Audit trail</h2><p className="muted" style={{ fontSize: 12 }}>Append-only workspace events, newest first.</p>{audit.length === 0 && <div className="empty">No audit events available for your role.</div>}{audit.map(event => <div className="list-item" key={event.id}><div className="row"><strong style={{ fontSize: 13 }}>{event.action}</strong><span className="muted" style={{ fontSize: 11 }}>#{event.resource_id ?? "—"}</span></div><p className="muted" style={{ fontSize: 11, margin: "5px 0 0" }}>{event.resource_type} · {new Date(event.created_at).toLocaleString()}</p></div>)}</section></div>}
        <footer className="muted" style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 11, marginTop: 28 }}><ScrollText size={13} />Aegis local mode · deterministic TF-IDF retrieval · no external AI calls</footer>
      </div>
    </main>
  </div>;
}
