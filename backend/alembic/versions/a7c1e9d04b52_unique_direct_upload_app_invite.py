"""Unique direct upload app invite

Revision ID: a7c1e9d04b52
Revises: 3674d1ca38d3
Create Date: 2026-12-02 10:00:00.000000

"""

from alembic import op

# revision identifiers, used by Alembic.
revision = "a7c1e9d04b52"
down_revision = "3674d1ca38d3"
branch_labels = None
depends_on = None


def upgrade():
    op.execute(
        "DELETE FROM directuploadappinvite a USING directuploadappinvite b "
        "WHERE a.app_id = b.app_id AND a.developer_id = b.developer_id "
        "AND a.id > b.id"
    )
    op.create_index(
        "direct_upload_app_invite_unique",
        "directuploadappinvite",
        ["app_id", "developer_id"],
        unique=True,
    )


def downgrade():
    op.drop_index("direct_upload_app_invite_unique", table_name="directuploadappinvite")
