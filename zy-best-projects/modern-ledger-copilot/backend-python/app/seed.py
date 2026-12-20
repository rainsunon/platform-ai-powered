"""Demo data seeder mirroring backend-java's DataSeeder.

Deterministic UUIDs (RFC-4122 v3 over md5, identical to Java's
``UUID.nameUUIDFromBytes``) keep seed cross-references stable across
restarts and identical across both backends.
"""

import hashlib
import logging
import uuid
from datetime import date, datetime, timezone
from decimal import Decimal
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from .models import (
    AiInsight,
    AlertRule,
    BankFeedTransaction,
    ClientProfile,
    Invoice,
    LedgerEntry,
    MemberProfile,
    PortfolioItem,
    Role,
    User,
    WaitingListItem,
    all_granted_rights,
    rights_with,
)
from .security import hash_password

log = logging.getLogger("modernledger.seed")


def seed_uuid(seed: str) -> uuid.UUID:
    digest = hashlib.md5(f"modern-ledger/{seed}".encode()).digest()
    return uuid.UUID(bytes=digest, version=3)


def _ts(value: str) -> datetime:
    return datetime.strptime(value, "%Y-%m-%d %H:%M:%S").replace(
        tzinfo=timezone.utc
    )


async def seed_all(session: AsyncSession) -> None:
    await _seed_users(session)
    existing = await session.scalar(select(func.count()).select_from(ClientProfile))
    if (existing or 0) > 0:
        log.info("Database already seeded; skipping domain dataset.")
        await session.commit()
        return

    await _seed_members_and_clients(session)
    await _seed_ledger_entries(session)
    await _seed_bank_feed(session)
    await _seed_invoices(session)
    await _seed_insights(session)
    await _seed_alert_rules(session)
    await _seed_waiting_list(session)
    await _seed_portfolio(session)
    await session.commit()
    log.info("Seeded Modern Ledger demo dataset.")


async def _seed_users(session: AsyncSession) -> None:
    count = await session.scalar(select(func.count()).select_from(User))
    if (count or 0) > 0:
        return

    session.add_all(
        [
            User(
                id=seed_uuid("user-admin"),
                username="admin@modernledger.com",
                password_hash=hash_password("admin123"),
                display_name="Sarah Lin (System Administrator)",
                roles=Role.ADMIN,
            ),
            User(
                id=seed_uuid("user-member"),
                username="elena.vance@modernledger.com",
                password_hash=hash_password("member123"),
                display_name="Elena Vance (Portfolio Manager)",
                roles=Role.MEMBER,
            ),
            User(
                id=seed_uuid("user-client"),
                username="client@apexhorizon.com",
                password_hash=hash_password("client123"),
                display_name="Apex Horizon Capital (Client Portal)",
                roles=Role.CLIENT,
                client_id=seed_uuid("client-1"),
            ),
        ]
    )
    await session.commit()


