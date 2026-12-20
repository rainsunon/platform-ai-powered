export type Language = 'en' | 'es' | 'fr' | 'de' | 'ja';
export type Currency = 'USD' | 'EUR' | 'GBP' | 'JPY';
export type UserRole = 'ADMIN' | 'MEMBER' | 'CLIENT';
export type BackendEngine = 'JAVA_SPRING_BOOT' | 'PYTHON_FASTAPI';

export type ScreenType = 
  | 'dashboard'
  | 'ledger'
  | 'invoicing'
  | 'reconciliation'
  | 'portfolio'
  | 'admin-center'
  | 'postgres-lab'
  | 'backend-hub'
  | 'settings';

export type TransactionStatus = 'CLEARED' | 'PENDING' | 'DISPUTED' | 'RECONCILED' | 'DRAFT';
export type LedgerStatus = TransactionStatus;
export type EntryType = 'DEBIT' | 'CREDIT';
export type AccountCategory = 'ASSETS' | 'LIABILITIES' | 'EQUITY' | 'REVENUE' | 'EXPENSE';

export interface JsonbMetadata {
  department?: string;
  cost_center?: string;
  project_id?: string;
  tax_nexus?: string;
  tax_code?: string;
  tax_rate?: number;
  vat_exempt?: boolean;
  vendor_meta?: {
    ein_tin?: string;
    vat_number?: string;
    stripe_charge_id?: string;
    country_iso?: string;
  };
  audit_trail?: {
    approved_by?: string;
    last_modified_by?: string;
    modified_at?: string;
    ip_address?: string;
    geo_location?: string;
    risk_score?: number;
  };
  ai_copilot?: {
    confidence: number;
    suggested_category?: string;
    anomaly_detected?: boolean;
    anomaly_reason?: string;
    reconciliation_matched_with?: string;
  };
  custom_tags?: string[];
  line_items?: Array<{
    description: string;
    quantity: number;
    unit_price: number;
    total: number;
    sku?: string;
  }>;
  [key: string]: unknown;
}

export interface LedgerEntry {
  id: string;
  entryNumber: string;
  timestamp: string;
  accountNumber: string;
  accountName: string;
  accountCategory: AccountCategory;
  description: string;
  entryType: EntryType;
  amount: number;
  currency: Currency;
  status: TransactionStatus;
  clientId?: string;
  clientName?: string;
  metadata: JsonbMetadata;
}

export interface BankFeedTransaction {
  id: string;
  feedId?: string;
  postedDate?: string;
  date?: string;
  description: string;
  vendor?: string;
  rawPayerPayee?: string;
  amount: number;
  currency: Currency;
  type?: 'CREDIT' | 'DEBIT';
  status: 'MATCHED' | 'UNMATCHED' | 'DISCREPANCY' | 'AUTO_RESOLVED';
  suggestedMatchId?: string;
  matchedLedgerId?: string;
  aiConfidenceScore?: number;
  confidenceScore?: number;
  aiSuggestedCategory?: string;
  metadata?: Record<string, any>;
  rawPayload?: {
    transaction_reference: string;
    mcc_code?: string;
    settlement_network: string;
    bank_name: string;
    fee_amount?: number;
    raw_text: string;
  };
}

export interface InvoiceItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  total: number;
}

export type InvoiceStatus = 'PAID' | 'PENDING' | 'OVERDUE' | 'DRAFT';

export interface Invoice {
  id: string;
  invoiceNumber: string;
  clientId?: string;
  clientName: string;
  clientEmail: string;
  issueDate: string;
  dueDate: string;
  subtotal: number;
  taxTotal: number;
  totalAmount: number;
  currency: Currency;
  status: InvoiceStatus;
  items: InvoiceItem[];
  jsonbPayload: {
    payment_terms_days: number;
    payment_terms?: string;
    client_tax_id?: string;
    billing_address: {
      street: string;
      city: string;
      state: string;
      zip: string;
      country: string;
    };
    ai_risk_score?: number;
    stripe_invoice_id?: string;
    custom_notes?: string;
    notes?: string;
    [key: string]: unknown;
  };
}

export interface AiInsight {
  id: string;
  type: 'ANOMALY' | 'RECONCILIATION' | 'TAX_OPTIMIZATION' | 'CASH_FORECAST';
  title: string;
  description: string;
  impactAmount?: number;
  confidence: number;
  actionLabel: string;
  actionPayload?: Record<string, unknown>;
  isResolved?: boolean;
}

// Client & Waiting List Domain Models
export type ClientStatus = 'ACTIVE' | 'PENDING_KYC' | 'SUSPENDED' | 'IN_REVIEW' | 'VIP';

export interface ClientProfile {
  id: string;
  name: string;
  contactEmail: string;
  status: ClientStatus;
  assignedMemberId?: string;
  assignedMemberName?: string;
  tier: 'Enterprise' | 'Growth' | 'Institutional';
  totalAum: number;
  kycVerified: boolean;
  joinedDate: string;
}

// Member Rights Model
export interface MemberRights {
  canEditPortfolio: boolean;
  canAddPortfolioItems: boolean;
  canDeletePortfolioItems: boolean;
  canRebalancePortfolio: boolean;
  canManageAssetStatus: boolean;
  canInspectJsonbMetadata: boolean;
  canManageInvoices: boolean;
  canReconcileFeeds: boolean;
  canViewPostgresLab: boolean;
}

export type MemberStatus = 'ACTIVE' | 'SUSPENDED' | 'PENDING';

export interface MemberProfile {
  id: string;
  name: string;
  email: string;
  roleTitle: string;
  status: MemberStatus;
  assignedClientsCount: number;
  rights: MemberRights;
}

// Admin Alert Adjustment & Waiting List Notification Models
export type AlertSeverity = 'HIGH' | 'MEDIUM' | 'LOW';
export type NotificationChannel = 'EMAIL' | 'SLACK' | 'SMS' | 'IN_APP';

export interface AlertRule {
  id: string;
  title: string;
  metric: 'DISCREPANCY_THRESHOLD' | 'ANOMALY_CONFIDENCE' | 'OVERDUE_DAYS' | 'WAITING_LIST_QUEUE';
  thresholdValue: number;
  unit: string;
  enabled: boolean;
  severity: AlertSeverity;
  notificationChannels: NotificationChannel[];
  lastTriggered?: string;
}

export interface WaitingListItem {
  id: string;
  clientName: string;
  contactEmail: string;
  entityType: string;
  requestedAllocation: number;
  priority: 'URGENT' | 'HIGH' | 'NORMAL';
  status: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'NOTIFIED';
  submittedAt: string;
  notes: string;
}

// Portfolio Portal Item Model
export type AssetClass = 'EQUITY' | 'FIXED_INCOME' | 'TREASURY' | 'CRYPTO_INDEX' | 'CASH_EQUIVALENT';

export interface PortfolioItem {
  id: string;
  clientId: string;
  clientName: string;
  assetName: string;
  ticker: string;
  assetClass: AssetClass;
  allocationAmount: number;
  targetPercentage: number;
  currentPercentage: number;
  status: 'ACTIVE' | 'PENDING_REBALANCE' | 'DRAFT' | 'LOCKED';
  lastRebalanced: string;
  notes: string;
  jsonbMetadata: JsonbMetadata;
}
