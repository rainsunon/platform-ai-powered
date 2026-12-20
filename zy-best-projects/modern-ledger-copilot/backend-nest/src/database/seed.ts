import * as bcrypt from 'bcryptjs';
import { EntityManager } from 'typeorm';
import {
  AiInsightEntity,
  AlertRuleEntity,
  BankFeedEntity,
  ClientProfileEntity,
  InvoiceEntity,
  LedgerEntryEntity,
  MemberProfileEntity,
  PortfolioItemEntity,
  UserEntity,
  WaitingListEntity,
} from '../entities';
import { allGrantedRights, rightsWith } from '../common/rights';
import { seedUuid, utcTimestamp } from '../common/seed-uuid';

type Constructor<T> = new () => T;

function make<T extends object>(cls: Constructor<T>, data: Partial<T>): T {
  return Object.assign(new cls(), data) as T;
}

function hashPassword(raw: string): string {
  return bcrypt.hashSync(raw, 12);
}

async function seedUsers(manager: EntityManager): Promise<void> {
  const count = await manager.count(UserEntity);
  if (count > 0) return;

  await manager.insert(UserEntity, [
    {
      id: seedUuid('user-admin'),
      username: 'admin@modernledger.com',
      passwordHash: hashPassword('admin123'),
      displayName: 'Sarah Lin (System Administrator)',
      roles: 'ADMIN',
      clientId: null,
      createdAt: new Date(),
    },
    {
      id: seedUuid('user-member'),
      username: 'elena.vance@modernledger.com',
      passwordHash: hashPassword('member123'),
      displayName: 'Elena Vance (Portfolio Manager)',
      roles: 'MEMBER',
      clientId: null,
      createdAt: new Date(),
    },
    {
      id: seedUuid('user-client'),
      username: 'client@apexhorizon.com',
      passwordHash: hashPassword('client123'),
      displayName: 'Apex Horizon Capital (Client Portal)',
      roles: 'CLIENT',
      clientId: seedUuid('client-1'),
      createdAt: new Date(),
    },
  ]);
}

async function seedMembersAndClients(manager: EntityManager): Promise<void> {
  const members = [
    make(MemberProfileEntity, {
      id: seedUuid('member-1'),
      name: 'Elena Vance',
      email: 'elena.vance@modernledger.com',
      roleTitle: 'Senior Portfolio Manager',
      status: 'ACTIVE',
      assignedClientsCount: 2,
      rights: allGrantedRights(),
      createdAt: new Date(),
    }),
    make(MemberProfileEntity, {
      id: seedUuid('member-2'),
      name: 'Marcus Chen',
      email: 'marcus.chen@modernledger.com',
      roleTitle: 'Client Account Specialist',
      status: 'ACTIVE',
      assignedClientsCount: 1,
      rights: rightsWith(
        'canEditPortfolio',
        'canAddPortfolioItems',
        'canRebalancePortfolio',
        'canInspectJsonbMetadata',
        'canManageInvoices',
      ),
      createdAt: new Date(),
    }),
    make(MemberProfileEntity, {
      id: seedUuid('member-3'),
      name: 'Aria Montgomery',
      email: 'aria.m@modernledger.com',
      roleTitle: 'Associate Operations Analyst',
      status: 'PENDING',
      assignedClientsCount: 1,
      rights: rightsWith('canAddPortfolioItems', 'canReconcileFeeds'),
      createdAt: new Date(),
    }),
    make(MemberProfileEntity, {
      id: seedUuid('member-4'),
      name: 'Julian Sterling',
      email: 'julian.sterling@modernledger.com',
      roleTitle: 'Quantitative Trading Strategist',
      status: 'SUSPENDED',
      assignedClientsCount: 0,
      rights: Object.fromEntries(
        Object.keys(allGrantedRights()).map((k) => [k, false]),
      ),
      createdAt: new Date(),
    }),
  ];
  await manager.save(members);

  const client = (
    seed: string,
    name: string,
    email: string,
    status: string,
    member: MemberProfileEntity,
    tier: string,
    aum: string,
    kyc: boolean,
    joined: string,
  ) =>
    make(ClientProfileEntity, {
      id: seedUuid(seed),
      name,
      contactEmail: email,
      status,
      assignedMemberId: member.id,
      assignedMemberName: member.name,
      tier,
      totalAum: aum,
      kycVerified: kyc,
      joinedDate: joined,
      createdAt: new Date(),
    });

  await manager.save([
    client('client-1', 'Apex Horizon Capital', 'finance@apexhorizon.com', 'ACTIVE', members[0], 'Institutional', '48500000', true, '2024-03-15'),
    client('client-2', 'CloudScale Technologies Corp', 'billing@cloudscale.io', 'ACTIVE', members[1], 'Enterprise', '12200000', true, '2025-01-20'),
    client('client-3', 'Hyperion Robotics K.K.', 'accounting@hyperion-bot.jp', 'PENDING_KYC', members[0], 'Growth', '4500000', false, '2026-06-10'),
    client('client-4', 'Vanguard Quantum Ventures', 'ops@vanguardquantum.com', 'IN_REVIEW', members[2], 'Enterprise', '28000000', true, '2026-08-01'),
  ]);
}

