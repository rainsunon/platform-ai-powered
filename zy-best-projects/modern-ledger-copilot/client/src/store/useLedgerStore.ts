import { create } from 'zustand';
import { 
  ScreenType, 
  Language, 
  Currency, 
  UserRole, 
  BackendEngine, 
  LedgerEntry, 
  BankFeedTransaction, 
  Invoice, 
  AiInsight,
  JsonbMetadata,
  ClientProfile,
  ClientStatus,
  MemberProfile,
  MemberStatus,
  MemberRights,
  AlertRule,
  WaitingListItem,
  PortfolioItem,
  TransactionStatus
} from '../types';
import { 
  INITIAL_LEDGER_ENTRIES, 
  INITIAL_BANK_FEED, 
  INITIAL_INVOICES, 
  INITIAL_AI_INSIGHTS,
  INITIAL_CLIENTS,
  INITIAL_MEMBERS,
  INITIAL_ALERT_RULES,
  INITIAL_WAITING_LIST,
  INITIAL_PORTFOLIO_ITEMS
} from '../data/initialData';

interface ToastNotification {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  title: string;
  message: string;
  timestamp: number;
}

interface LedgerState {
  // Navigation & Preferences
  currentScreen: ScreenType;
  language: Language;
  currency: Currency;
  userRole: UserRole;
  activeBackendEngine: BackendEngine;
  isSidebarCollapsed: boolean;

  // Active Client & Member Context (for CLIENT and MEMBER login)
  activeClientId: string;
  activeMemberId: string;

  // Financial Data
  ledgerEntries: LedgerEntry[];
  bankFeed: BankFeedTransaction[];
  invoices: Invoice[];
  aiInsights: AiInsight[];

  // RBAC & Clients & Portfolio
  clients: ClientProfile[];
  members: MemberProfile[];
  alertRules: AlertRule[];
  waitingList: WaitingListItem[];
  portfolioItems: PortfolioItem[];

  // Modals & Inspectors
  inspectingJsonb: {
    isOpen: boolean;
    title: string;
    data: JsonbMetadata | Record<string, unknown>;
  } | null;

  toasts: ToastNotification[];

  // Actions
  setCurrentScreen: (screen: ScreenType) => void;
  setLanguage: (lang: Language) => void;
  setCurrency: (currency: Currency) => void;
  setUserRole: (role: UserRole) => void;
  setActiveClientId: (clientId: string) => void;
  setActiveMemberId: (memberId: string) => void;
  setActiveBackendEngine: (engine: BackendEngine) => void;
  toggleSidebar: () => void;

  // Business Operations
  addLedgerEntry: (debit: Omit<LedgerEntry, 'id'>, credit: Omit<LedgerEntry, 'id'>) => void;
  editLedgerEntry: (id: string, updates: Partial<LedgerEntry>) => void;
  deleteLedgerEntry: (id: string) => void;
  changeLedgerEntryStatus: (id: string, status: TransactionStatus) => void;
  duplicateLedgerEntry: (id: string) => void;

  createInvoice: (invoice: Omit<Invoice, 'id'>) => void;
  editInvoice: (id: string, updates: Partial<Invoice>) => void;
  deleteInvoice: (id: string) => void;
  changeInvoiceStatus: (id: string, status: Invoice['status']) => void;
  duplicateInvoice: (id: string) => void;
  markInvoicePaid: (invoiceId: string) => void;

  reconcileTransaction: (bankFeedId: string, ledgerEntryId?: string) => void;
  batchReconcileAll: () => void;

  // Portfolio Portal (Member can help client: Add, Edit, Delete; Client works on their own items)
  addPortfolioItem: (item: Omit<PortfolioItem, 'id' | 'lastRebalanced'>) => void;
  editPortfolioItem: (id: string, updates: Partial<PortfolioItem>) => void;
  deletePortfolioItem: (id: string) => void;
  rebalancePortfolioItem: (id: string, newTarget: number) => void;

