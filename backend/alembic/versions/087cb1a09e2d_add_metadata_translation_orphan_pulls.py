"""add metadata translation orphan pulls

Revision ID: 087cb1a09e2d
Revises: 771010130bbc
Create Date: 2026-12-02 17:40:08.937419

"""

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision = "087cb1a09e2d"
down_revision = "771010130bbc"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "metadatatranslationorphanpull",
        sa.Column("url", sa.String(), primary_key=True),
    )


def downgrade():
    op.drop_table("metadatatranslationorphanpull")
