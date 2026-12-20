"""PostgreSQL Lab: advanced JSONB / aggregate playground (ADMIN, MEMBER)."""

from fastapi import APIRouter
from sqlalchemy import text

from ..deps import DbSession, require_roles
from ..schemas import CostCenterTotal, JsonbQueryRequest, LedgerEntryResponse
from .ledger import _row_to_response

router = APIRouter(prefix="/api/v1/postgres", tags=["Postgres Lab"])

LAB_GUARD = require_roles("ADMIN", "MEMBER")


@router.post("/jsonb-query", response_model=list[LedgerEntryResponse],
             dependencies=[LAB_GUARD])
async def jsonb_query(body: JsonbQueryRequest, session: DbSession):
    """Native JSONB containment (@>) query against the GIN-indexed metadata."""
    import json

    result = await session.execute(
        text(
            "SELECT * FROM ledger_entries "
            "WHERE metadata @> cast(:criteria AS jsonb) "
            "ORDER BY timestamp DESC"
        ).bindparams(criteria=json.dumps(body.criteria)),
    )
    return [_row_to_response(row) for row in result.mappings().all()]


@router.get("/cost-center-total", response_model=CostCenterTotal,
            dependencies=[LAB_GUARD])
async def cost_center_total(costCenter: str, session: DbSession):
    result = await session.execute(
        text(
            "SELECT COALESCE(SUM(amount), 0) FROM ledger_entries "
            "WHERE entry_type = 'DEBIT' AND metadata->>'cost_center' = :cost_center"
        ).bindparams(cost_center=costCenter),
    )
    return CostCenterTotal(
        costCenter=costCenter, totalExpenses=result.scalar_one() or 0
    )


@router.get("/stats", dependencies=[LAB_GUARD])
async def db_stats(session: DbSession):
    """Live PostgreSQL table statistics via pg_stat_user_tables."""
    result = await session.execute(
        text(
            "SELECT relname AS table_name, n_live_tup AS live_rows "
            "FROM pg_stat_user_tables ORDER BY relname"
        )
    )
    return {
        row["table_name"]: row["live_rows"] for row in result.mappings().all()
    }