async def _seed_members_and_clients(session: AsyncSession) -> None:
    m1 = MemberProfile(
        id=seed_uuid("member-1"),
        name="Elena Vance",
        email="elena.vance@modernledger.com",
        role_title="Senior Portfolio Manager",
        status="ACTIVE",
        assigned_clients_count=2,
        rights=all_granted_rights(),
    )
    m2 = MemberProfile(
        id=seed_uuid("member-2"),
        name="Marcus Chen",
        email="marcus.chen@modernledger.com",
        role_title="Client Account Specialist",
        status="ACTIVE",
        assigned_clients_count=1,
        rights=rights_with(
            "canEditPortfolio",
            "canAddPortfolioItems",
            "canRebalancePortfolio",
            "canInspectJsonbMetadata",
            "canManageInvoices",
        ),
    )
    m3 = MemberProfile(
        id=seed_uuid("member-3"),
        name="Aria Montgomery",
        email="aria.m@modernledger.com",
        role_title="Associate Operations Analyst",
        status="PENDING",
        assigned_clients_count=1,
        rights=rights_with("canAddPortfolioItems", "canReconcileFeeds"),
    )
    m4 = MemberProfile(
        id=seed_uuid("member-4"),
        name="Julian Sterling",
        email="julian.sterling@modernledger.com",
        role_title="Quantitative Trading Strategist",
        status="SUSPENDED",
        assigned_clients_count=0,
        rights={k: False for k in all_granted_rights()},
    )
    session.add_all([m1, m2, m3, m4])
    await session.flush()

    def client(seed: str, name: str, email: str, status: str, member, tier: str,
               aum: str, kyc: bool, joined: str) -> ClientProfile:
        return ClientProfile(
            id=seed_uuid(seed),
            name=name,
            contact_email=email,
            status=status,
            assigned_member_id=member.id,
            assigned_member_name=member.name,
            tier=tier,
            total_aum=Decimal(aum),
            kyc_verified=kyc,
            joined_date=date.fromisoformat(joined),
        )

    session.add_all(
        [
            client("client-1", "Apex Horizon Capital", "finance@apexhorizon.com",
                   "ACTIVE", m1, "Institutional", "48500000", True, "2024-03-15"),
            client("client-2", "CloudScale Technologies Corp", "billing@cloudscale.io",
                   "ACTIVE", m2, "Enterprise", "12200000", True, "2025-01-20"),
            client("client-3", "Hyperion Robotics K.K.", "accounting@hyperion-bot.jp",
                   "PENDING_KYC", m1, "Growth", "4500000", False, "2026-06-10"),
            client("client-4", "Vanguard Quantum Ventures", "ops@vanguardquantum.com",
                   "IN_REVIEW", m3, "Enterprise", "28000000", True, "2026-08-01"),
        ]
    )


def _entry(entry_number: str, ts: str, account_number: str, account_name: str,
           category: str, description: str, entry_type: str, amount: str,
           status: str, metadata: dict) -> LedgerEntry:
    return LedgerEntry(
        id=seed_uuid(f"entry-{entry_number}-{account_number}-{entry_type}"),
        entry_number=entry_number,
        timestamp=_ts(ts),
        account_number=account_number,
        account_name=account_name,
        account_category=category,
        description=description,
        entry_type=entry_type,
        amount=Decimal(amount),
        currency="USD",
        status=status,
        metadata_json=metadata,
    )