interface SeedEntry {
  entryNumber: string;
  ts: string;
  accountNumber: string;
  accountName: string;
  category: string;
  description: string;
  entryType: string;
  amount: string;
  status: string;
  metadata: Record<string, unknown>;
}

function ledgerEntry(data: SeedEntry): LedgerEntryEntity {
  const now = new Date();
  return make(LedgerEntryEntity, {
    id: seedUuid(`entry-${data.entryNumber}-${data.accountNumber}-${data.entryType}`),
    entryNumber: data.entryNumber,
    timestamp: utcTimestamp(data.ts),
    accountNumber: data.accountNumber,
    accountName: data.accountName,
    accountCategory: data.category,
    description: data.description,
    entryType: data.entryType,
    amount: data.amount,
    currency: 'USD',
    status: data.status,
    clientId: null,
    clientName: null,
    metadata: data.metadata,
    createdAt: now,
  });
}

async function seedLedgerEntries(manager: EntityManager): Promise<void> {
  const entries: LedgerEntryEntity[] = [
    ledgerEntry({
      entryNumber: 'JE-2026-0841', ts: '2026-09-19 09:14:22', accountNumber: '1010-00',
      accountName: 'Operating Cash Account (Silicon Valley Bank)', category: 'ASSETS',
      description: 'Stripe SaaS Enterprise Settlement - Batch #9921', entryType: 'DEBIT',
      amount: '18450.00', status: 'CLEARED',
      metadata: { department: 'Revenue & Growth', cost_center: 'CC-REV-01', project_id: 'PRJ-SAAS-CORE', tax_nexus: 'US-CA', tax_code: 'SAAS-DIGITAL-SVC', tax_rate: 0.0825, vendor_meta: { stripe_charge_id: 'ch_3M4o9qLkd831Xy001', country_iso: 'USA' }, audit_trail: { approved_by: 'automated_copilot@system.internal', ip_address: '10.240.12.8', risk_score: 0.02 }, ai_copilot: { confidence: 0.984, suggested_category: 'Direct Subscription Revenue', anomaly_detected: false }, custom_tags: ['recurring_mrr', 'stripe_connect', 'enterprise'], line_items: [ { description: 'Cloud Platform Subscription (Annual Tier 3)', quantity: 1, unit_price: 15000.0, total: 15000.0, sku: 'SKU-SUB-ENT-03' }, { description: 'Dedicated AI Inference Quota Addon', quantity: 23, unit_price: 150.0, total: 3450.0, sku: 'SKU-AI-QUOTA' } ] },
    }),
    ledgerEntry({
      entryNumber: 'JE-2026-0841', ts: '2026-09-19 09:14:22', accountNumber: '4010-00',
      accountName: 'Earned SaaS Subscription Revenue', category: 'REVENUE',
      description: 'Recognized Subscription Income - Stripe Settlement', entryType: 'CREDIT',
      amount: '18450.00', status: 'CLEARED',
      metadata: { department: 'Revenue & Growth', cost_center: 'CC-REV-01', project_id: 'PRJ-SAAS-CORE', tax_nexus: 'US-CA', audit_trail: { approved_by: 'automated_copilot@system.internal', risk_score: 0.02 }, custom_tags: ['gaap_recognized', 'asc_606_compliant'] },
    }),
    ledgerEntry({
      entryNumber: 'JE-2026-0842', ts: '2026-09-18 14:30:10', accountNumber: '6120-00',
      accountName: 'Cloud Infrastructure & Compute Expenses', category: 'EXPENSE',
      description: 'Google Cloud Platform Kubernetes & GPU Cluster Usage', entryType: 'DEBIT',
      amount: '14280.50', status: 'CLEARED',
      metadata: { department: 'Engineering & Infrastructure', cost_center: 'CC-ENG-INFRA', project_id: 'PRJ-CLUSTER-A100', tax_nexus: 'US-OR', tax_code: 'INFRA-COMPUTE', tax_rate: 0.0, vat_exempt: true, vendor_meta: { ein_tin: 'XX-XXX4190', stripe_charge_id: 'inv_gcp_sep26_0991', country_iso: 'USA' }, audit_trail: { approved_by: 'sarah.lin@modernledger.com', ip_address: '192.168.1.104', risk_score: 0.01 }, ai_copilot: { confidence: 0.992, suggested_category: 'Cost of Goods Sold (COGS)', anomaly_detected: false }, custom_tags: ['cogs', 'gcp_billing', 'ai_cluster'] },
    }),
    ledgerEntry({
      entryNumber: 'JE-2026-0842', ts: '2026-09-18 14:30:10', accountNumber: '2010-00',
      accountName: 'Accounts Payable (Trade Vendors)', category: 'LIABILITIES',
      description: 'Accrued Cloud Computing Payable to Google Cloud', entryType: 'CREDIT',
      amount: '14280.50', status: 'CLEARED',
      metadata: { department: 'Engineering & Infrastructure', cost_center: 'CC-ENG-INFRA', project_id: 'PRJ-CLUSTER-A100', audit_trail: { approved_by: 'sarah.lin@modernledger.com' } },
    }),
    ledgerEntry({
      entryNumber: 'JE-2026-0843', ts: '2026-09-17 11:22:05', accountNumber: '6250-00',
      accountName: 'Legal & Regulatory Compliance Expenses', category: 'EXPENSE',
      description: 'Q3 SOC-2 Type II Audit & International Counsel Retainer', entryType: 'DEBIT',
      amount: '8500.00', status: 'PENDING',
      metadata: { department: 'Legal & Risk', cost_center: 'CC-LEGAL-01', project_id: 'PRJ-SOC2-AUDIT', tax_nexus: 'US-DE', tax_code: 'PROF-LEGAL-SVC', audit_trail: { approved_by: 'marcus.vance@modernledger.com', risk_score: 0.05 }, ai_copilot: { confidence: 0.941, suggested_category: 'General & Administrative (G&A)', anomaly_detected: false }, custom_tags: ['compliance', 'soc2', 'audit_fee'], line_items: [ { description: 'SOC-2 Type II Milestone 2 Attestation Work', quantity: 1, unit_price: 6000.0, total: 6000.0 }, { description: 'EU GDPR & Cross-Border Data Transfer Opinion', quantity: 1, unit_price: 2500.0, total: 2500.0 } ] },
    }),
    ledgerEntry({
      entryNumber: 'JE-2026-0843', ts: '2026-09-17 11:22:05', accountNumber: '1010-00',
      accountName: 'Operating Cash Account (Silicon Valley Bank)', category: 'ASSETS',
      description: 'Wire Transfer Outflow - Wilson Sonsini Goodrich', entryType: 'CREDIT',
      amount: '8500.00', status: 'PENDING',
      metadata: { department: 'Legal & Risk', cost_center: 'CC-LEGAL-01', project_id: 'PRJ-SOC2-AUDIT', audit_trail: { approved_by: 'marcus.vance@modernledger.com' }, custom_tags: ['wire_outflow'] },
    }),
    ledgerEntry({
      entryNumber: 'JE-2026-0844', ts: '2026-09-16 16:45:00', accountNumber: '1020-00',
      accountName: 'Payroll Reserve Clearing Account', category: 'ASSETS',
      description: 'Bi-weekly Direct Deposit Payroll Batch 2026-18', entryType: 'DEBIT',
      amount: '62450.00', status: 'CLEARED',
      metadata: { department: 'Human Resources & People Ops', cost_center: 'CC-GLOBAL-PAYROLL', project_id: 'PRJ-PAYROLL-Q3', tax_nexus: 'US-FED', audit_trail: { approved_by: 'cfo_signature_token_09', risk_score: 0.001 }, ai_copilot: { confidence: 0.999, suggested_category: 'Payroll & Benefits Clearing', anomaly_detected: false }, custom_tags: ['gusto_sync', 'w2_salary', 'payroll_clearing'] },
    }),
    ledgerEntry({
      entryNumber: 'JE-2026-0844', ts: '2026-09-16 16:45:00', accountNumber: '1010-00',
      accountName: 'Operating Cash Account (Silicon Valley Bank)', category: 'ASSETS',
      description: 'ACH Outflow: Payroll Sweep Funding', entryType: 'CREDIT',
      amount: '62450.00', status: 'CLEARED',
      metadata: { department: 'Finance & Treasury', cost_center: 'CC-TREASURY', audit_trail: { approved_by: 'cfo_signature_token_09' } },
    }),
  ];
  await manager.save(entries);
}

