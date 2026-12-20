import React, { useState } from 'react';
import { useLedgerStore } from '../store/useLedgerStore';
import { translations } from '../i18n/translations';
import { StatusBadge } from '../components/common/Badge';
import { AccountCategory, EntryType, LedgerEntry, LedgerStatus } from '../types';
import { 
  Plus, 
  Search, 
  Filter, 
  Database, 
  CheckCircle2, 
  AlertCircle, 
  Download, 
  X,
  FileSpreadsheet,
  Edit3,
  Trash2,
  Copy,
  Shield,
  Check,
  Building2,
  UserCheck
} from 'lucide-react';

export default function GeneralLedgerScreen() {
  const { 
    language, 
    addLedgerEntry, 
    editLedgerEntry,
    deleteLedgerEntry,
    duplicateLedgerEntry,
    changeLedgerEntryStatus,
    openJsonbInspector, 
    formatCurrencyAmount,
    getBalances,
    userRole,
    activeClientId,
    clients,
    getVisibleLedgerEntries
  } = useLedgerStore();

  const t = translations[language];
  const { totalDebits, totalCredits, isBalanced, difference } = getBalances();

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // New Journal Entry Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [entryNumber, setEntryNumber] = useState(`JE-2026-${Math.floor(1000 + Math.random() * 9000)}`);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState<number>(5000);
  const [department, setDepartment] = useState('Engineering & Infrastructure');
  const [costCenter, setCostCenter] = useState('CC-ENG-01');
  const [customTags, setCustomTags] = useState('cloud_capex, hardware');

  // Debit & Credit accounts for posting
  const [debitAccount, setDebitAccount] = useState('1010-00 Operating Cash SVB (ASSETS)');
  const [creditAccount, setCreditAccount] = useState('4010-00 Earned SaaS Revenue (REVENUE)');

  // Edit Entry Modal State
  const [editingEntry, setEditingEntry] = useState<LedgerEntry | null>(null);
  const [editFormData, setEditFormData] = useState({
    description: '',
    amount: 0,
    department: '',
    costCenter: '',
    status: 'CLEARED' as LedgerStatus,
  });

  const activeClient = clients.find((c) => c.id === activeClientId) || clients[0];
  const canPostEntries = userRole === 'ADMIN' || userRole === 'MEMBER';
  const canDeleteEntries = userRole === 'ADMIN';
  const canEditEntries = userRole === 'ADMIN' || userRole === 'MEMBER';

  // Enforce role visibility (client only sees their own transactions or general flows)
  const visibleEntries = getVisibleLedgerEntries();

  const filteredEntries = visibleEntries.filter((entry) => {
    const matchesSearch = 
      entry.entryNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      entry.accountName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      entry.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (entry.metadata.department && entry.metadata.department.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesCategory = categoryFilter === 'ALL' || entry.accountCategory === categoryFilter;

    return matchesSearch && matchesCategory;
  });

  const handlePostEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description || amount <= 0) return;

    const tagsArray = customTags.split(',').map(s => s.trim()).filter(Boolean);

    // Build Debit
    const debit = {
      entryNumber,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      accountNumber: debitAccount.split(' ')[0],
      accountName: debitAccount.substring(debitAccount.indexOf(' ') + 1),
      accountCategory: 'ASSETS' as AccountCategory,
      description,
      entryType: 'DEBIT' as EntryType,
      amount: Number(amount),
      currency: 'USD' as const,
      status: 'CLEARED' as const,
      metadata: {
        department,
        cost_center: costCenter,
        custom_tags: tagsArray,
        audit_trail: {
          approved_by: `${userRole.toLowerCase()}_session`,
          risk_score: 0.01,
        },
        ai_copilot: {
          confidence: 0.99,
          suggested_category: 'Direct Operational Posting',
        },
      },
    };

    // Build Credit
    const credit = {
      entryNumber,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      accountNumber: creditAccount.split(' ')[0],
      accountName: creditAccount.substring(creditAccount.indexOf(' ') + 1),
      accountCategory: 'REVENUE' as AccountCategory,
      description,
      entryType: 'CREDIT' as EntryType,
      amount: Number(amount),
      currency: 'USD' as const,
      status: 'CLEARED' as const,
      metadata: {
        department,
        cost_center: costCenter,
        custom_tags: tagsArray,
        audit_trail: {
          approved_by: `${userRole.toLowerCase()}_session`,
          risk_score: 0.01,
        },
      },
    };

    addLedgerEntry(debit, credit);

    // Reset Form
    setIsModalOpen(false);
    setDescription('');
    setAmount(5000);
    setEntryNumber(`JE-2026-${Math.floor(1000 + Math.random() * 9000)}`);
  };

  const handleOpenEdit = (entry: LedgerEntry) => {
    setEditingEntry(entry);
    setEditFormData({
      description: entry.description,
      amount: entry.amount,
      department: (entry.metadata.department as string) || '',
      costCenter: (entry.metadata.cost_center as string) || '',
      status: entry.status,
    });
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;

    editLedgerEntry(editingEntry.id, {
      description: editFormData.description,
      amount: Number(editFormData.amount),
      status: editFormData.status,
      metadata: {
        ...editingEntry.metadata,
        department: editFormData.department,
        cost_center: editFormData.costCenter,
        audit_trail: {
          ...editingEntry.metadata.audit_trail,
          last_modified_by: `${userRole.toLowerCase()}_user`,
          modified_at: new Date().toISOString(),
        },
      },
    });

    setEditingEntry(null);
  };

  return (
    <div className="space-y-6">
      {/* Role Banner / Context */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <div className={`p-1.5 rounded-md ${
            userRole === 'ADMIN' ? 'bg-amber-100 text-amber-900' : userRole === 'MEMBER' ? 'bg-indigo-100 text-indigo-900' : 'bg-emerald-100 text-emerald-900'
          }`}>
            {userRole === 'ADMIN' && <Shield className="w-4 h-4" />}
            {userRole === 'MEMBER' && <UserCheck className="w-4 h-4" />}
            {userRole === 'CLIENT' && <Building2 className="w-4 h-4" />}
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-800 flex items-center gap-2">
              <span>Current Role: {userRole}</span>
              {userRole === 'CLIENT' && (
                <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded font-mono">
                  {activeClient.name} (Scoped Records)
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              {userRole === 'ADMIN' && 'Full administrator rights: Post entries, edit records, change status, and delete transactions.'}
              {userRole === 'MEMBER' && 'Member rights: Post and edit journal entries on behalf of accounting operations.'}
              {userRole === 'CLIENT' && 'Client isolation active: Only account-specific cash flows and invoices are visible.'}
            </p>
          </div>
        </div>

        {canPostEntries && (
          <button
            id="post-journal-entry-btn"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t.ledger.newEntry}</span>
          </button>
        )}
      </div>

      {/* Trial Balance Audit Banner */}
      <div
        className={`p-4 rounded-lg border transition-all ${
          isBalanced
            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
            : 'bg-rose-50 border-rose-200 text-rose-900'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {isBalanced ? (
              <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center flex-shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            ) : (
              <div className="w-8 h-8 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center flex-shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
            )}
            <div>
              <div className="text-xs font-bold uppercase tracking-wider font-mono">
                {isBalanced ? 'Double-Entry Equilibrium Achieved' : 'Out-of-Balance Warning'}
              </div>
              <div className="text-sm font-semibold mt-0.5">
                {isBalanced
                  ? 'General Ledger books are strictly balanced (Debits = Credits)'
                  : `Discrepancy detected: ${formatCurrencyAmount(difference)}`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono font-medium">
            <div>
              <span className="text-slate-500 block text-[10px]">TOTAL DEBITS</span>
              <span className="font-bold text-slate-900">{formatCurrencyAmount(totalDebits)}</span>
            </div>
            <div className="text-slate-300">|</div>
            <div>
              <span className="text-slate-500 block text-[10px]">TOTAL CREDITS</span>
              <span className="font-bold text-slate-900">{formatCurrencyAmount(totalCredits)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search entry #, account, department, memo..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 rounded-[6px] border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-500 bg-white"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter entries by category"
            className="px-3 py-1.5 rounded-[6px] border border-slate-200 text-xs bg-white text-slate-700 font-medium focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Categories</option>
            <option value="ASSETS">Assets</option>
            <option value="LIABILITIES">Liabilities</option>
            <option value="EQUITY">Equity</option>
            <option value="REVENUE">Revenue</option>
            <option value="EXPENSES">Expenses</option>
          </select>
          <span className="text-xs text-slate-400 font-mono whitespace-nowrap">
            {filteredEntries.length} entries
          </span>
        </div>
      </div>

      {/* Ledger Table with Enhanced Action Column */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-2.5 px-3">{t.ledger.entryNumber}</th>
                <th className="py-2.5 px-3">Date &amp; Time</th>
                <th className="py-2.5 px-3">{t.ledger.account}</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">{t.ledger.type}</th>
                <th className="py-2.5 px-3 text-right">{t.ledger.debit}</th>
                <th className="py-2.5 px-3 text-right">{t.ledger.credit}</th>
                <th className="py-2.5 px-3">{t.ledger.status}</th>
                <th className="py-2.5 px-3">{t.ledger.jsonbMeta}</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredEntries.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                    {entry.entryNumber}
                  </td>
                  <td className="py-3 px-3 text-slate-500 text-[11px] whitespace-nowrap font-mono">
                    {entry.timestamp}
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-semibold text-slate-900">{entry.accountName}</div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      Acct #{entry.accountNumber} · {entry.description}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {entry.accountCategory}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold ${
                        entry.entryType === 'DEBIT'
                          ? 'bg-blue-50 text-blue-700 border border-blue-200'
                          : 'bg-purple-50 text-purple-700 border border-purple-200'
                      }`}
                    >
                      {entry.entryType}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    {entry.entryType === 'DEBIT' ? formatCurrencyAmount(entry.amount) : '—'}
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    {entry.entryType === 'CREDIT' ? formatCurrencyAmount(entry.amount) : '—'}
                  </td>
                  <td className="py-3 px-3">
                    <StatusBadge status={entry.status} />
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-1.5 flex-wrap max-w-xs">
                      {entry.metadata.department && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium">
                          {entry.metadata.department}
                        </span>
                      )}
                      {entry.metadata.cost_center && (
                        <span className="text-[10px] font-mono px-1 py-0.5 rounded bg-slate-100 text-slate-600">
                          {entry.metadata.cost_center}
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Expanded Action Column: Edit, Delete, Duplicate, Status, JSONB */}
                  <td className="py-3 px-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {/* Quick Status Selector */}
                      <select
                        value={entry.status}
                        disabled={!canEditEntries}
                        onChange={(e) => changeLedgerEntryStatus(entry.id, e.target.value as LedgerStatus)}
                        className="text-[10px] font-semibold py-0.5 px-1.5 rounded border border-slate-200 bg-white text-slate-700"
                        title="Change Entry Status"
                      >
                        <option value="CLEARED">CLEARED</option>
                        <option value="PENDING">PENDING</option>
                        <option value="RECONCILED">RECONCILED</option>
                        <option value="DRAFT">DRAFT</option>
                      </select>

                      {/* Edit Button */}
                      <button
                        onClick={() => handleOpenEdit(entry)}
                        disabled={!canEditEntries}
                        title="Edit Entry"
                        className={`p-1.5 rounded transition-colors ${
                          canEditEntries
                            ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer'
                            : 'text-slate-300 cursor-not-allowed'
                        }`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      {/* Duplicate Button */}
                      <button
                        onClick={() => duplicateLedgerEntry(entry.id)}
                        disabled={!canPostEntries}
                        title="Duplicate Entry"
                        className={`p-1.5 rounded transition-colors ${
                          canPostEntries
                            ? 'text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer'
                            : 'text-slate-300 cursor-not-allowed'
                        }`}
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>

                      {/* Delete Button */}
                      <button
                        onClick={() => deleteLedgerEntry(entry.id)}
                        disabled={!canDeleteEntries}
                        title={canDeleteEntries ? "Delete Entry" : "Admin rights required to delete"}
                        className={`p-1.5 rounded transition-colors ${
                          canDeleteEntries
                            ? 'text-rose-600 hover:text-rose-700 hover:bg-rose-50 cursor-pointer'
                            : 'text-slate-300 cursor-not-allowed'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      {/* Inspect JSONB Button */}
                      <button
                        onClick={() => openJsonbInspector(`${entry.entryNumber} (${entry.entryType})`, entry.metadata)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] text-[10px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors shadow-2xs"
                      >
                        <Database className="w-3 h-3 text-indigo-600" />
                        JSONB
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Journal Entry Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900 font-headline">
                  Post Balanced Journal Entry
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePostEntry} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Entry Number
                  </label>
                  <input
                    type="text"
                    required
                    value={entryNumber}
                    onChange={(e) => setEntryNumber(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-[6px] border border-slate-200 text-xs font-mono font-bold text-slate-900 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Amount ($ USD)
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    className="w-full px-3 py-1.5 rounded-[6px] border border-slate-200 text-xs font-mono font-bold text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description / Memo
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. AWS Multi-Region GPU Cluster Allocation"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-[6px] border border-slate-200 text-xs text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-blue-700 mb-1">
                    Debit Account (+)
                  </label>
                  <select
                    value={debitAccount}
                    onChange={(e) => setDebitAccount(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-[6px] border border-slate-200 text-xs bg-white text-slate-800"
                  >
                    <option value="1010-00 Operating Cash SVB (ASSETS)">1010-00 Operating Cash SVB (ASSETS)</option>
                    <option value="1050-00 Treasury Yield Fund (ASSETS)">1050-00 Treasury Yield Fund (ASSETS)</option>
                    <option value="5010-00 Cloud Compute & Infrastructure (EXPENSES)">5010-00 Cloud Compute &amp; Infra (EXPENSES)</option>
                    <option value="1200-00 Accounts Receivable (ASSETS)">1200-00 Accounts Receivable (ASSETS)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-purple-700 mb-1">
                    Credit Account (-)
                  </label>
                  <select
                    value={creditAccount}
                    onChange={(e) => setCreditAccount(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-[6px] border border-slate-200 text-xs bg-white text-slate-800"
                  >
                    <option value="4010-00 Earned SaaS Revenue (REVENUE)">4010-00 Earned SaaS Revenue (REVENUE)</option>
                    <option value="2010-00 Accounts Payable Trade (LIABILITIES)">2010-00 Accounts Payable Trade (LIABILITIES)</option>
                    <option value="1010-00 Operating Cash SVB (ASSETS)">1010-00 Operating Cash SVB (ASSETS)</option>
                    <option value="3010-00 Retained Earnings (EQUITY)">3010-00 Retained Earnings (EQUITY)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Department (JSONB)
                  </label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-[6px] border border-slate-200 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cost Center (JSONB)
                  </label>
                  <input
                    type="text"
                    value={costCenter}
                    onChange={(e) => setCostCenter(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-[6px] border border-slate-200 text-xs font-mono text-slate-900"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-[6px] border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-[6px] bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors"
                >
                  Post Balanced Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Journal Entry Modal */}
      {editingEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900 font-headline">
                  Edit Entry: {editingEntry.entryNumber}
                </h3>
              </div>
              <button
                onClick={() => setEditingEntry(null)}
                className="p-1 rounded text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description / Memo</label>
                <input
                  type="text"
                  required
                  value={editFormData.description}
                  onChange={(e) => setEditFormData({ ...editFormData, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={editFormData.amount}
                    onChange={(e) => setEditFormData({ ...editFormData, amount: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={editFormData.status}
                    onChange={(e) => setEditFormData({ ...editFormData, status: e.target.value as LedgerStatus })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                  >
                    <option value="CLEARED">CLEARED</option>
                    <option value="PENDING">PENDING</option>
                    <option value="RECONCILED">RECONCILED</option>
                    <option value="DRAFT">DRAFT</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Department</label>
                  <input
                    type="text"
                    value={editFormData.department}
                    onChange={(e) => setEditFormData({ ...editFormData, department: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Cost Center</label>
                  <input
                    type="text"
                    value={editFormData.costCenter}
                    onChange={(e) => setEditFormData({ ...editFormData, costCenter: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-medium hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