async def _seed_ledger_entries(session: AsyncSession) -> None:
    session.add_all(
        [
            _entry("JE-2026-0841", "2026-09-19 09:14:22", "1010-00",
                   "Operating Cash Account (Silicon Valley Bank)", "ASSETS",
                   "Stripe SaaS Enterprise Settlement - Batch #9921", "DEBIT",
                   "18450.00", "CLEARED",
                   {"department": "Revenue & Growth", "cost_center": "CC-REV-01",
                    "project_id": "PRJ-SAAS-CORE", "tax_nexus": "US-CA",
                    "tax_code": "SAAS-DIGITAL-SVC", "tax_rate": 0.0825,
                    "vendor_meta": {"stripe_charge_id": "ch_3M4o9qLkd831Xy001",
                                    "country_iso": "USA"},
                    "audit_trail": {"approved_by": "automated_copilot@system.internal",
                                    "ip_address": "10.240.12.8", "risk_score": 0.02},
                    "ai_copilot": {"confidence": 0.984,
                                   "suggested_category": "Direct Subscription Revenue",
                                   "anomaly_detected": False},
                    "custom_tags": ["recurring_mrr", "stripe_connect", "enterprise"],
                    "line_items": [
                        {"description": "Cloud Platform Subscription (Annual Tier 3)",
                         "quantity": 1, "unit_price": 15000.00, "total": 15000.00,
                         "sku": "SKU-SUB-ENT-03"},
                        {"description": "Dedicated AI Inference Quota Addon",
                         "quantity": 23, "unit_price": 150.00, "total": 3450.00,
                         "sku": "SKU-AI-QUOTA"},
                    ]}),
            _entry("JE-2026-0841", "2026-09-19 09:14:22", "4010-00",
                   "Earned SaaS Subscription Revenue", "REVENUE",
                   "Recognized Subscription Income - Stripe Settlement", "CREDIT",
                   "18450.00", "CLEARED",
                   {"department": "Revenue & Growth", "cost_center": "CC-REV-01",
                    "project_id": "PRJ-SAAS-CORE", "tax_nexus": "US-CA",
                    "audit_trail": {"approved_by": "automated_copilot@system.internal",
                                    "risk_score": 0.02},
                    "custom_tags": ["gaap_recognized", "asc_606_compliant"]}),
            _entry("JE-2026-0842", "2026-09-18 14:30:10", "6120-00",
                   "Cloud Infrastructure & Compute Expenses", "EXPENSE",
                   "Google Cloud Platform Kubernetes & GPU Cluster Usage", "DEBIT",
                   "14280.50", "CLEARED",
                   {"department": "Engineering & Infrastructure",
                    "cost_center": "CC-ENG-INFRA", "project_id": "PRJ-CLUSTER-A100",
                    "tax_nexus": "US-OR", "tax_code": "INFRA-COMPUTE",
                    "tax_rate": 0.0, "vat_exempt": True,
                    "vendor_meta": {"ein_tin": "XX-XXX4190",
                                    "stripe_charge_id": "inv_gcp_sep26_0991",
                                    "country_iso": "USA"},
                    "audit_trail": {"approved_by": "sarah.lin@modernledger.com",
                                    "ip_address": "192.168.1.104", "risk_score": 0.01},
                    "ai_copilot": {"confidence": 0.992,
                                   "suggested_category": "Cost of Goods Sold (COGS)",
                                   "anomaly_detected": False},
                    "custom_tags": ["cogs", "gcp_billing", "ai_cluster"]}),
            _entry("JE-2026-0842", "2026-09-18 14:30:10", "2010-00",
                   "Accounts Payable (Trade Vendors)", "LIABILITIES",
                   "Accrued Cloud Computing Payable to Google Cloud", "CREDIT",
                   "14280.50", "CLEARED",
                   {"department": "Engineering & Infrastructure",
                    "cost_center": "CC-ENG-INFRA", "project_id": "PRJ-CLUSTER-A100",
                    "audit_trail": {"approved_by": "sarah.lin@modernledger.com"}}),
            _entry("JE-2026-0843", "2026-09-17 11:22:05", "6250-00",
                   "Legal & Regulatory Compliance Expenses", "EXPENSE",
                   "Q3 SOC-2 Type II Audit & International Counsel Retainer",
                   "DEBIT", "8500.00", "PENDING",
                   {"department": "Legal & Risk", "cost_center": "CC-LEGAL-01",
                    "project_id": "PRJ-SOC2-AUDIT", "tax_nexus": "US-DE",
                    "tax_code": "PROF-LEGAL-SVC",
                    "audit_trail": {"approved_by": "marcus.vance@modernledger.com",
                                    "risk_score": 0.05},
                    "ai_copilot": {"confidence": 0.941,
                                   "suggested_category": "General & Administrative (G&A)",
                                   "anomaly_detected": False},
                    "custom_tags": ["compliance", "soc2", "audit_fee"],
                    "line_items": [
                        {"description": "SOC-2 Type II Milestone 2 Attestation Work",
                         "quantity": 1, "unit_price": 6000.00, "total": 6000.00},
                        {"description": "EU GDPR & Cross-Border Data Transfer Opinion",
                         "quantity": 1, "unit_price": 2500.00, "total": 2500.00},
                    ]}),
            _entry("JE-2026-0843", "2026-09-17 11:22:05", "1010-00",
                   "Operating Cash Account (Silicon Valley Bank)", "ASSETS",
                   "Wire Transfer Outflow - Wilson Sonsini Goodrich", "CREDIT",
                   "8500.00", "PENDING",
                   {"department": "Legal & Risk", "cost_center": "CC-LEGAL-01",
                    "project_id": "PRJ-SOC2-AUDIT",
                    "audit_trail": {"approved_by": "marcus.vance@modernledger.com"},
                    "custom_tags": ["wire_outflow"]}),
            _entry("JE-2026-0844", "2026-09-16 16:45:00", "1020-00",
                   "Payroll Reserve Clearing Account", "ASSETS",
                   "Bi-weekly Direct Deposit Payroll Batch 2026-18", "DEBIT",
                   "62450.00", "CLEARED",
                   {"department": "Human Resources & People Ops",
                    "cost_center": "CC-GLOBAL-PAYROLL", "project_id": "PRJ-PAYROLL-Q3",
                    "tax_nexus": "US-FED",
                    "audit_trail": {"approved_by": "cfo_signature_token_09",
                                    "risk_score": 0.001},
                    "ai_copilot": {"confidence": 0.999,
                                   "suggested_category": "Payroll & Benefits Clearing",
                                   "anomaly_detected": False},
                    "custom_tags": ["gusto_sync", "w2_salary", "payroll_clearing"]}),
            _entry("JE-2026-0844", "2026-09-16 16:45:00", "1010-00",
                   "Operating Cash Account (Silicon Valley Bank)", "ASSETS",
                   "ACH Outflow: Payroll Sweep Funding", "CREDIT",
                   "62450.00", "CLEARED",
                   {"department": "Finance & Treasury", "cost_center": "CC-TREASURY",
                    "audit_trail": {"approved_by": "cfo_signature_token_09"}}),
        ]
    )