async function seedBankFeed(manager: EntityManager): Promise<void> {
  const feed = (
    seed: string,
    feedId: string,
    posted: string,
    description: string,
    vendor: string,
    amount: string,
    status: string,
    matched: string | null,
    confidence: string,
    category: string,
    metadata: Record<string, unknown>,
  ) =>
    make(BankFeedEntity, {
      id: seedUuid(seed),
      feedId,
      postedDate: posted,
      description,
      vendor,
      amount,
      currency: 'USD',
      type: Number(amount) >= 0 ? 'CREDIT' : 'DEBIT',
      status,
      matchedLedgerId: matched,
      aiConfidenceScore: confidence,
      aiSuggestedCategory: category,
      metadata,
      createdAt: new Date(),
    });

  await manager.save([
    feed('bf-101', 'SVB-FEED-9982', '2026-09-19', 'STRIPE PAYMENTS TRANSFER PPD ID: 9912093240', 'Stripe, Inc.', '18450.00', 'UNMATCHED', null, '0.984', 'Direct Subscription Revenue', { department: 'Revenue & Growth', vendor_meta: { stripe_charge_id: 'ch_3M4o9qLkd831Xy001' }, ai_copilot: { confidence: 0.984, suggested_category: 'Earned SaaS Revenue', reconciliation_matched_with: 'JE-2026-0841' } }),
    feed('bf-102', 'SVB-FEED-9983', '2026-09-18', 'GOOGLE CLOUD EMEA / US MOUNTAIN VIEW CA DEBIT', 'Google Cloud Platform', '-14280.50', 'UNMATCHED', null, '0.992', 'Cloud Infrastructure & GPU Compute', { department: 'Engineering', cost_center: 'CC-ENG-INFRA', ai_copilot: { confidence: 0.992, suggested_category: 'Infrastructure Expenses', reconciliation_matched_with: 'JE-2026-0842' } }),
    feed('bf-103', 'SVB-FEED-9984', '2026-09-17', 'WSGR LLP CLIENT TRUST WIRE TRANSFER OUT', 'Wilson Sonsini Goodrich & Rosati', '-8500.00', 'UNMATCHED', null, '0.941', 'Legal & Regulatory Retainer', { department: 'Legal', ai_copilot: { confidence: 0.941, suggested_category: 'Legal Expenses', reconciliation_matched_with: 'JE-2026-0843' } }),
    feed('bf-104', 'SVB-FEED-9979', '2026-09-15', 'AMAZON WEB SERVICES AWS.AMAZON.COM WA', 'Amazon Web Services', '-3420.00', 'MATCHED', seedUuid('entry-JE-2026-0842-6120-00-DEBIT'), '0.885', 'Infrastructure Backup & Storage', { department: 'Engineering' }),
  ]);
}

