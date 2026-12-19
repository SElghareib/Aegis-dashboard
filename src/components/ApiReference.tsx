"use client";

import { useMemo, useState } from "react";
import { Check, Code2, Copy, ExternalLink, Search, ShieldCheck } from "lucide-react";

type Endpoint = {
  method: "GET" | "POST";
  path: string;
  purpose: string;
  permission: string;
  response: string;
};

const endpoints: Endpoint[] = [
  {
    method: "POST",
    path: "/api/v1/integrations/token",
    purpose: "Exchange a provisioned client ID and secret for a short-lived service token.",
    permission: "HTTP Basic client credentials · client_credentials grant",
    response: "access_token, token_type, expires_in, and granted scope",
  },
  {
    method: "GET",
    path: "/api/v1/integrations/health",
    purpose: "Confirm that the authenticated machine-integration API is available.",
    permission: "Bearer service token · integrations:health",
    response: "Service status and contract version",
  },
  {
    method: "POST",
    path: "/api/v1/integrations/knowledge/search",
    purpose: "Retrieve grounded passages and citations from one explicitly allowlisted workspace.",
    permission: "Bearer service token · knowledge:search",
    response: "Extractive answer, citations, and insufficient_evidence",
  },
];

const tokenExample = `curl -X POST "$AEGIS_API/api/v1/integrations/token" \\\
  -u "$CLIENT_ID:$CLIENT_SECRET" \\\
  -H "Content-Type: application/x-www-form-urlencoded" \\\
  --data-urlencode "grant_type=client_credentials" \\\
  --data-urlencode "scope=knowledge:search"`;

const searchExample = `curl -X POST "$AEGIS_API/api/v1/integrations/knowledge/search" \\\
  -H "Authorization: Bearer $ACCESS_TOKEN" \\\
  -H "Content-Type: application/json" \\\
  -d '{"workspace_id":1,"query":"cancellation policy","top_k":4}'`;

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setFailed(false);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
      setFailed(true);
    }
  }

  return (
    <span className="api-copy-wrap">
      <button type="button" className="api-copy-button" onClick={() => void copy()}>
        {copied ? <Check size={14} /> : <Copy size={14} />}
        {copied ? "Copied" : label}
      </button>
      {failed && <span className="api-copy-error" role="status">Clipboard unavailable</span>}
    </span>
  );
}

export default function ApiReference() {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return endpoints;
    return endpoints.filter(endpoint =>
      [endpoint.method, endpoint.path, endpoint.purpose, endpoint.permission, endpoint.response]
        .some(value => value.toLowerCase().includes(normalized))
    );
  }, [query]);

  return (
    <section className="api-reference" aria-labelledby="api-reference-title">
      <div className="api-reference-intro">
        <div>
          <span className="eyebrow">Developer workspace · API v1</span>
          <h2 id="api-reference-title">Build on Aegis.</h2>
          <p>
            This page describes the intended integration contract. In this demo branch, all
            interactions are simulated locally in the browser; these endpoint examples are
            documentation only and do not send network requests.
          </p>
        </div>
        <div className="api-version-chip"><Code2 size={16} /> MOCK CONTRACT · v1</div>
      </div>

      <p className="api-reference-caution">Frontend-only demonstration: sample accounts, workspaces, documents, answers, approvals and exports are stored in this browser. No API server or database is contacted.</p>

      <div className="api-reference-principles">
        <article><ShieldCheck size={18} /><strong>Separate identities</strong><p>Service tokens cannot be used as human user sessions.</p></article>
        <article><Code2 size={18} /><strong>Least privilege</strong><p>Knowledge access is read-only and workspace-scoped.</p></article>
        <article><ExternalLink size={18} /><strong>Server-side secrets</strong><p>Never place client secrets in frontend code or browser storage.</p></article>
      </div>

      <div className="api-reference-heading">
        <div><span className="eyebrow">Contract catalogue</span><h3>Available endpoints</h3></div>
        <span>{filtered.length} of {endpoints.length} routes</span>
      </div>
      <label className="api-search">
        <Search size={16} />
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by path, permission, or purpose…" aria-label="Search API endpoints" />
      </label>

      <div className="api-endpoint-list">
        {filtered.map(endpoint => (
          <article className="api-endpoint-card" key={endpoint.path}>
            <div className="api-endpoint-main">
              <span className={`api-method ${endpoint.method.toLowerCase()}`}>{endpoint.method}</span>
              <code>{endpoint.path}</code>
              <CopyButton value={endpoint.path} label="Copy path" />
            </div>
            <p>{endpoint.purpose}</p>
            <div className="api-endpoint-meta">
              <span><small>AUTHORIZATION</small>{endpoint.permission}</span>
              <span><small>RESPONSE</small>{endpoint.response}</span>
            </div>
          </article>
        ))}
        {filtered.length === 0 && <div className="api-empty">No endpoint matches that search. Try a method, scope, or part of the route.</div>}
      </div>

      <div className="api-reference-examples">
        <div className="api-reference-heading">
          <div><span className="eyebrow">Copy-ready requests</span><h3>Connect a trusted service</h3></div>
        </div>
        <article className="api-code-card">
          <div className="api-code-heading"><div><strong>01 · Exchange client credentials</strong><span>Keep CLIENT_SECRET in the calling service&apos;s secret store.</span></div><CopyButton value={tokenExample} label="Copy cURL" /></div>
          <pre><code>{tokenExample}</code></pre>
        </article>
        <article className="api-code-card">
          <div className="api-code-heading"><div><strong>02 · Search an allowed workspace</strong><span>Replace the workspace ID with one in the service client&apos;s allowlist.</span></div><CopyButton value={searchExample} label="Copy cURL" /></div>
          <pre><code>{searchExample}</code></pre>
        </article>
      </div>

      <div className="api-reference-footer">
        <div><strong>Live API disabled</strong><p>The reference is illustrative. All actions in this branch use the browser-local mock adapter.</p></div>
        <span className="api-version-chip">NO BACKEND CONNECTION</span>
      </div>
      <p className="api-reference-caution">
        Aegis only returns grounded knowledge for an authorized workspace. It cannot upload,
        delete, approve, or export documents through this machine API. A caller must preserve
        citations and treat insufficient evidence as a reason not to claim an answer.
      </p>
    </section>
  );
}