def _feed(seed: str, feed_id: str, posted: str, description: str, vendor: str,
          amount: str, status: str, matched: uuid.UUID | None, confidence: str,
          category: str, metadata: dict) -> BankFeedTransaction:
    return BankFeedTransaction(
        id=seed_uuid(seed),
        feed_id=feed_id,
        posted_date=date.fromisoformat(posted),
        description=description,
        vendor=vendor,
        amount=Decimal(amount),
        currency="USD",
        type="CREDIT" if Decimal(amount) >= 0 else "DEBIT",
        status=status,
        matched_ledger_id=matched,
        ai_confidence_score=Decimal(confidence),
        ai_suggested_category=category,
        metadata_json=metadata,
    )


async def _seed_bank_feed(session: AsyncSession) -> None:
    session.add_all(
        [
            _feed("bf-101", "SVB-FEED-9982", "2026-09-19",
                  "STRIPE PAYMENTS TRANSFER PPD ID: 9912093240", "Stripe, Inc.",
                  "18450.00", "UNMATCHED", None, "0.984",
                  "Direct Subscription Revenue",
                  {"department": "Revenue & Growth",
                   "vendor_meta": {"stripe_charge_id": "ch_3M4o9qLkd831Xy001"},
                   "ai_copilot": {"confidence": 0.984,
                                  "suggested_category": "Earned SaaS Revenue",
                                  "reconciliation_matched_with": "JE-2026-0841"}}),
            _feed("bf-102", "SVB-FEED-9983", "2026-09-18",
                  "GOOGLE CLOUD EMEA / US MOUNTAIN VIEW CA DEBIT",
                  "Google Cloud Platform", "-14280.50", "UNMATCHED", None,
                  "0.992", "Cloud Infrastructure & GPU Compute",
                  {"department": "Engineering", "cost_center": "CC-ENG-INFRA",
                   "ai_copilot": {"confidence": 0.992,
                                  "suggested_category": "Infrastructure Expenses",
                                  "reconciliation_matched_with": "JE-2026-0842"}}),
            _feed("bf-103", "SVB-FEED-9984", "2026-09-17",
                  "WSGR LLP CLIENT TRUST WIRE TRANSFER OUT",
                  "Wilson Sonsini Goodrich & Rosati", "-8500.00", "UNMATCHED", None,
                  "0.941", "Legal & Regulatory Retainer",
                  {"department": "Legal",
                   "ai_copilot": {"confidence": 0.941,
                                  "suggested_category": "Legal Expenses",
                                  "reconciliation_matched_with": "JE-2026-0843"}}),
            _feed("bf-104", "SVB-FEED-9979", "2026-09-15",
                  "AMAZON WEB SERVICES AWS.AMAZON.COM WA", "Amazon Web Services",
                  "-3420.00", "MATCHED", seed_uuid("entry-JE-2026-0842-6120-00-DEBIT"),
                  "0.885", "Infrastructure Backup & Storage",
                  {"department": "Engineering"}),
        ]
    )