function invoiceItem(
  itemId: string,
  description: string,
  quantity: number,
  unitPrice: number,
  taxRate: number,
  total: number,
): Record<string, unknown> {
  return { id: itemId, description, quantity, unitPrice, taxRate, total };
}

async function seedInvoices(manager: EntityManager): Promise<void> {
  await manager.save([
    make(InvoiceEntity, {
      id: seedUuid('inv-1001'),
      invoiceNumber: 'INV-2026-042',
      clientId: seedUuid('client-1'),
      clientName: 'Apex Horizon Capital',
      clientEmail: 'finance@apexhorizon.com',
      issueDate: '2026-09-12',
      dueDate: '2026-09-26',
      subtotal: '24000.00',
      taxTotal: '1980.00',
      totalAmount: '25980.00',
      currency: 'USD',
      status: 'PENDING',
      items: [
        invoiceItem('item-1', 'Enterprise Modern Ledger Copilot Platform (Q3 License)', 1, 20000, 0.0825, 20000),
        invoiceItem('item-2', 'Custom ERP Data Warehouse Connector Setup', 1, 4000, 0.0825, 4000),
      ],
      payload: {
        payment_terms_days: 14,
        client_tax_id: 'US-EIN-94-1182903',
        billing_address: { street: '555 California St, Suite 3200', city: 'San Francisco', state: 'CA', zip: '94104', country: 'United States' },
        ai_risk_score: 0.04,
        stripe_invoice_id: 'in_1Nt83jLkd901X1',
        custom_notes: 'Includes dedicated Slack enterprise channel support & 99.99% uptime SLA.',
      },
      createdAt: new Date(),
    }),
    make(InvoiceEntity, {
      id: seedUuid('inv-1002'),
      invoiceNumber: 'INV-2026-041',
      clientId: seedUuid('client-2'),
      clientName: 'CloudScale Technologies Corp',
      clientEmail: 'billing@cloudscale.io',
      issueDate: '2026-08-28',
      dueDate: '2026-09-11',
      subtotal: '38500.00',
      taxTotal: '0',
      totalAmount: '38500.00',
      currency: 'USD',
      status: 'PAID',
      items: [invoiceItem('item-3', 'High-Throughput Genomic Accounting Integration Module', 1, 38500, 0, 38500)],
      payload: {
        payment_terms_days: 14,
        client_tax_id: 'CHE-119.294.901-TVA',
        billing_address: { street: 'Aeschenvorstadt 48', city: 'Basel', state: 'BS', zip: '4051', country: 'Switzerland' },
        ai_risk_score: 0.01,
        custom_notes: 'Reverse charge mechanism applied under Swiss VAT law.',
      },
      createdAt: new Date(),
    }),
    make(InvoiceEntity, {
      id: seedUuid('inv-1003'),
      invoiceNumber: 'INV-2026-039',
      clientId: seedUuid('client-3'),
      clientName: 'Hyperion Robotics K.K.',
      clientEmail: 'accounting@hyperion-bot.jp',
      issueDate: '2026-08-15',
      dueDate: '2026-08-31',
      subtotal: '12500.00',
      taxTotal: '1250.00',
      totalAmount: '13750.00',
      currency: 'USD',
      status: 'OVERDUE',
      items: [invoiceItem('item-4', 'Factory Floor IoT Ledger Sensor Ingestion Node (x5)', 5, 2500, 0.1, 12500)],
      payload: {
        payment_terms_days: 15,
        client_tax_id: 'JP-T1010001099234',
        billing_address: { street: 'Roppongi Hills Mori Tower 24F', city: 'Minato-ku', state: 'Tokyo', zip: '106-6124', country: 'Japan' },
        ai_risk_score: 0.38,
        custom_notes: 'Second automated payment reminder sent on Sep 05. Client AR team notified.',
      },
      createdAt: new Date(),
    }),
  ]);
}

