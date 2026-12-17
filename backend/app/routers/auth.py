import hashlib
import hmac
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..core.config import get_settings
from ..core.database import get_db
from ..core.security import create_access_token, get_current_user, hash_password, verify_password
from ..models import LoginAttempt, Membership, User, Workspace
from ..schemas import TokenResponse, UserCreate, UserResponse
from ..services.audit import record_audit

router = APIRouter(prefix="/auth", tags=["Authentication"])

LOGIN_WINDOW = timedelta(minutes=15)
MAX_FAILED_LOGINS = 5
DUMMY_PASSWORD_HASH = hash_password("aegis-invalid-account-timing-check")


def _login_fingerprint(request: Request, email: str) -> str:
    """Create a keyed, non-reversible identifier; never persist raw IP or email."""
    address = request.client.host if request.client else "unknown"
    material = f"{address}:{email.strip().lower()}".encode()
    secret = get_settings().SECRET_KEY.encode("utf-8")
    return hmac.new(secret, material, hashlib.sha256).hexdigest()


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserCreate, db: Session = Depends(get_db)):
    email = payload.email.lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(409, "Email already registered")
    user = User(email=email, hashed_password=hash_password(payload.password), full_name=payload.full_name)
    db.add(user)
    try:
        db.flush()
        workspace = Workspace(name=f"{payload.full_name or email.split('@')[0]}'s workspace")
        db.add(workspace)
        db.flush()
        db.add(Membership(workspace_id=workspace.id, user_id=user.id, role="owner"))
        record_audit(db, workspace.id, user.id, "workspace.created", "workspace", workspace.id)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, "Email already registered") from exc
    db.refresh(user)
    return user


@router.post("/login", response_model=TokenResponse)
def login(
    request: Request,
    form: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    email = form.username.strip().lower()
    fingerprint = _login_fingerprint(request, email)
    now = datetime.now(UTC)
    window_start = now - LOGIN_WINDOW

    # This table is shared by all API workers. The keyed fingerprint avoids storing
    # the source IP or account name in the throttle records.
    db.query(LoginAttempt).filter(
        LoginAttempt.attempted_at < window_start,
    ).delete(synchronize_session=False)
    # Persist expiry pruning even when this request is itself rate-limited.
    db.commit()
    attempts = db.query(func.count(LoginAttempt.id)).filter(
        LoginAttempt.fingerprint == fingerprint,
        LoginAttempt.attempted_at >= window_start,
    ).scalar() or 0
    if attempts >= MAX_FAILED_LOGINS:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many unsuccessful sign-in attempts. Try again in 15 minutes.",
            headers={"Retry-After": str(int(LOGIN_WINDOW.total_seconds()))},
        )

    user = db.query(User).filter(User.email == email).first()
    password_hash = user.hashed_password if user else DUMMY_PASSWORD_HASH
    password_matches = verify_password(form.password, password_hash)
    if not user or not password_matches or not user.is_active:
        db.add(LoginAttempt(fingerprint=fingerprint, attempted_at=now))
        db.commit()
        raise HTTPException(401, "Incorrect email or password", headers={"WWW-Authenticate": "Bearer"})

    db.query(LoginAttempt).filter(LoginAttempt.fingerprint == fingerprint).delete(synchronize_session=False)
    db.commit()
    return TokenResponse(access_token=create_access_token(user.email))


@router.get("/me", response_model=UserResponse)
def me(user: User = Depends(get_current_user)):
    return user
