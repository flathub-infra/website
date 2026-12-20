"""add unattended pull requests

Revision ID: 8ba71e3c4f97
Revises: f34b2c1795d8
Create Date: 2026-12-19 21:19:00.909417

"""

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision = "8ba71e3c4f97"
down_revision = "f34b2c1795d8"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "unattendedpullrequest",
        sa.Column("repo", sa.String(), primary_key=True),
        sa.Column("number", sa.Integer(), primary_key=True),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("author", sa.String(), nullable=False),
        sa.Column("author_is_bot", sa.Boolean(), nullable=False),
        sa.Column("head_sha", sa.String(), nullable=False),
        sa.Column("ci_passed", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("opened_at", sa.DateTime(), nullable=False),
        sa.Column("last_human_activity_at", sa.DateTime(), nullable=True),
        sa.Column("ping_sent_at", sa.DateTime(), nullable=True),
        sa.Column("closed_at", sa.DateTime(), nullable=True),
    )


def downgrade():
    op.drop_table("unattendedpullrequest")