async function seedInsights(manager: EntityManager): Promise<void> {
  await manager.save([
    make(AiInsightEntity, {
      id: seedUuid('ai-1'),
      type: 'RECONCILIATION',
      title: 'High Confidence Bank Statement Match Available',
      description: '3 unlinked bank transactions total $41,230.50 match existing journal entries with 98.4%+ semantic confidence.',
      impactAmount: '41230.50',
      confidence: '0.984',
      actionLabel: 'Batch Reconcile (3 items)',
      actionPayload: null,
      isResolved: false,
      createdAt: new Date(),
    }),
    make(AiInsightEntity, {
      id: seedUuid('ai-2'),
      type: 'TAX_OPTIMIZATION',
      title: 'R&D Tax Credit Qualifying Compute Identified',
      description: 'Google Cloud Platform GPU cluster charges ($14,280.50) marked under PRJ-CLUSTER-A100 qualify for IRC § 41 R&D tax credit deduction.',
      impactAmount: '2856.10',
      confidence: '0.965',
      actionLabel: 'Tag for §41 Credit',
      actionPayload: null,
      isResolved: false,
      createdAt: new Date(),
    }),
    make(AiInsightEntity, {
      id: seedUuid('ai-3'),
      type: 'ANOMALY',
      title: 'Duplicate SaaS Billing Safeguard Cleared',
      description: 'Scanned 142 supplier invoices; zero duplicate charges or unrecognized recurring billing traps detected across the last 30 days.',
      impactAmount: null,
      confidence: '0.999',
      actionLabel: 'Audit Passed',
      actionPayload: null,
      isResolved: false,
      createdAt: new Date(),
    }),
  ]);
}