  // Admin Features (Alert adjustments, waiting list notifications, client status, grant member rights)
  updateAlertRule: (id: string, updates: Partial<AlertRule>) => void;
  toggleAlertRule: (id: string) => void;
  updateWaitingListItemStatus: (id: string, status: WaitingListItem['status'], notes?: string) => void;
  updateWaitingListPriority: (id: string, priority: WaitingListItem['priority']) => void;
  notifyWaitingListClient: (id: string) => void;
  addWaitingListItem: (item: Omit<WaitingListItem, 'id' | 'submittedAt'>) => void;

  updateClientStatus: (clientId: string, status: ClientStatus) => void;
  assignClientToMember: (clientId: string, memberId: string) => void;
  updateMemberStatus: (memberId: string, status: MemberStatus) => void;
  updateMemberRights: (memberId: string, rights: Partial<MemberRights>) => void;
  applyMemberPreset: (memberId: string, presetName: 'PORTFOLIO_MANAGER' | 'TRADING_SPECIALIST' | 'OPERATIONS_ANALYST' | 'RESTRICTED') => void;
  batchUpdateAllMembersRight: (rightKey: keyof MemberRights, value: boolean) => void;

  // Client Scope Selectors
  getVisibleLedgerEntries: () => LedgerEntry[];
  getVisibleInvoices: () => Invoice[];
  getVisiblePortfolioItems: () => PortfolioItem[];

  // JSONB Inspector Modal
  openJsonbInspector: (title: string, data: JsonbMetadata | Record<string, unknown>) => void;
  closeJsonbInspector: () => void;

  // Toasts
  addToast: (type: 'success' | 'info' | 'warning' | 'error', title: string, message: string) => void;
  removeToast: (id: string) => void;

  // Calculated Invariants
  getBalances: () => { totalDebits: number; totalCredits: number; isBalanced: boolean; difference: number };
  formatCurrencyAmount: (amount: number) => string;
}

const CURRENCY_RATES: Record<Currency, { symbol: string; rate: number }> = {
  USD: { symbol: '$', rate: 1.0 },
  EUR: { symbol: '€', rate: 0.92 },
  GBP: { symbol: '£', rate: 0.77 },
  JPY: { symbol: '¥', rate: 152.4 },
};

