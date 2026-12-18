"""Add persistent login attempt throttling.

Revision ID: 0002_login_attempts
Revises: 0001
"""
from alembic import op
import sqlalchemy as sa

revision = "0002_login_attempts"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "login_attempts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("fingerprint", sa.String(64), nullable=False),
        sa.Column("attempted_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_login_attempts_fingerprint", "login_attempts", ["fingerprint"])
    op.create_index("ix_login_attempts_attempted_at", "login_attempts", ["attempted_at"])


def downgrade():
    op.drop_index("ix_login_attempts_attempted_at", table_name="login_attempts")
    op.drop_index("ix_login_attempts_fingerprint", table_name="login_attempts")
    op.drop_table("login_attempts")
