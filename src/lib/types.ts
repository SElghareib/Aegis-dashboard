export interface User { id: number; email: string; full_name: string | null; role: "owner" | "admin" | "member" | "viewer" }
export interface Workspace { id: number; name: string; description: string | null }
export interface DocumentItem { id: number; workspace_id: number; filename: string; content_type: string; size_bytes: number; status: string; created_at: string }
export interface Source { document_id: number; document_name: string; chunk_index: number; excerpt: string; score: number }
export interface Run { id: number; workspace_id: number; query: string; answer: string | null; status: string; created_at: string; sources: Source[] }
export interface Approval { id: number; run_id: number; action: string; status: string; comment: string | null; created_at: string; requested_by?: number }
export interface AuditEvent { id: number; actor_id: number | null; action: string; resource_type: string; resource_id: number | null; created_at: string }
