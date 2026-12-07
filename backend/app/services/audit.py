from sqlalchemy.orm import Session
from ..models import AuditLog


def record_audit(db: Session, workspace_id: int, actor_id: int | None, action: str,
                 resource_type: str, resource_id: int | None = None, details: str | None = None) -> None:
    db.add(AuditLog(workspace_id=workspace_id, actor_id=actor_id, action=action,
                    resource_type=resource_type, resource_id=resource_id, details=details))