def _item(item_id: str, description: str, quantity: str, unit_price: str,
          tax_rate: str, total: str) -> dict:
    return {"id": item_id, "description": description, "quantity": float(quantity),
            "unitPrice": float(unit_price), "taxRate": float(tax_rate),
            "total": float(total)}


async def _seed_invoices(session: AsyncSession) -> None:
    session.add_all(
        [
            Invoice(
                id=seed_uuid("inv-1001"),
                invoice_number="INV-2026-042",
                client_id=seed_uuid("client-1"),
                client_name="Apex Horizon Capital",
                client_email="finance@apexhorizon.com",
                issue_date=date(2026, 9, 12),
                due_date=date(2026, 9, 26),
                subtotal=Decimal("24000.00"),
                tax_total=Decimal("1980.00"),
                total_amount=Decimal("25980.00"),
                currency="USD",
                status="PENDING",
                items=[
                    _item("item-1",
                          "Enterprise Modern Ledger Copilot Platform (Q3 License)",
                          "1", "20000.00", "0.0825", "20000.00"),
                    _item("item-2", "Custom ERP Data Warehouse Connector Setup",
                          "1", "4000.00", "0.0825", "4000.00"),
                ],
                payload={
                    "payment_terms_days": 14,
                    "client_tax_id": "US-EIN-94-1182903",
                    "billing_address": {
                        "street": "555 California St, Suite 3200",
                        "city": "San Francisco", "state": "CA", "zip": "94104",
                        "country": "United States"},
                    "ai_risk_score": 0.04,
                    "stripe_invoice_id": "in_1Nt83jLkd901X1",
                    "custom_notes": ("Includes dedicated Slack enterprise channel "
                                     "support & 99.99% uptime SLA."),
                },
            ),
            Invoice(
                id=seed_uuid("inv-1002"),
                invoice_number="INV-2026-041",
                client_id=seed_uuid("client-2"),
                client_name="CloudScale Technologies Corp",
                client_email="billing@cloudscale.io",
                issue_date=date(2026, 8, 28),
                due_date=date(2026, 9, 11),
                subtotal=Decimal("38500.00"),
                tax_total=Decimal("0"),
                total_amount=Decimal("38500.00"),
                currency="USD",
                status="PAID",
                items=[
                    _item("item-3",
                          "High-Throughput Genomic Accounting Integration Module",
                          "1", "38500.00", "0", "38500.00"),
                ],
                payload={
                    "payment_terms_days": 14,
                    "client_tax_id": "CHE-119.294.901-TVA",
                    "billing_address": {
                        "street": "Aeschenvorstadt 48", "city": "Basel",
                        "state": "BS", "zip": "4051", "country": "Switzerland"},
                    "ai_risk_score": 0.01,
                    "custom_notes": ("Reverse charge mechanism applied under "
                                     "Swiss VAT law."),
                },
            ),
            Invoice(
                id=seed_uuid("inv-1003"),
                invoice_number="INV-2026-039",
                client_id=seed_uuid("client-3"),
                client_name="Hyperion Robotics K.K.",
                client_email="accounting@hyperion-bot.jp",
                issue_date=date(2026, 8, 15),
                due_date=date(2026, 8, 31),
                subtotal=Decimal("12500.00"),
                tax_total=Decimal("1250.00"),
                total_amount=Decimal("13750.00"),
                currency="USD",
                status="OVERDUE",
                items=[
                    _item("item-4",
                          "Factory Floor IoT Ledger Sensor Ingestion Node (x5)",
                          "5", "2500.00", "0.10", "12500.00"),
                ],
                payload={
                    "payment_terms_days": 15,
                    "client_tax_id": "JP-T1010001099234",
                    "billing_address": {
                        "street": "Roppongi Hills Mori Tower 24F",
                        "city": "Minato-ku", "state": "Tokyo", "zip": "106-6124",
                        "country": "Japan"},
                    "ai_risk_score": 0.38,
                    "custom_notes": ("Second automated payment reminder sent on "
                                     "Sep 05. Client AR team notified."),
                },
            ),
        ]
    )