async function seedAlertRules(manager: EntityManager): Promise<void> {
  const rule = (
    seed: string,
    title: string,
    metric: string,
    threshold: string,
    unit: string,
    severity: string,
    channels: string[],
    triggered: string,
  ) =>
    make(AlertRuleEntity, {
      id: seedUuid(seed),
      title,
      metric,
      thresholdValue: threshold,
      unit,
      enabled: true,
      severity,
      notificationChannels: channels,
      lastTriggered: utcTimestamp(`${triggered}:00`),
      createdAt: new Date(),
    });

  await manager.save([
    rule('alert-1', 'Ledger Discrepancy Threshold Guard', 'DISCREPANCY_THRESHOLD', '50.00', 'USD', 'HIGH', ['EMAIL', 'SLACK', 'IN_APP'], '2026-09-18 14:22'),
    rule('alert-2', 'AI Anomaly Confidence Ceiling', 'ANOMALY_CONFIDENCE', '0.85', 'Score (0-1)', 'MEDIUM', ['IN_APP', 'SLACK'], '2026-09-19 04:10'),
    rule('alert-3', 'Invoice Delinquency Overdue Window', 'OVERDUE_DAYS', '14', 'Days', 'HIGH', ['EMAIL', 'IN_APP'], '2026-09-17 09:00'),
    rule('alert-4', 'Working Waiting List Queue Capacity SLA', 'WAITING_LIST_QUEUE', '5', 'Pending Onboarding', 'HIGH', ['SLACK', 'EMAIL', 'SMS'], '2026-09-19 11:30'),
  ]);
}

async function seedWaitingList(manager: EntityManager): Promise<void> {
  await manager.save([
    make(WaitingListEntity, {
      id: seedUuid('wait-1'),
      clientName: 'Nexis BioSystems LLC',
      contactEmail: 'founders@nexisbio.com',
      entityType: 'Delaware C-Corp / Biotech',
      requestedAllocation: '3500000',
      priority: 'URGENT',
      status: 'PENDING_REVIEW',
      submittedAt: utcTimestamp('2026-09-19 08:30:00'),
      notes: 'Series A lead investor requested priority onboarding for institutional treasury management.',
      createdAt: new Date(),
    }),
    make(WaitingListEntity, {
      id: seedUuid('wait-2'),
      clientName: 'Solaria Clean Energy Fund',
      contactEmail: 'treasury@solariafund.eu',
      entityType: 'Luxembourg SICAV / ESG Fund',
      requestedAllocation: '15000000',
      priority: 'HIGH',
      status: 'PENDING_REVIEW',
      submittedAt: utcTimestamp('2026-09-18 17:15:00'),
      notes: 'Awaiting German regulatory certificate translation and proof of funds verification.',
      createdAt: new Date(),
    }),
    make(WaitingListEntity, {
      id: seedUuid('wait-3'),
      clientName: 'Kestrel Autonomous Flight Inc.',
      contactEmail: 'admin@kestrelauto.ai',
      entityType: 'Defense & Aerospace Tech',
      requestedAllocation: '7200000',
      priority: 'NORMAL',
      status: 'APPROVED',
      submittedAt: utcTimestamp('2026-09-17 11:00:00'),
      notes: 'Compliance sign-off complete. Waiting for member portfolio allocation setup.',
      createdAt: new Date(),
    }),
  ]);
}

