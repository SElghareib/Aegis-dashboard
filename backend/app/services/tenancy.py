from fastapi import Depends, HTTPException, status
from sqlalchemy.orm import Session
from ..core.database import get_db
from ..core.security import get_current_user
from ..models import Membership, User

ROLE_LEVEL = {"viewer": 1, "member": 2, "admin": 3, "owner": 4}


def authorize_workspace(workspace_id: int, user: User, db: Session, minimum: str = "viewer") -> Membership:
    membership = db.query(Membership).filter(
        Membership.workspace_id == workspace_id, Membership.user_id == user.id
    ).first()
    if not membership:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Workspace access denied")
    if ROLE_LEVEL[membership.role] < ROLE_LEVEL[minimum]:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Insufficient workspace permissions")
    return membership


def require_role(minimum: str):
    def dependency(workspace_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Membership:
        return authorize_workspace(workspace_id, user, db, minimum)
    return dependency


def require_object_access(resource, user: User, db: Session, minimum: str = "viewer") -> Membership:
    return require_role(minimum)(resource.workspace_id, user, db)
