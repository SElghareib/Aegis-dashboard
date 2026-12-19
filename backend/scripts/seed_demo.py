"""Seed and reconcile the shared Aegis portfolio demo workspace.

The demo application invokes this from backend startup when ENVIRONMENT=demo.
It is safe to rerun: reserved demo identities are reconciled, missing fixture
records are created, and incomplete indexed evidence is repaired without
deleting unrelated workspace data.
"""

from __future__ import annotations

import json

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models import Approval, Document, Membership, Run, User, Workspace
from app.services.audit import record_audit
from app.services.knowledge import answer_query, index_document

WORKSPACE_NAME = "Platform Demo Workspace"
ADMIN_EMAIL = "admin@nexus.dev"
OPERATOR_EMAIL = "operator@nexus.dev"
VIEWER_EMAIL = "viewer@nexus.dev"

DEMO_DOCUMENTS = (
    {
        "filename": "demo_returns_and_refunds.md",
        "content": """# Returns and refunds policy

Customers may request a return for an unused item within 30 calendar days of confirmed delivery. The item must be in its original packaging and include the order reference. Items marked final sale are not eligible for a standard return. Opened or damaged goods require an inspection before a return decision is made.

After the returned item is received and inspection is approved, the refund is issued to the original payment method within 5 business days. The refund record must reference the original order and the inspection outcome. Support should never promise an instant bank settlement because the payment provider may take additional time to post the credit.

For a missing, incorrect, or damaged item, ask the customer for the order reference and clear photographs of the parcel and item. Keep the case open until the evidence has been attached to the order record.
""",
    },
    {
        "filename": "demo_fulfilment_and_delivery.md",
        "content": """# Fulfilment and delivery standards

A paid order with reserved inventory should enter picking promptly. The warehouse target is to complete picking and packing within one business day after payment confirmation and inventory reservation. Standard domestic delivery typically takes 2 to 5 business days from dispatch. These are operating targets, not a guarantee of a carrier delivery appointment.

A carrier tracking record with no new scan for 48 hours is a delayed-shipment exception. Operations should verify the carrier reference, open a carrier trace, record the case in the order timeline, and notify the customer that an investigation is underway. If there is still no movement after 72 hours, escalate the exception to the operations lead for a replacement or refund decision.

Do not mark an order delivered based only on an internal dispatch event. Use the carrier's delivery confirmation and retain the tracking reference as evidence.
""",
    },
    {
        "filename": "demo_exception_playbook.md",
        "content": """# Order exception playbook

When an order is held for address verification, keep the order in its current held state. Compare the submitted address with the customer's latest confirmed details, record the discrepancy, and request clarification where needed. Do not edit the shipping destination or release the hold based on an unverified message.

For a damaged parcel, preserve the carrier reference, delivery scan, customer photographs, and the condition of the packaging. For a missing parcel, verify the delivery scan and the carrier's proof of delivery before deciding whether a replacement or refund is appropriate.

Every exception investigation should leave a short, factual note on the order. The note should identify what was checked, which evidence supports the conclusion, and what remains unresolved. If evidence is incomplete, state that clearly instead of treating an assumption as a confirmed fact.
""",
    },
    {
        "filename": "demo_roles_and_approvals.md",
        "content": """# Workspace roles and approval controls

Owners manage the workspace and can review governed exports. Administrators can manage operational work and review requests, subject to the rule that an administrator cannot approve their own request. Members can read workspace material, ask questions, and request a governed export. Viewers can inspect documents and saved answers but cannot upload files or decide approvals.

A grounded summary export is unavailable until a reviewer approves the request. The reviewer should inspect the question, the returned source passages, and whether the answer is supported by those passages. A citation is evidence for review, not an automatic authorization to perform a business action.

For an order cancellation, first verify the current order state, the customer's request, the relevant policy, and any carrier or payment evidence. The system must stop at the human approval boundary before a protected write. Missing or conflicting evidence should be escalated rather than guessed.
""",
    },
)

DEMO_QUESTIONS = (
    {
        "query": "What is the return window for an unused item?",
        "requires_approval": False,
    },
    {
        "query": "How soon should a standard order be dispatched after payment?",
        "requires_approval": False,
    },
    {
        "query": "What should operations do when carrier tracking has no scan for 48 hours?",
        "requires_approval": False,
    },
    {
        "query": "Who can approve a grounded summary export?",
        "requires_approval": False,
    },
    {
        "query": "What evidence should be checked before cancelling an order because of an address mismatch?",
        "requires_approval": True,
    },
)


