"""Remember the recipe's translation preference across failed checks."""

import sqlalchemy as sa

from alembic import op

revision = "f34b2c1795d8"
down_revision = "087cb1a09e2d"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "translationlisting",
        sa.Column("disabled", sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade():
    op.drop_column("translationlisting", "disabled")
