from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session
from ..core.config import get_settings
from ..core.database import get_db
from ..core.security import get_current_user
from ..models import Document, Membership, User
from ..schemas import DocumentResponse
from ..services.audit import record_audit
from ..services.knowledge import index_document
from ..services.tenancy import require_object_access, require_role

router = APIRouter(prefix="/knowledge", tags=["Knowledge"])
ALLOWED_TYPES_BY_EXTENSION = {
    ".txt": {"text/plain"},
    ".md": {"text/markdown", "text/plain"},
    ".csv": {"text/csv", "text/plain"},
}


@router.get("/{workspace_id}/documents", response_model=list[DocumentResponse])
def list_documents(workspace_id: int, membership: Membership = Depends(require_role("viewer")),
                   db: Session = Depends(get_db)):
    return db.query(Document).filter(Document.workspace_id == workspace_id).order_by(Document.id.desc()).all()


@router.post("/{workspace_id}/documents", response_model=DocumentResponse, status_code=status.HTTP_201_CREATED)
async def upload_document(workspace_id: int, file: UploadFile = File(...),
                          membership: Membership = Depends(require_role("member")), db: Session = Depends(get_db)):
    raw = await file.read(get_settings().MAX_UPLOAD_BYTES + 1)
    if len(raw) > get_settings().MAX_UPLOAD_BYTES:
        raise HTTPException(413, "File exceeds the 1 MiB limit")
    content_type = (file.content_type or "text/plain").split(";")[0].strip().lower()
    # Treat the filename and declared media type as independent checks. Accepting either
    # one alone lets binary or unsupported files through with a misleading other value.
    supplied_name = (file.filename or "document.txt").replace("\\\\", "/").rsplit("/", 1)[-1]
    filename = supplied_name.strip()[:255] or "document.txt"
    extension = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    allowed_types = ALLOWED_TYPES_BY_EXTENSION.get(extension)
    if allowed_types is None or content_type not in allowed_types:
        raise HTTPException(415, "Only UTF-8 .txt, .md, and .csv files with a matching text media type are supported")
    try:
        text = raw.decode("utf-8").strip()
    except UnicodeDecodeError as exc:
        raise HTTPException(422, "File must contain valid UTF-8 text") from exc
    if not text:
        raise HTTPException(422, "Document is empty")
    document = Document(workspace_id=workspace_id, filename=filename, content_type=content_type,
                        size_bytes=len(raw), raw_text=text)
    db.add(document)
    db.flush()
    index_document(db, document)
    record_audit(db, workspace_id, membership.user_id, "document.indexed", "document", document.id)
    db.commit()
    db.refresh(document)
    return document


@router.get("/documents/{document_id}", response_model=DocumentResponse)
def get_document(document_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    document = db.get(Document, document_id)
    if not document:
        raise HTTPException(404, "Document not found")
    require_object_access(document, user, db)
    return document


@router.delete("/documents/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(document_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    document = db.get(Document, document_id)
    if not document:
        raise HTTPException(404, "Document not found")
    require_object_access(document, user, db, "member")
    db.delete(document)
    record_audit(db, document.workspace_id, user.id, "document.deleted", "document", document_id)
    db.commit()