async def _seed_insights(session: AsyncSession) -> None:
    session.add_all(
        [
            AiInsight(
                id=seed_uuid("ai-1"),
                type="RECONCILIATION",
                title="High Confidence Bank Statement Match Available",
                description=("3 unlinked bank transactions total $41,230.50 match "
                             "existing journal entries with 98.4%+ semantic "
                             "confidence."),
                impact_amount=Decimal("41230.50"),
                confidence=Decimal("0.984"),
                action_label="Batch Reconcile (3 items)",
            ),
            AiInsight(
                id=seed_uuid("ai-2"),
                type="TAX_OPTIMIZATION",
                title="R&D Tax Credit Qualifying Compute Identified",
                description=("Google Cloud Platform GPU cluster charges "
                             "($14,280.50) marked under PRJ-CLUSTER-A100 qualify "
                             "for IRC § 41 R&D tax credit deduction."),
                impact_amount=Decimal("2856.10"),
                confidence=Decimal("0.965"),
                action_label="Tag for §41 Credit",
            ),
            AiInsight(
                id=seed_uuid("ai-3"),
                type="ANOMALY",
                title="Duplicate SaaS Billing Safeguard Cleared",
                description=("Scanned 142 supplier invoices; zero duplicate "
                             "charges or unrecognized recurring billing traps "
                             "detected across the last 30 days."),
                confidence=Decimal("0.999"),
                action_label="Audit Passed",
            ),
        ]
    )


async def _seed_alert_rules(session: AsyncSession) -> None:
    def rule(seed: str, title: str, metric: str, threshold: str, unit: str,
             severity: str, channels: list[str], triggered: str) -> AlertRule:
        return AlertRule(
            id=seed_uuid(seed),
            title=title,
            metric=metric,
            threshold_value=Decimal(threshold),
            unit=unit,
            enabled=True,
            severity=severity,
            notification_channels=channels,
            last_triggered=datetime.strptime(
                triggered, "%Y-%m-%d %H:%M"
            ).replace(tzinfo=timezone.utc),
        )

    session.add_all(
        [
            rule("alert-1", "Ledger Discrepancy Threshold Guard",
                 "DISCREPANCY_THRESHOLD", "50.00", "USD", "HIGH",
                 ["EMAIL", "SLACK", "IN_APP"], "2026-09-18 14:22"),
            rule("alert-2", "AI Anomaly Confidence Ceiling",
                 "ANOMALY_CONFIDENCE", "0.85", "Score (0-1)", "MEDIUM",
                 ["IN_APP", "SLACK"], "2026-09-19 04:10"),
            rule("alert-3", "Invoice Delinquency Overdue Window",
                 "OVERDUE_DAYS", "14", "Days", "HIGH",
                 ["EMAIL", "IN_APP"], "2026-09-17 09:00"),
            rule("alert-4", "Working Waiting List Queue Capacity SLA",
                 "WAITING_LIST_QUEUE", "5", "Pending Onboarding", "HIGH",
                 ["SLACK", "EMAIL", "SMS"], "2026-09-19 11:30"),
        ]
    )