export const useLedgerStore = create<LedgerState>((set, get) => ({
  currentScreen: 'dashboard',
  language: 'en',
  currency: 'USD',
  userRole: 'ADMIN',
  activeBackendEngine: 'JAVA_SPRING_BOOT',
  isSidebarCollapsed: false,

  activeClientId: 'client-1',
  activeMemberId: 'member-1',

  ledgerEntries: INITIAL_LEDGER_ENTRIES,
  bankFeed: INITIAL_BANK_FEED,
  invoices: INITIAL_INVOICES,
  aiInsights: INITIAL_AI_INSIGHTS,

  clients: INITIAL_CLIENTS,
  members: INITIAL_MEMBERS,
  alertRules: INITIAL_ALERT_RULES,
  waitingList: INITIAL_WAITING_LIST,
  portfolioItems: INITIAL_PORTFOLIO_ITEMS,

  inspectingJsonb: null,
  toasts: [],

  setCurrentScreen: (screen) => set({ currentScreen: screen }),
  setLanguage: (language) => set({ language }),
  setCurrency: (currency) => set({ currency }),
  setUserRole: (userRole) => {
    set({ userRole });
    const titles = {
      ADMIN: 'Administrator (Full Access & Controls)',
      MEMBER: 'Team Member (Portfolio Operations on Behalf of Clients)',
      CLIENT: 'Client Portal (Restricted to Own Items)',
    };
    get().addToast('info', 'Active Role Shifted', `Switched active principal to ${titles[userRole]}.`);
  },
  setActiveClientId: (clientId) => {
    set({ activeClientId: clientId });
    const client = get().clients.find((c) => c.id === clientId);
    if (client) {
      get().addToast('info', 'Client Context Changed', `Active client view set to ${client.name}.`);
    }
  },
  setActiveMemberId: (memberId) => set({ activeMemberId: memberId }),
  setActiveBackendEngine: (engine) => {
    set({ activeBackendEngine: engine });
    const label = engine === 'JAVA_SPRING_BOOT' ? 'Java 25 + Spring Boot 4' : 'Python 3 + FastAPI';
    get().addToast('info', 'Backend Engine Switched', `Active runtime emulation shifted to ${label}.`);
  },
  toggleSidebar: () => set((state) => ({ isSidebarCollapsed: !state.isSidebarCollapsed })),

  // Ledger Actions
  addLedgerEntry: (debit, credit) => {
    const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const newDebit: LedgerEntry = {
      ...debit,
      id: `entry-${Date.now()}-dr`,
      timestamp,
    };
    const newCredit: LedgerEntry = {
      ...credit,
      id: `entry-${Date.now()}-cr`,
      timestamp,
    };

    set((state) => ({
      ledgerEntries: [newDebit, newCredit, ...state.ledgerEntries],
    }));

    get().addToast('success', 'Journal Entry Posted', `Created balanced double-entry ${debit.entryNumber} with JSONB dimensional metadata.`);
  },

  editLedgerEntry: (id, updates) => {
    set((state) => ({
      ledgerEntries: state.ledgerEntries.map((e) => (e.id === id ? { ...e, ...updates } : e)),
    }));
    get().addToast('success', 'Entry Updated', 'Ledger record details modified.');
  },

  deleteLedgerEntry: (id) => {
    const target = get().ledgerEntries.find((e) => e.id === id);
    set((state) => ({
      ledgerEntries: state.ledgerEntries.filter((e) => e.id !== id),
    }));
    get().addToast('warning', 'Entry Deleted', `Removed ledger record ${target?.entryNumber || id}.`);
  },

  changeLedgerEntryStatus: (id, status) => {
    set((state) => ({
      ledgerEntries: state.ledgerEntries.map((e) => (e.id === id ? { ...e, status } : e)),
    }));
    get().addToast('info', 'Status Updated', `Ledger record marked as ${status}.`);
  },

  duplicateLedgerEntry: (id) => {
    const target = get().ledgerEntries.find((e) => e.id === id);
    if (!target) return;
    const duplicated: LedgerEntry = {
      ...target,
      id: `entry-${Date.now()}-dup`,
      entryNumber: `${target.entryNumber}-COPY`,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      description: `[Copy] ${target.description}`,
    };
    set((state) => ({
      ledgerEntries: [duplicated, ...state.ledgerEntries],
    }));
    get().addToast('success', 'Entry Duplicated', `Created clone of ${target.entryNumber}.`);
  },

  // Invoice Actions
  createInvoice: (newInvoice) => {
    const invoice: Invoice = {
      ...newInvoice,
      id: `inv-${Date.now()}`,
    };
    set((state) => ({
      invoices: [invoice, ...state.invoices],
    }));
    get().addToast('success', 'Invoice Generated', `Invoice ${invoice.invoiceNumber} created with JSONB line items.`);
  },

  editInvoice: (id, updates) => {
    set((state) => ({
      invoices: state.invoices.map((inv) => (inv.id === id ? { ...inv, ...updates } : inv)),
    }));
    get().addToast('success', 'Invoice Updated', 'Invoice details and line items updated.');
  },

  deleteInvoice: (id) => {
    const target = get().invoices.find((i) => i.id === id);
    set((state) => ({
      invoices: state.invoices.filter((inv) => inv.id !== id),
    }));
    get().addToast('warning', 'Invoice Deleted', `Removed invoice ${target?.invoiceNumber || id}.`);
  },

  changeInvoiceStatus: (id, status) => {
    set((state) => ({
      invoices: state.invoices.map((inv) => (inv.id === id ? { ...inv, status } : inv)),
    }));
    get().addToast('info', 'Invoice Status Changed', `Invoice status set to ${status}.`);
  },

  duplicateInvoice: (id) => {
    const target = get().invoices.find((i) => i.id === id);
    if (!target) return;
    const duplicated: Invoice = {
      ...target,
      id: `inv-${Date.now()}-dup`,
      invoiceNumber: `INV-2026-D${Math.floor(100 + Math.random() * 900)}`,
      status: 'DRAFT',
      issueDate: new Date().toISOString().split('T')[0],
    };
    set((state) => ({
      invoices: [duplicated, ...state.invoices],
    }));
    get().addToast('success', 'Invoice Cloned', `Created draft duplicate ${duplicated.invoiceNumber}.`);
  },

  markInvoicePaid: (invoiceId) => {
    set((state) => ({
      invoices: state.invoices.map((inv) =>
        inv.id === invoiceId ? { ...inv, status: 'PAID' } : inv
      ),
    }));
    get().addToast('success', 'Invoice Cleared', `Invoice marked as paid and posted to accounts receivable settlement.`);
  },

  // Bank Reconciliation
  reconcileTransaction: (bankFeedId) => {
    set((state) => ({
      bankFeed: state.bankFeed.map((item) =>
        item.id === bankFeedId ? { ...item, status: 'MATCHED' } : item
      ),
    }));
    get().addToast('success', 'Match Verified', `Bank statement item reconciled with general ledger entry.`);
  },

  batchReconcileAll: () => {
    set((state) => ({
      bankFeed: state.bankFeed.map((item) => ({ ...item, status: 'AUTO_RESOLVED' })),
      aiInsights: state.aiInsights.map((insight) =>
        insight.type === 'RECONCILIATION' ? { ...insight, isResolved: true } : insight
      ),
    }));
    get().addToast('success', 'Batch Reconciliation Complete', '3 unlinked Stripe and Cloud banking feeds successfully cleared and reconciled.');
  },

  // Portfolio Portal (Member can help client: Add, Edit, Delete; Client works on their own items)
  addPortfolioItem: (item) => {
    const newItem: PortfolioItem = {
      ...item,
      id: `port-${Date.now()}`,
      lastRebalanced: new Date().toISOString().split('T')[0],
    };
    set((state) => ({
      portfolioItems: [newItem, ...state.portfolioItems],
    }));
    get().addToast('success', 'Portfolio Item Added', `Added ${newItem.assetName} (${newItem.ticker}) to ${newItem.clientName}.`);
  },

  editPortfolioItem: (id, updates) => {
    set((state) => ({
      portfolioItems: state.portfolioItems.map((p) => (p.id === id ? { ...p, ...updates } : p)),
    }));
    get().addToast('success', 'Holding Updated', 'Portfolio allocation target and notes adjusted.');
  },

  deletePortfolioItem: (id) => {
    const target = get().portfolioItems.find((p) => p.id === id);
    set((state) => ({
      portfolioItems: state.portfolioItems.filter((p) => p.id !== id),
    }));
    get().addToast('warning', 'Holding Removed', `Removed ${target?.assetName || id} from portfolio portal.`);
  },

  rebalancePortfolioItem: (id, newTarget) => {
    set((state) => ({
      portfolioItems: state.portfolioItems.map((p) =>
        p.id === id
          ? {
              ...p,
              targetPercentage: newTarget,
              status: Math.abs(p.currentPercentage - newTarget) > 1.5 ? 'PENDING_REBALANCE' : 'ACTIVE',
              lastRebalanced: new Date().toISOString().split('T')[0],
            }
          : p
      ),
    }));
    get().addToast('info', 'Target Rebalanced', `Target allocation updated to ${newTarget}%.`);
  },

  // Admin: Alert Adjustments
  updateAlertRule: (id, updates) => {
    set((state) => ({
      alertRules: state.alertRules.map((rule) => (rule.id === id ? { ...rule, ...updates } : rule)),
    }));
    get().addToast('success', 'Alert Rule Adjusted', 'Threshold and alert conditions reconfigured.');
  },

  toggleAlertRule: (id) => {
    set((state) => ({
      alertRules: state.alertRules.map((rule) =>
        rule.id === id ? { ...rule, enabled: !rule.enabled } : rule
      ),
    }));
    get().addToast('info', 'Alert Status Toggled', 'Rule activation state updated.');
  },

  // Admin: Waiting List Notifications & Queue Management
  updateWaitingListItemStatus: (id, status, notes) => {
    set((state) => ({
      waitingList: state.waitingList.map((item) =>
        item.id === id ? { ...item, status, ...(notes ? { notes } : {}) } : item
      ),
    }));
    get().addToast('success', 'Waiting List Updated', `Client application marked as ${status}.`);
  },

  updateWaitingListPriority: (id, priority) => {
    set((state) => ({
      waitingList: state.waitingList.map((item) => (item.id === id ? { ...item, priority } : item)),
    }));
    get().addToast('info', 'Priority Changed', `Queue SLA priority set to ${priority}.`);
  },

  notifyWaitingListClient: (id) => {
    const item = get().waitingList.find((w) => w.id === id);
    if (!item) return;
    set((state) => ({
      waitingList: state.waitingList.map((w) => (w.id === id ? { ...w, status: 'NOTIFIED' } : w)),
    }));
    get().addToast('success', 'Notification Dispatched', `Onboarding notification sent to ${item.contactEmail}.`);
  },

  addWaitingListItem: (item) => {
    const newItem: WaitingListItem = {
      ...item,
      id: `wait-${Date.now()}`,
      submittedAt: new Date().toISOString().replace('T', ' ').substring(0, 19),
    };
    set((state) => ({
      waitingList: [newItem, ...state.waitingList],
    }));
    get().addToast('success', 'Added to Queue', `${newItem.clientName} registered on working waiting list.`);
  },

  // Admin: Change Client Status & Grant Member Rights
  updateClientStatus: (clientId, status) => {
    set((state) => ({
      clients: state.clients.map((c) => (c.id === clientId ? { ...c, status } : c)),
    }));
    get().addToast('success', 'Client Status Changed', `Client marked as ${status}.`);
  },

  assignClientToMember: (clientId, memberId) => {
    const member = get().members.find((m) => m.id === memberId);
    set((state) => ({
      clients: state.clients.map((c) =>
        c.id === clientId
          ? { ...c, assignedMemberId: memberId, assignedMemberName: member?.name }
          : c
      ),
    }));
    get().addToast('info', 'Account Assigned', `Client portfolio assigned to ${member?.name}.`);
  },

  updateMemberStatus: (memberId, status) => {
    set((state) => ({
      members: state.members.map((m) =>
        m.id === memberId ? { ...m, status } : m
      ),
    }));
    const targetMember = get().members.find((m) => m.id === memberId);
    get().addToast('info', 'Member Status Changed', `${targetMember?.name || 'Member'} account marked as ${status}.`);
  },

  updateMemberRights: (memberId, rightsUpdates) => {
    set((state) => ({
      members: state.members.map((m) =>
        m.id === memberId ? { ...m, rights: { ...m.rights, ...rightsUpdates } } : m
      ),
    }));
    get().addToast('success', 'Rights Granted', 'Updated member functional entitlements & permissions.');
  },

  applyMemberPreset: (memberId, presetName) => {
    const presets: Record<string, MemberRights> = {
      PORTFOLIO_MANAGER: {
        canAddPortfolioItems: true,
        canEditPortfolio: true,
        canDeletePortfolioItems: true,
        canRebalancePortfolio: true,
        canManageAssetStatus: true,
        canInspectJsonbMetadata: true,
        canManageInvoices: true,
        canReconcileFeeds: true,
        canViewPostgresLab: true,
      },
      TRADING_SPECIALIST: {
        canAddPortfolioItems: true,
        canEditPortfolio: true,
        canDeletePortfolioItems: false,
        canRebalancePortfolio: true,
        canManageAssetStatus: true,
        canInspectJsonbMetadata: true,
        canManageInvoices: false,
        canReconcileFeeds: false,
        canViewPostgresLab: false,
      },
      OPERATIONS_ANALYST: {
        canAddPortfolioItems: false,
        canEditPortfolio: false,
        canDeletePortfolioItems: false,
        canRebalancePortfolio: false,
        canManageAssetStatus: false,
        canInspectJsonbMetadata: true,
        canManageInvoices: true,
        canReconcileFeeds: true,
        canViewPostgresLab: false,
      },
      RESTRICTED: {
        canAddPortfolioItems: false,
        canEditPortfolio: false,
        canDeletePortfolioItems: false,
        canRebalancePortfolio: false,
        canManageAssetStatus: false,
        canInspectJsonbMetadata: false,
        canManageInvoices: false,
        canReconcileFeeds: false,
        canViewPostgresLab: false,
      },
    };

    const targetRights = presets[presetName];
    if (!targetRights) return;

    set((state) => ({
      members: state.members.map((m) =>
        m.id === memberId ? { ...m, rights: { ...targetRights } } : m
      ),
    }));
    get().addToast('success', 'Permission Template Applied', `Assigned ${presetName.replace(/_/g, ' ')} template.`);
  },

  batchUpdateAllMembersRight: (rightKey, value) => {
    set((state) => ({
      members: state.members.map((m) => ({
        ...m,
        rights: {
          ...m.rights,
          [rightKey]: value,
        },
      })),
    }));
    get().addToast('info', 'Batch Update Applied', `Set ${String(rightKey)} to ${value ? 'GRANTED' : 'REVOKED'} for all members.`);
  },

  // Client Scoping Selectors (Client sees ONLY their own items; Member & Admin see all)
  getVisibleLedgerEntries: () => {
    const { userRole, activeClientId, ledgerEntries, clients } = get();
    if (userRole === 'CLIENT') {
      const activeClient = clients.find((c) => c.id === activeClientId);
      return ledgerEntries.filter(
        (e) =>
          e.clientId === activeClientId ||
          (activeClient && e.clientName === activeClient.name) ||
          e.accountName.toLowerCase().includes('cash') // general cash flow
      );
    }
    return ledgerEntries;
  },

  getVisibleInvoices: () => {
    const { userRole, activeClientId, invoices, clients } = get();
    if (userRole === 'CLIENT') {
      const activeClient = clients.find((c) => c.id === activeClientId);
      return invoices.filter(
        (inv) =>
          inv.clientId === activeClientId ||
          (activeClient && inv.clientName.toLowerCase().includes(activeClient.name.toLowerCase()))
      );
    }
    return invoices;
  },

  getVisiblePortfolioItems: () => {
    const { userRole, activeClientId, portfolioItems } = get();
    if (userRole === 'CLIENT') {
      return portfolioItems.filter((p) => p.clientId === activeClientId);
    }
    return portfolioItems;
  },

  // JSONB Inspector Modal
  openJsonbInspector: (title, data) => {
    set({ inspectingJsonb: { isOpen: true, title, data } });
  },

  closeJsonbInspector: () => {
    set({ inspectingJsonb: null });
  },

  addToast: (type, title, message) => {
    const id = `toast-${Date.now()}-${Math.random()}`;
    set((state) => ({
      toasts: [...state.toasts, { id, type, title, message, timestamp: Date.now() }],
    }));
    setTimeout(() => {
      get().removeToast(id);
    }, 4500);
  },

  removeToast: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }));
  },

  getBalances: () => {
    const { ledgerEntries } = get();
    let totalDebits = 0;
    let totalCredits = 0;

    ledgerEntries.forEach((entry) => {
      if (entry.entryType === 'DEBIT') {
        totalDebits += entry.amount;
      } else {
        totalCredits += entry.amount;
      }
    });

    const difference = Math.abs(totalDebits - totalCredits);
    return {
      totalDebits,
      totalCredits,
      isBalanced: difference < 0.01,
      difference,
    };
  },

  formatCurrencyAmount: (amount: number) => {
    const { currency } = get();
    const config = CURRENCY_RATES[currency];
    const converted = amount * config.rate;

    if (currency === 'JPY') {
      return `${config.symbol}${Math.round(converted).toLocaleString('ja-JP')}`;
    }

    return `${config.symbol}${converted.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  },
}));
