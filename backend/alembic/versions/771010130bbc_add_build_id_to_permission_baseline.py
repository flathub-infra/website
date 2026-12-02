"""add build id to permission baseline

Revision ID: 771010130bbc
Revises: a7c1e9d04b52
Create Date: 2026-12-02 17:13:06.255558

"""

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision = "771010130bbc"
down_revision = "a7c1e9d04b52"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("permissionbaseline", sa.Column("build_id", sa.Integer()))


def downgrade():
    op.drop_column("permissionbaseline", "build_id")
