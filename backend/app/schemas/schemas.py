from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, EmailStr, Field


class ORMBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
    full_name: str | None = Field(default=None, max_length=120)


class UserResponse(ORMBase):
    id: int
    email: EmailStr
    full_name: str | None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class WorkspaceCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)


class WorkspaceResponse(ORMBase):
    id: int
    name: str
    description: str | None


class DocumentResponse(ORMBase):
    id: int
    workspace_id: int
    filename: str
    content_type: str
    size_bytes: int
    status: str
    created_at: datetime


class Source(BaseModel):
    document_id: int
    document_name: str
    chunk_index: int
    excerpt: str
    score: float


class AskRequest(BaseModel):
    workspace_id: int
    query: str = Field(min_length=3, max_length=2000)
    request_action: bool = False


class RunResponse(ORMBase):
    id: int
    workspace_id: int
    query: str
    answer: str | None
    status: str
    created_at: datetime
    sources: list[Source] = Field(default_factory=list)


class ApprovalResponse(ORMBase):
    id: int
    run_id: int
    action: str
    status: str
    comment: str | None
    created_at: datetime


class ApprovalDecision(BaseModel):
    approved: bool
    comment: str | None = Field(default=None, max_length=1000)


class AuditResponse(ORMBase):
    id: int
    actor_id: int | None
    action: str
    resource_type: str
    resource_id: int | None
    created_at: datetime


class Message(BaseModel):
    message: str


Role = Literal["owner", "admin", "member", "viewer"]
