"""Encrypted service intents and immutable transition receipts.

Revision ID: 20261227_0014
Revises: 20261017_0013
"""

from alembic import op
from banking_shared.service_action_tables import actions, events

revision = "20261227_0014"
down_revision = "20261017_0013"
branch_labels = None
depends_on = None


def upgrade():
    actions.create(op.get_bind(), checkfirst=False)
    events.create(op.get_bind(), checkfirst=False)


def downgrade():
    events.drop(op.get_bind(), checkfirst=False)
    actions.drop(op.get_bind(), checkfirst=False)