async function seedPortfolio(manager: EntityManager): Promise<void> {
  const item = (
    seed: string,
    clientSeed: string,
    clientName: string,
    asset: string,
    ticker: string,
    assetClass: string,
    allocation: string,
    target: string,
    current: string,
    status: string,
    rebalanced: string,
    notes: string,
    metadata: Record<string, unknown>,
  ) =>
    make(PortfolioItemEntity, {
      id: seedUuid(seed),
      clientId: seedUuid(clientSeed),
      clientName,
      assetName: asset,
      ticker,
      assetClass,
      allocationAmount: allocation,
      targetPercentage: target,
      currentPercentage: current,
      status,
      lastRebalanced: rebalanced,
      notes,
      metadata,
      createdAt: new Date(),
    });

  await manager.save([
    item('port-1', 'client-1', 'Apex Horizon Capital', 'US Treasury 3-Month T-Bill ETF', 'TBIL', 'TREASURY', '18500000', '40.00', '38.10', 'ACTIVE', '2026-09-10', 'Yield-bearing cash management sweep account in institutional custody.', { custodian: 'State Street Bank', lockup_days: 0, auto_reinvest: true, yield_rate: 5.28 }),
    item('port-2', 'client-1', 'Apex Horizon Capital', 'S&P 500 Equal Weight Direct Index', 'RSP', 'EQUITY', '22000000', '45.00', '45.40', 'ACTIVE', '2026-09-12', 'Core institutional equity growth sleeve with direct tax-loss harvesting.', { dividend_policy: 'REINVEST', tax_loss_harvesting: true, beta: 0.94 }),
    item('port-3', 'client-1', 'Apex Horizon Capital', 'Institutional Liquid Cash Reserves', 'USD-CASH', 'CASH_EQUIVALENT', '8000000', '15.00', '16.50', 'ACTIVE', '2026-09-15', 'SVB Operating clearing and immediate liquidity pool.', { insured_sweep: true, daily_liquidity: true }),
    item('port-4', 'client-2', 'CloudScale Technologies Corp', 'Ultra-Short Term Investment Grade Corporate Bonds', 'ICSH', 'FIXED_INCOME', '7500000', '60.00', '61.50', 'ACTIVE', '2026-09-01', 'Runway preservation conservative tier with low volatility duration.', { target_yield: 5.15, duration_months: 4.2 }),
    item('port-5', 'client-2', 'CloudScale Technologies Corp', 'Semiconductor & AI Foundry Benchmark', 'SMH', 'EQUITY', '4700000', '40.00', '38.50', 'PENDING_REBALANCE', '2026-08-15', 'Strategic ecosystem operational hedge.', { rebalance_frequency: 'MONTHLY' }),
  ]);
}

/** Idempotent demo-data seeder (mirrors the Java DataSeeder and Python seeder). */
export async function seedDatabase(manager: EntityManager): Promise<void> {
  await seedUsers(manager);

  const existingClients = await manager.count(ClientProfileEntity);
  if (existingClients > 0) return;

  await seedMembersAndClients(manager);
  await seedLedgerEntries(manager);
  await seedBankFeed(manager);
  await seedInvoices(manager);
  await seedInsights(manager);
  await seedAlertRules(manager);
  await seedWaitingList(manager);
  await seedPortfolio(manager);
}
