"""Narrow machine-readable endpoints intended for trusted platform integrations."""

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.service_auth import ServicePrincipal, issue_service_token, require_service_scope
from app.models import Workspace
from app.services.knowledge import answer_query

router = APIRouter(prefix="/integrations", tags=["Integrations"])


class KnowledgeSearchRequest(BaseModel):
    workspace_id: int = Field(gt=0)
    query: str = Field(min_length=3, max_length=2000)
    top_k: int = Field(default=4, ge=1, le=10)


class KnowledgeCitation(BaseModel):
    document_id: int
    document_name: str
    chunk_index: int
    excerpt: str
    score: float


class KnowledgeSearchResponse(BaseModel):
    workspace_id: int
    query: str
    answer: str
    citations: list[KnowledgeCitation]
    insufficient_evidence: bool


@router.post("/token", summary="Exchange a service credential for a short-lived token")
def create_service_token(token: dict[str, Any] = Depends(issue_service_token)):
    return token


@router.get("/health", summary="Check the integration API")
def integration_health(
    _principal: ServicePrincipal = Depends(require_service_scope("integrations:health")),
):
    return {"status": "healthy", "service": "aegis", "contract_version": "1"}


@router.post("/knowledge/search", response_model=KnowledgeSearchResponse)
def search_knowledge(
    request: KnowledgeSearchRequest,
    principal: ServicePrincipal = Depends(require_service_scope("knowledge:search")),
    db: Session = Depends(get_db),
):
    """Return grounded excerpts from an explicitly allowlisted workspace."""
    if request.workspace_id not in principal.workspace_ids:
        raise HTTPException(status_code=403, detail="Service is not allowed to access this workspace")

    workspace = db.get(Workspace, request.workspace_id)
    if workspace is None:
        raise HTTPException(status_code=404, detail="Workspace not found")

    answer, citations = answer_query(db, request.workspace_id, request.query, limit=request.top_k)
    selected = citations[: request.top_k]
    return KnowledgeSearchResponse(
        workspace_id=request.workspace_id,
        query=request.query,
        answer=answer,
        citations=selected,
        insufficient_evidence=not bool(selected),
    )
