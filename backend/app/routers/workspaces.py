from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session
from ..core.database import get_db
from ..core.security import get_current_user
from ..models import Membership, User, Workspace
from ..schemas import WorkspaceCreate, WorkspaceResponse
from ..services.audit import record_audit
from ..services.tenancy import require_role

router = APIRouter(prefix="/workspaces", tags=["Workspaces"])


@router.get("", response_model=list[WorkspaceResponse])
def list_workspaces(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(Workspace).join(Membership).filter(Membership.user_id == user.id).order_by(Workspace.id).all()


@router.post("", response_model=WorkspaceResponse, status_code=status.HTTP_201_CREATED)
def create_workspace(payload: WorkspaceCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    workspace = Workspace(name=payload.name.strip(), description=payload.description)
    db.add(workspace)
    db.flush()
    db.add(Membership(workspace_id=workspace.id, user_id=user.id, role="owner"))
    record_audit(db, workspace.id, user.id, "workspace.created", "workspace", workspace.id)
    db.commit()
    db.refresh(workspace)
    return workspace


@router.get("/{workspace_id}", response_model=WorkspaceResponse)
def get_workspace(workspace_id: int, membership: Membership = Depends(require_role("viewer")),
                  db: Session = Depends(get_db)):
    return db.get(Workspace, workspace_id)
