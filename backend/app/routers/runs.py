import json
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ..core.database import get_db
from ..core.security import get_current_user
from ..models import Approval, AuditLog, Membership, Run, User
from ..schemas import AskRequest, ApprovalDecision, ApprovalResponse, AuditResponse, RunResponse
from ..services.audit import record_audit
from ..services.knowledge import answer_query
from ..services.tenancy import authorize_workspace, require_object_access, require_role

router = APIRouter(tags=["Runs, approvals, and audit"])


def serialize_run(run: Run) -> dict:
    return {"id": run.id, "workspace_id": run.workspace_id, "query": run.query, "answer": run.answer,
            "status": run.status, "created_at": run.created_at,
            "sources": json.loads(run.sources) if run.sources else []}


@router.post("/runs", response_model=RunResponse, status_code=201)
def ask(payload: AskRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    authorize_workspace(payload.workspace_id, user, db, "member")
    answer, sources = answer_query(db, payload.workspace_id, payload.query)
    run = Run(workspace_id=payload.workspace_id, created_by=user.id, query=payload.query, answer=answer,
              status="waiting_approval" if payload.request_action else "completed", sources=json.dumps(sources))
    db.add(run)
    db.flush()
    if payload.request_action:
        db.add(Approval(workspace_id=payload.workspace_id, run_id=run.id, action="Export grounded summary"))
    record_audit(db, payload.workspace_id, user.id, "run.created", "run", run.id)
    db.commit()
    db.refresh(run)
    return serialize_run(run)


@router.get("/runs/{run_id}", response_model=RunResponse)
def get_run(run_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    run = db.get(Run, run_id)
    if not run:
        raise HTTPException(404, "Run not found")
    require_object_access(run, user, db)
    return serialize_run(run)


@router.get("/workspaces/{workspace_id}/runs", response_model=list[RunResponse])
def list_runs(workspace_id: int, membership: Membership = Depends(require_role("viewer")),
              db: Session = Depends(get_db)):
    return [serialize_run(run) for run in db.query(Run).filter(Run.workspace_id == workspace_id)
            .order_by(Run.id.desc()).limit(50).all()]


@router.get("/workspaces/{workspace_id}/approvals", response_model=list[ApprovalResponse])
def list_approvals(workspace_id: int, membership: Membership = Depends(require_role("admin")),
                   db: Session = Depends(get_db)):
    return db.query(Approval).filter(Approval.workspace_id == workspace_id).order_by(Approval.id.desc()).all()


@router.post("/approvals/{approval_id}/decision", response_model=ApprovalResponse)
def decide(approval_id: int, payload: ApprovalDecision, user: User = Depends(get_current_user),
           db: Session = Depends(get_db)):
    # Lock the approval row so concurrent reviewers cannot both decide the same request.
    approval = db.query(Approval).filter(Approval.id == approval_id).with_for_update().first()
    if not approval:
        raise HTTPException(404, "Approval not found")
    membership = require_object_access(approval, user, db, "admin")
    if approval.status != "pending":
        raise HTTPException(409, "Approval has already been reviewed")
    run = db.get(Run, approval.run_id)
    if run is None:
        raise HTTPException(409, "The approval's source run no longer exists")
    if user.id == run.created_by and membership.role != "owner":
        raise HTTPException(403, "Admins cannot approve their own request; ask an owner")
    approval.status = "approved" if payload.approved else "rejected"
    approval.reviewed_by = user.id
    approval.comment = payload.comment
    run.status = "completed" if payload.approved else "rejected"
    record_audit(db, approval.workspace_id, user.id, f"approval.{approval.status}", "approval", approval.id)
    db.commit()
    db.refresh(approval)
    return approval


@router.get("/workspaces/{workspace_id}/audit", response_model=list[AuditResponse])
def list_audit(workspace_id: int, membership: Membership = Depends(require_role("admin")),
               db: Session = Depends(get_db)):
    return db.query(AuditLog).filter(AuditLog.workspace_id == workspace_id).order_by(AuditLog.id.desc()).limit(100).all()
