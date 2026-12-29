"""pgvector retrieval and human-reviewed outreach.

Revision ID: 20261228_0015
Revises: 20261227_0014
"""

from alembic import op
from sqlalchemy import Index
from sqlalchemy.schema import CreateSchema

from banking_shared.ai_tables import documents, outreach, outreach_events, tool_runs

revision = "20261228_0015"
down_revision = "20261227_0014"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Extension DDL is migration-only; runtime reads/writes use SQLAlchemy expressions.
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")
    op.execute(CreateSchema("langgraph", if_not_exists=True))
    documents.create(op.get_bind(), checkfirst=True)
    outreach.create(op.get_bind(), checkfirst=True)
    outreach_events.create(op.get_bind(), checkfirst=True)
    tool_runs.create(op.get_bind(), checkfirst=True)
    index = Index(
        "ix_knowledge_embedding_hnsw", documents.c.embedding,
        postgresql_using="hnsw",
        postgresql_ops={"embedding": "vector_cosine_ops"},
        postgresql_with={"m": 16, "ef_construction": 64},
        postgresql_concurrently=True,
    )
    with op.get_context().autocommit_block():
        index.create(op.get_bind(), checkfirst=True)


def downgrade() -> None:
    with op.get_context().autocommit_block():
        op.drop_index("ix_knowledge_embedding_hnsw", table_name="knowledge_documents", postgresql_concurrently=True)
    outreach_events.drop(op.get_bind())
    tool_runs.drop(op.get_bind())
    outreach.drop(op.get_bind())
    documents.drop(op.get_bind())
    # Shared extension and LangGraph checkpoint history deliberately survive rollback.
