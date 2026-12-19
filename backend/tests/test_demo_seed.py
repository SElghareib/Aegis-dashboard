import json

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import verify_password
from app.core.database import Base
from app.models import Approval, Document, Membership, Run, User, Workspace
from app.services.tenancy import authorize_workspace
from scripts.seed_demo import (
    ADMIN_EMAIL,
    DEMO_QUESTIONS,
    DEMO_DOCUMENTS,
    OPERATOR_EMAIL,
    VIEWER_EMAIL,
    seed_demo_data,
)


def test_seed_demo_is_repeatable_and_creates_searchable_workspace():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    session_factory = sessionmaker(bind=engine, expire_on_commit=False)
    passwords = {
        ADMIN_EMAIL: "NexusAdmin123!",
        OPERATOR_EMAIL: "NexusOperator123!",
        VIEWER_EMAIL: "NexusViewer123!",
    }

    try:
        with session_factory() as db:
            first = seed_demo_data(db, passwords)
            db.commit()
            second = seed_demo_data(db, passwords)
            db.commit()

            assert first["users_created"] == 3
            assert first["documents_created"] == len(DEMO_DOCUMENTS)
            assert first["runs_created"] == len(DEMO_QUESTIONS)
            assert first["approvals_created"] == 1
            assert second["users_created"] == 0
            assert second["documents_created"] == 0
            assert second["runs_created"] == 0
            assert second["approvals_created"] == 0

            assert db.query(User).count() == 3
            assert db.query(Workspace).count() == 1
            assert db.query(Document).count() == len(DEMO_DOCUMENTS)
            assert db.query(Run).count() == len(DEMO_QUESTIONS)
            assert db.query(Approval).count() == 1
            assert db.query(Membership).count() == 3

            admin = db.query(User).filter_by(email=ADMIN_EMAIL).one()
            operator = db.query(User).filter_by(email=OPERATOR_EMAIL).one()
            viewer = db.query(User).filter_by(email=VIEWER_EMAIL).one()
            assert verify_password(passwords[ADMIN_EMAIL], admin.hashed_password)
            assert verify_password(passwords[OPERATOR_EMAIL], operator.hashed_password)
            assert verify_password(passwords[VIEWER_EMAIL], viewer.hashed_password)

            roles = {
                membership.user_id: membership.role
                for membership in db.query(Membership).all()
            }
            assert roles[admin.id] == "owner"
            assert roles[operator.id] == "admin"
            assert roles[viewer.id] == "viewer"

            for run in db.query(Run).all():
                assert run.answer
                assert run.sources and "document_name" in run.sources
    finally:
        Base.metadata.drop_all(engine)
        engine.dispose()

def test_seed_repairs_missing_citations_and_pending_export_approval():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    session_factory = sessionmaker(bind=engine, expire_on_commit=False)
    passwords = {
        ADMIN_EMAIL: "NexusAdmin123!",
        OPERATOR_EMAIL: "NexusOperator123!",
        VIEWER_EMAIL: "NexusViewer123!",
    }

    try:
        with session_factory() as db:
            seed_demo_data(db, passwords)
            db.commit()

            target_query = DEMO_QUESTIONS[-1]["query"]
            run = db.query(Run).filter_by(query=target_query).one()
            approval = db.query(Approval).filter_by(run_id=run.id).one()

            # Simulate a previously interrupted or partially corrupted seed.
            run.answer = ""
            run.sources = "not-json"
            db.delete(approval)
            db.commit()

            result = seed_demo_data(db, passwords)
            db.commit()

            repaired_run = db.query(Run).filter_by(query=target_query).one()
            repaired_approval = db.query(Approval).filter_by(run_id=run.id).one()
            citations = json.loads(repaired_run.sources)

            assert result["runs_repaired"] == 1
            assert result["approvals_created"] == 1
            assert repaired_run.answer
            assert citations
            assert all(item.get("document_name") and item.get("excerpt") for item in citations)
            assert repaired_approval.status == "pending"
            assert repaired_run.status == "waiting_approval"
            assert result["documents_indexed"] == len(DEMO_DOCUMENTS)
            assert result["runs_with_citations"] == len(DEMO_QUESTIONS)
            assert result["pending_approvals"] == 1
    finally:
        Base.metadata.drop_all(engine)
        engine.dispose()


def test_viewer_can_read_but_cannot_use_member_or_admin_permissions():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    session_factory = sessionmaker(bind=engine, expire_on_commit=False)
    passwords = {
        ADMIN_EMAIL: "NexusAdmin123!",
        OPERATOR_EMAIL: "NexusOperator123!",
        VIEWER_EMAIL: "NexusViewer123!",
    }

    try:
        with session_factory() as db:
            seed_demo_data(db, passwords)
            db.commit()
            viewer = db.query(User).filter_by(email=VIEWER_EMAIL).one()
            workspace = db.query(Workspace).filter_by(name="Platform Demo Workspace").one()

            membership = authorize_workspace(workspace.id, viewer, db, "viewer")
            assert membership.role == "viewer"

            for restricted_role in ("member", "admin"):
                with pytest.raises(HTTPException) as denied:
                    authorize_workspace(workspace.id, viewer, db, restricted_role)
                assert denied.value.status_code == 403
    finally:
        Base.metadata.drop_all(engine)
        engine.dispose()

