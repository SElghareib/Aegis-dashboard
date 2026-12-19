from sqlalchemy import create_engine, func
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import verify_password
from app.core.database import Base
from app.models import Approval, Document, Membership, Run, User, Workspace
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
