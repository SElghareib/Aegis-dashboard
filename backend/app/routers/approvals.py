"""Routes for approved, workspace-scoped summary exports."""

import json

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session

from ..core.database import get_db
from ..core.security import get_current_user
from ..models import Approval, Run, User
from ..services.audit import record_audit
from ..services.tenancy import require_object_access

router = APIRouter(tags=["Approvals"])


@router.get("/approvals/{approval_id}/export")
def export_approved_summary(
    approval_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Download a grounded answer only after its workspace approval is granted."""
    approval = db.get(Approval, approval_id)
    if approval is None:
        raise HTTPException(status_code=404, detail="Approval not found")

    require_object_access(approval, user, db, "member")

    if approval.action != "Export grounded summary":
        raise HTTPException(status_code=409, detail="This approval does not support an export")
    if approval.status != "approved":
        raise HTTPException(status_code=409, detail="The summary is not approved for export")

    run = db.get(Run, approval.run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Source run not found")
    if not run.answer:
        raise HTTPException(status_code=409, detail="The source run has no answer to export")

    try:
        sources = json.loads(run.sources) if run.sources else []
    except json.JSONDecodeError:
        sources = []

    lines = [
        "Aegis — Grounded Summary",
        "=" * 28,
        "",
        f"Run: #{run.id}",
        f"Question: {run.query}",
        "",
        "Answer",
        "------",
        run.answer,
        "",
        "Evidence",
        "--------",
    ]

    if sources:
        for source in sources:
            lines.extend(
                [
                    f"- {source.get('document_name', 'Unknown document')} "
                    f"(chunk {source.get('chunk_index', 0) + 1}, "
                    f"relevance {source.get('score', 0):.3f})",
                    f"  {source.get('excerpt', '')}",
                    "",
                ]
            )
    else:
        lines.append("No source passages were recorded for this answer.")

    lines.extend(["", "Approval", "--------", "Status: approved"])
    if approval.comment:
        lines.append(f"Reviewer comment: {approval.comment}")

    record_audit(
        db,
        approval.workspace_id,
        user.id,
        "approval.exported",
        "approval",
        approval.id,
        details=f"run_id={run.id}",
    )
    db.commit()

    filename = f"aegis-run-{run.id}-grounded-summary.txt"
    return PlainTextResponse(
        "\n".join(lines),
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )
