-- Modern Ledger & Copilot - PostgreSQL 17 schema (idempotent)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username      VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    display_name  VARCHAR(255),
    roles         VARCHAR(255) NOT NULL,           -- comma separated: ADMIN,MEMBER,CLIENT
    client_id     UUID,                            -- scoping for CLIENT principals
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clients (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                VARCHAR(255) NOT NULL,
    contact_email       VARCHAR(255) NOT NULL,
    status              VARCHAR(32)  NOT NULL,        -- ACTIVE, PENDING_KYC, SUSPENDED, IN_REVIEW, VIP
    assigned_member_id  UUID,
    assigned_member_name VARCHAR(255),
    tier                VARCHAR(32)  NOT NULL,        -- Enterprise, Growth, Institutional
    total_aum           NUMERIC(20,2) NOT NULL DEFAULT 0,
    kyc_verified        BOOLEAN      NOT NULL DEFAULT FALSE,
    joined_date         DATE         NOT NULL,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS members (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                   VARCHAR(255) NOT NULL,
    email                  VARCHAR(255) NOT NULL UNIQUE,
    role_title             VARCHAR(255),
    status                 VARCHAR(32)  NOT NULL,     -- ACTIVE, SUSPENDED, PENDING
    assigned_clients_count INT          NOT NULL DEFAULT 0,
    rights                 JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at             TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ledger_entries (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entry_number     VARCHAR(64)  NOT NULL,
    account_number   VARCHAR(32)  NOT NULL,
    account_name     VARCHAR(255) NOT NULL,
    account_category VARCHAR(32)  NOT NULL,           -- ASSETS, LIABILITIES, EQUITY, REVENUE, EXPENSE
    description      VARCHAR(500) NOT NULL,
    entry_type       VARCHAR(16)  NOT NULL,           -- DEBIT, CREDIT
    amount           NUMERIC(18,2) NOT NULL,
    currency         VARCHAR(3)   NOT NULL,
    status           VARCHAR(32)  NOT NULL,           -- CLEARED, PENDING, DISPUTED, RECONCILED, DRAFT
    client_id        UUID,
    client_name      VARCHAR(255),
    timestamp        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    metadata         JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_ledger_entry_number  ON ledger_entries (entry_number);
CREATE INDEX IF NOT EXISTS ix_ledger_account_number ON ledger_entries (account_number);
CREATE INDEX IF NOT EXISTS ix_ledger_timestamp     ON ledger_entries (timestamp);
CREATE INDEX IF NOT EXISTS ix_ledger_client_id     ON ledger_entries (client_id);
CREATE INDEX IF NOT EXISTS ix_ledger_metadata_gin  ON ledger_entries USING GIN (metadata);

CREATE TABLE IF NOT EXISTS bank_feed (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    feed_id               VARCHAR(64)  NOT NULL,
    posted_date           DATE,
    description           VARCHAR(500) NOT NULL,
    vendor                VARCHAR(255),
    raw_payer_payee       VARCHAR(500),
    amount                NUMERIC(18,2) NOT NULL,
    currency              VARCHAR(3)   NOT NULL,
    type                  VARCHAR(16),               -- DEBIT, CREDIT
    status                VARCHAR(32)  NOT NULL,     -- MATCHED, UNMATCHED, DISCREPANCY, AUTO_RESOLVED
    matched_ledger_id     UUID,
    ai_confidence_score   NUMERIC(6,4),
    ai_suggested_category VARCHAR(255),
    metadata              JSONB       NOT NULL DEFAULT '{}'::jsonb,
    raw_payload           JSONB,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_bank_feed_status ON bank_feed (status);
CREATE INDEX IF NOT EXISTS ix_bank_feed_feed_id ON bank_feed (feed_id);

CREATE TABLE IF NOT EXISTS invoices (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_number VARCHAR(64)  NOT NULL,
    client_id      UUID,
    client_name    VARCHAR(255) NOT NULL,
    client_email   VARCHAR(255) NOT NULL,
    issue_date     DATE         NOT NULL,
    due_date       DATE         NOT NULL,
    subtotal       NUMERIC(18,2) NOT NULL,
    tax_total      NUMERIC(18,2) NOT NULL,
    total_amount   NUMERIC(18,2) NOT NULL,
    currency       VARCHAR(3)   NOT NULL,
    status         VARCHAR(16)  NOT NULL,             -- PAID, PENDING, OVERDUE, DRAFT
    items          JSONB        NOT NULL DEFAULT '[]'::jsonb,
    payload        JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_invoices_client_id ON invoices (client_id);
CREATE INDEX IF NOT EXISTS ix_invoices_status    ON invoices (status);

CREATE TABLE IF NOT EXISTS ai_insights (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type           VARCHAR(32)  NOT NULL,             -- ANOMALY, RECONCILIATION, TAX_OPTIMIZATION, CASH_FORECAST
    title          VARCHAR(255) NOT NULL,
    description    TEXT         NOT NULL,
    impact_amount  NUMERIC(18,2),
    confidence     NUMERIC(6,4) NOT NULL,
    action_label   VARCHAR(255) NOT NULL,
    action_payload JSONB,
    is_resolved    BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS alert_rules (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title                 VARCHAR(255) NOT NULL,
    metric                VARCHAR(64)  NOT NULL,      -- DISCREPANCY_THRESHOLD, ANOMALY_CONFIDENCE, OVERDUE_DAYS, WAITING_LIST_QUEUE
    threshold_value       NUMERIC(18,2) NOT NULL,
    unit                  VARCHAR(64)  NOT NULL,
    enabled               BOOLEAN      NOT NULL DEFAULT TRUE,
    severity              VARCHAR(16)  NOT NULL,      -- HIGH, MEDIUM, LOW
    notification_channels JSONB        NOT NULL DEFAULT '[]'::jsonb,
    last_triggered        TIMESTAMPTZ,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS waiting_list (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_name         VARCHAR(255) NOT NULL,
    contact_email       VARCHAR(255) NOT NULL,
    entity_type         VARCHAR(255) NOT NULL,
    requested_allocation NUMERIC(20,2) NOT NULL DEFAULT 0,
    priority            VARCHAR(16)  NOT NULL,        -- URGENT, HIGH, NORMAL
    status              VARCHAR(32)  NOT NULL,        -- PENDING_REVIEW, APPROVED, REJECTED, NOTIFIED
    submitted_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    notes               TEXT,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS portfolio_items (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id          UUID         NOT NULL,
    client_name        VARCHAR(255) NOT NULL,
    asset_name         VARCHAR(255) NOT NULL,
    ticker             VARCHAR(32)  NOT NULL,
    asset_class        VARCHAR(32)  NOT NULL,         -- EQUITY, FIXED_INCOME, TREASURY, CRYPTO_INDEX, CASH_EQUIVALENT
    allocation_amount  NUMERIC(20,2) NOT NULL,
    target_percentage  NUMERIC(6,2) NOT NULL,
    current_percentage NUMERIC(6,2) NOT NULL,
    status             VARCHAR(32)  NOT NULL,         -- ACTIVE, PENDING_REBALANCE, DRAFT, LOCKED
    last_rebalanced    DATE,
    notes              TEXT,
    metadata           JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_portfolio_client_id ON portfolio_items (client_id);