async def _seed_waiting_list(session: AsyncSession) -> None:
    session.add_all(
        [
            WaitingListItem(
                id=seed_uuid("wait-1"),
                client_name="Nexis BioSystems LLC",
                contact_email="founders@nexisbio.com",
                entity_type="Delaware C-Corp / Biotech",
                requested_allocation=Decimal("3500000"),
                priority="URGENT",
                status="PENDING_REVIEW",
                submitted_at=_ts("2026-09-19 08:30:00"),
                notes=("Series A lead investor requested priority onboarding for "
                       "institutional treasury management."),
            ),
            WaitingListItem(
                id=seed_uuid("wait-2"),
                client_name="Solaria Clean Energy Fund",
                contact_email="treasury@solariafund.eu",
                entity_type="Luxembourg SICAV / ESG Fund",
                requested_allocation=Decimal("15000000"),
                priority="HIGH",
                status="PENDING_REVIEW",
                submitted_at=_ts("2026-09-18 17:15:00"),
                notes=("Awaiting German regulatory certificate translation and "
                       "proof of funds verification."),
            ),
            WaitingListItem(
                id=seed_uuid("wait-3"),
                client_name="Kestrel Autonomous Flight Inc.",
                contact_email="admin@kestrelauto.ai",
                entity_type="Defense & Aerospace Tech",
                requested_allocation=Decimal("7200000"),
                priority="NORMAL",
                status="APPROVED",
                submitted_at=_ts("2026-09-17 11:00:00"),
                notes=("Compliance sign-off complete. Waiting for member "
                       "portfolio allocation setup."),
            ),
        ]
    )


async def _seed_portfolio(session: AsyncSession) -> None:
    def port(seed: str, client_seed: str, client_name: str, asset: str, ticker: str,
             asset_class: str, allocation: str, target: str, current: str,
             status: str, rebalanced: str, notes: str, metadata: dict
             ) -> PortfolioItem:
        return PortfolioItem(
            id=seed_uuid(seed),
            client_id=seed_uuid(client_seed),
            client_name=client_name,
            asset_name=asset,
            ticker=ticker,
            asset_class=asset_class,
            allocation_amount=Decimal(allocation),
            target_percentage=Decimal(target),
            current_percentage=Decimal(current),
            status=status,
            last_rebalanced=date.fromisoformat(rebalanced),
            notes=notes,
            metadata_json=metadata,
        )

    session.add_all(
        [
            port("port-1", "client-1", "Apex Horizon Capital",
                 "US Treasury 3-Month T-Bill ETF", "TBIL", "TREASURY",
                 "18500000", "40.00", "38.10", "ACTIVE", "2026-09-10",
                 "Yield-bearing cash management sweep account in institutional "
                 "custody.",
                 {"custodian": "State Street Bank", "lockup_days": 0,
                  "auto_reinvest": True, "yield_rate": 5.28}),
            port("port-2", "client-1", "Apex Horizon Capital",
                 "S&P 500 Equal Weight Direct Index", "RSP", "EQUITY",
                 "22000000", "45.00", "45.40", "ACTIVE", "2026-09-12",
                 "Core institutional equity growth sleeve with direct tax-loss "
                 "harvesting.",
                 {"dividend_policy": "REINVEST", "tax_loss_harvesting": True,
                  "beta": 0.94}),
            port("port-3", "client-1", "Apex Horizon Capital",
                 "Institutional Liquid Cash Reserves", "USD-CASH",
                 "CASH_EQUIVALENT", "8000000", "15.00", "16.50", "ACTIVE",
                 "2026-09-15",
                 "SVB Operating clearing and immediate liquidity pool.",
                 {"insured_sweep": True, "daily_liquidity": True}),
            port("port-4", "client-2", "CloudScale Technologies Corp",
                 "Ultra-Short Term Investment Grade Corporate Bonds", "ICSH",
                 "FIXED_INCOME", "7500000", "60.00", "61.50", "ACTIVE",
                 "2026-09-01",
                 "Runway preservation conservative tier with low volatility "
                 "duration.",
                 {"target_yield": 5.15, "duration_months": 4.2}),
            port("port-5", "client-2", "CloudScale Technologies Corp",
                 "Semiconductor & AI Foundry Benchmark", "SMH", "EQUITY",
                 "4700000", "40.00", "38.50", "PENDING_REBALANCE", "2026-08-15",
                 "Strategic ecosystem operational hedge.",
                 {"rebalance_frequency": "MONTHLY"}),
        ]
    )