def _ensure_user(
    db: Session,
    *,
    email: str,
    full_name: str,
    password: str,
) -> tuple[User, bool]:
    """Create or reconcile one of the reserved portfolio demo identities."""
    normalized = email.strip().casefold()
    user = db.query(User).filter(func.lower(User.email) == normalized).first()
    if user:
        # These addresses are reserved demo identities. Reconcile their password
        # on each demo seed so a previously initialized local DB stays in sync.
        user.hashed_password = hash_password(password)
        user.full_name = full_name
        user.is_active = True
        return user, False

    user = User(
        email=normalized,
        full_name=full_name,
        hashed_password=hash_password(password),
        is_active=True,
    )
    db.add(user)
    db.flush()
    return user, True


def seed_demo_data(
    db: Session,
    passwords: dict[str, str] | None = None,
) -> dict[str, int]:
    """Populate demo identities, a shared workspace, source docs and answer history."""
    settings = get_settings()
    configured_passwords = passwords or {
        ADMIN_EMAIL: settings.DEMO_ADMIN_PASSWORD,
        OPERATOR_EMAIL: settings.DEMO_OPERATOR_PASSWORD,
        VIEWER_EMAIL: settings.DEMO_VIEWER_PASSWORD,
    }

    accounts = (
        (ADMIN_EMAIL, "Nexus Demo Administrator", "owner"),
        (OPERATOR_EMAIL, "Nexus Demo Operator", "admin"),
        (VIEWER_EMAIL, "Nexus Demo Viewer", "viewer"),
    )
    users: dict[str, User] = {}
    users_created = 0
    for email, full_name, _role in accounts:
        user, created = _ensure_user(
            db,
            email=email,
            full_name=full_name,
            password=configured_passwords[email],
        )
        users[email] = user
        users_created += int(created)

    workspace = db.query(Workspace).filter(Workspace.name == WORKSPACE_NAME).first()
    if workspace is None:
        workspace = Workspace(
            name=WORKSPACE_NAME,
            description=(
                "A shared, deterministic demo workspace for returns, fulfilment, "
                "operational exceptions, and approval controls."
            ),
        )
        db.add(workspace)
        db.flush()

    for email, _full_name, role in accounts:
        user = users[email]
        membership = (
            db.query(Membership)
            .filter(
                Membership.workspace_id == workspace.id,
                Membership.user_id == user.id,
            )
            .first()
        )
        if membership is None:
            db.add(Membership(workspace_id=workspace.id, user_id=user.id, role=role))
        elif membership.role != role:
            # These are the three reserved demo identities, so keep their demo
            # access levels predictable without touching other workspace members.
            membership.role = role

    db.flush()
    admin = users[ADMIN_EMAIL]
    operator = users[OPERATOR_EMAIL]

    documents_created = 0
    documents_reindexed = 0
    for fixture in DEMO_DOCUMENTS:
        expected_text = fixture["content"].strip()
        document = (
            db.query(Document)
            .filter(
                Document.workspace_id == workspace.id,
                Document.filename == fixture["filename"],
            )
            .first()
        )
        if document is None:
            document = Document(
                workspace_id=workspace.id,
                filename=fixture["filename"],
                content_type="text/markdown",
                size_bytes=len(expected_text.encode("utf-8")),
                raw_text=expected_text,
                status="processing",
            )
            db.add(document)
            db.flush()
            documents_created += 1

        # Reconcile fixture content as well as its index. A document can exist
        # while retaining stale source text, a failed status, or missing chunks.
        needs_indexing = (
            document.raw_text.strip() != expected_text
            or document.status != "indexed"
            or not document.chunks
        )
        if needs_indexing:
            document.raw_text = expected_text
            document.content_type = "text/markdown"
            document.size_bytes = len(expected_text.encode("utf-8"))
            index_document(db, document)
            record_audit(
                db,
                workspace.id,
                admin.id,
                "document.indexed",
                "document",
                document.id,
                details="demo_seed_version=1",
            )
            documents_reindexed += 1

    db.flush()
    runs_created = 0
    runs_repaired = 0
    approvals_created = 0
    for fixture in DEMO_QUESTIONS:
        run = (
            db.query(Run)
            .filter(Run.workspace_id == workspace.id, Run.query == fixture["query"])
            .first()
        )

        # Existing demo runs are not blindly skipped. Restore their evidence
        # when a previous partial seed left an answer blank or citations absent.
        existing_sources = []
        if run is not None and run.sources:
            try:
                parsed_sources = json.loads(run.sources)
                if isinstance(parsed_sources, list):
                    existing_sources = parsed_sources
            except (json.JSONDecodeError, TypeError):
                existing_sources = []
        has_citations = bool(existing_sources) and all(
            isinstance(source, dict)
            and source.get("document_name")
            and source.get("excerpt")
            for source in existing_sources
        )

        if run is None or not run.answer or not has_citations:
            answer, sources = answer_query(db, workspace.id, fixture["query"])
            if not sources:
                raise RuntimeError(
                    f"Demo question did not retrieve evidence: {fixture['query']}"
                )

            if run is None:
                run = Run(
                    workspace_id=workspace.id,
                    created_by=operator.id,
                    query=fixture["query"],
                    answer=answer,
                    status="waiting_approval" if fixture["requires_approval"] else "completed",
                    sources=json.dumps(sources),
                )
                db.add(run)
                db.flush()
                record_audit(
                    db,
                    workspace.id,
                    operator.id,
                    "run.created",
                    "run",
                    run.id,
                    details="demo_seed_version=1",
                )
                runs_created += 1
            else:
                run.answer = answer
                run.sources = json.dumps(sources)
                record_audit(
                    db,
                    workspace.id,
                    operator.id,
                    "run.evidence_repaired",
                    "run",
                    run.id,
                    details="demo_seed_version=1",
                )
                runs_repaired += 1

        if fixture["requires_approval"]:
            approval = (
                db.query(Approval)
                .filter(
                    Approval.workspace_id == workspace.id,
                    Approval.run_id == run.id,
                    Approval.action == "Export grounded summary",
                )
                .first()
            )
            if approval is None:
                approval = Approval(
                    workspace_id=workspace.id,
                    run_id=run.id,
                    action="Export grounded summary",
                    status="pending",
                )
                db.add(approval)
                db.flush()
                record_audit(
                    db,
                    workspace.id,
                    operator.id,
                    "approval.requested",
                    "approval",
                    approval.id,
                    details="demo_seed_version=1",
                )
                approvals_created += 1

            # Preserve reviewed decisions. Only an outstanding request should
            # keep its source run in the waiting state.
            if approval.status == "pending":
                run.status = "waiting_approval"
            elif approval.status == "approved":
                run.status = "completed"
            elif approval.status == "rejected":
                run.status = "rejected"

    db.flush()

    demo_queries = [fixture["query"] for fixture in DEMO_QUESTIONS]
    demo_runs = (
        db.query(Run)
        .filter(Run.workspace_id == workspace.id, Run.query.in_(demo_queries))
        .all()
    )
    runs_with_citations = 0
    for run in demo_runs:
        try:
            sources = json.loads(run.sources) if run.sources else []
        except (json.JSONDecodeError, TypeError):
            sources = []
        if run.answer and isinstance(sources, list) and sources:
            runs_with_citations += 1

    demo_run_ids = [run.id for run in demo_runs]
    approvals_query = db.query(Approval).filter(
        Approval.workspace_id == workspace.id,
        Approval.run_id.in_(demo_run_ids) if demo_run_ids else False,
        Approval.action == "Export grounded summary",
    )
    return {
        "workspace_id": workspace.id,
        "users_created": users_created,
        "documents_created": documents_created,
        "documents_reindexed": documents_reindexed,
        "documents_indexed": db.query(Document).filter(
            Document.workspace_id == workspace.id,
            Document.status == "indexed",
        ).count(),
        "runs_created": runs_created,
        "runs_repaired": runs_repaired,
        "runs_with_citations": runs_with_citations,
        "approvals_created": approvals_created,
        "approvals_total": approvals_query.count(),
        "pending_approvals": approvals_query.filter(Approval.status == "pending").count(),
    }


def main() -> None:
    settings = get_settings()
    environment = settings.ENVIRONMENT.strip().lower()
    if environment not in {"development", "demo"}:
        raise SystemExit(
            "Demo seeding is disabled for this environment. "
            "Run with ENVIRONMENT=demo only against a demo database."
        )

    with SessionLocal() as db:
        try:
            result = seed_demo_data(db)
            db.commit()
        except Exception:
            db.rollback()
            raise

    print("Aegis demo data is ready.")
    for key, value in result.items():
        print(f"  {key}: {value}")
    print("  Reserved demo-account passwords follow the configured DEMO_*_PASSWORD values.")
    print("  Login accounts: admin@nexus.dev, operator@nexus.dev, viewer@nexus.dev")


if __name__ == "__main__":
    main()
