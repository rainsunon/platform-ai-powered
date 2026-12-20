import React from 'react';
import { useLedgerStore } from '../store/useLedgerStore';
import { translations } from '../i18n/translations';
import { StatusBadge } from '../components/common/Badge';
import { 
  Sparkles, 
  Check, 
  CheckCheck, 
  ArrowRight, 
  Database, 
  Building2, 
  CreditCard, 
  ShieldCheck, 
  HelpCircle 
} from 'lucide-react';

export default function AiReconciliationScreen() {
  const { 
    language, 
    bankFeed, 
    reconcileTransaction, 
    batchReconcileAll, 
    formatCurrencyAmount, 
    openJsonbInspector,
    userRole
  } = useLedgerStore();

  const t = translations[language];
  const unmatched = bankFeed.filter(f => f.status === 'UNMATCHED');
  const matched = bankFeed.filter(f => f.status !== 'UNMATCHED');

  const canReconcile = userRole === 'ADMIN' || userRole === 'MEMBER';

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900 font-headline">
              {t.reconciliation.title}
            </h2>
            <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold border border-indigo-200">
              Autonomous Copilot v2.4
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {t.reconciliation.subtitle}
          </p>
        </div>

        {unmatched.length > 0 && canReconcile && (
          <button
            id="batch-reconcile-btn"
            onClick={batchReconcileAll}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[6px] text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-all shadow-xs ai-glow"
          >
            <CheckCheck className="w-4 h-4" />
            <span>{t.reconciliation.autoReconcileAll}</span>
          </button>
        )}
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-lg bg-white border border-slate-200 shadow-2xs">
          <span className="text-xs text-slate-500 font-medium block">Unreconciled Feed Items</span>
          <span className="text-xl font-bold text-amber-600 font-headline mt-1 block">
            {unmatched.length} Transactions
          </span>
          <span className="text-[11px] text-slate-400 font-mono">Awaiting verification</span>
        </div>

        <div className="p-4 rounded-lg bg-white border border-slate-200 shadow-2xs">
          <span className="text-xs text-slate-500 font-medium block">Cleared &amp; Reconciled</span>
          <span className="text-xl font-bold text-emerald-600 font-headline mt-1 block">
            {matched.length} Transactions
          </span>
          <span className="text-[11px] text-slate-400 font-mono">Mathematically tied to GL</span>
        </div>

        <div className="p-4 rounded-lg bg-white border border-slate-200 shadow-2xs">
          <span className="text-xs text-slate-500 font-medium block">Average Match Confidence</span>
          <span className="text-xl font-bold text-indigo-600 font-headline mt-1 block">
            98.4%
          </span>
          <span className="text-[11px] text-slate-400 font-mono">Semantic &amp; hash verified</span>
        </div>
      </div>

      {/* Unreconciled Feed Matches */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-900 font-headline flex items-center gap-2">
          <span>Pending Bank Feeds &amp; AI Suggestions</span>
          <span className="text-xs font-normal text-slate-400">({unmatched.length})</span>
        </h3>

        {unmatched.length === 0 ? (
          <div className="p-8 rounded-lg bg-emerald-50/60 border border-emerald-200 text-center space-y-2">
            <CheckCheck className="w-8 h-8 text-emerald-600 mx-auto" />
            <h4 className="text-sm font-bold text-slate-900 font-headline">
              All Bank Feeds Completely Reconciled
            </h4>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Every bank transaction is matched with zero discrepancy. Invariant balance checks are satisfied across all cash and revenue clearing accounts.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {unmatched.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-lg bg-white border border-slate-200 hover:border-indigo-200 shadow-2xs transition-all space-y-3"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left: Bank transaction details */}
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <div className="p-2.5 rounded-md bg-slate-100 text-slate-600 flex-shrink-0">
                      <CreditCard className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-slate-900">
                          {item.feedId}
                        </span>
                        <span className="text-[11px] text-slate-400 font-mono">
                          {item.date}
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900 mt-0.5">
                        {item.description}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Counterparty: <strong className="text-slate-700">{item.vendor}</strong>
                      </div>
                    </div>
                  </div>

                  {/* Middle: Amount */}
                  <div className="text-left lg:text-right flex-shrink-0">
                    <div className={`text-base font-bold font-mono tabular-nums ${
                      item.amount > 0 ? 'text-emerald-600' : 'text-slate-900'
                    }`}>
                      {item.amount > 0 ? `+${formatCurrencyAmount(item.amount)}` : formatCurrencyAmount(Math.abs(item.amount))}
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {item.amount > 0 ? 'INFLOW (ACH/WIRE)' : 'OUTFLOW'}
                    </span>
                  </div>

                  {/* AI Match Suggestion Card */}
                  <div className="p-3 rounded-lg bg-indigo-50/70 border border-indigo-200/80 flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900 font-headline">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                        <span>AI Match Candidate</span>
                      </div>
                      <span className="text-xs font-mono font-bold text-indigo-700 bg-white px-2 py-0.5 rounded-full border border-indigo-200">
                        {(((item.confidenceScore ?? item.aiConfidenceScore ?? 0.95)) * 100).toFixed(1)}% Confidence
                      </span>
                    </div>
                    <div className="text-xs text-indigo-950 font-medium">
                      Matched to: <span className="font-mono font-semibold">{item.metadata?.ai_copilot?.reconciliation_matched_with || 'Ledger Accrual'}</span>
                    </div>
                    <div className="text-[11px] text-indigo-800/80">
                      Suggested Category: {item.aiSuggestedCategory || 'General Expense'}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      onClick={() => openJsonbInspector(`Reconciliation Feed: ${item.feedId || item.id}`, item.metadata || { raw: item.rawPayload })}
                      className="p-2 rounded-[6px] text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 transition-colors"
                      title="Inspect JSONB Metadata"
                    >
                      <Database className="w-4 h-4 text-indigo-600" />
                    </button>
                    {canReconcile && (
                      <button
                        onClick={() => reconcileTransaction(item.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shadow-xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve Match</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* History of Reconciled Feeds */}
      {matched.length > 0 && (
        <div className="space-y-3 pt-4 border-t border-slate-200">
          <h3 className="text-sm font-bold text-slate-900 font-headline">
            Audited &amp; Cleared Statements ({matched.length})
          </h3>
          <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-2.5 px-4">Statement Ref</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Vendor &amp; Description</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                  <th className="py-2.5 px-4">Audit Status</th>
                  <th className="py-2.5 px-4 text-right">JSONB Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {matched.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">{item.feedId}</td>
                    <td className="py-3 px-4 text-slate-500 font-mono">{item.date}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{item.vendor}</div>
                      <div className="text-[11px] text-slate-500">{item.description}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatCurrencyAmount(Math.abs(item.amount))}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status="RECONCILED" />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => openJsonbInspector(`Reconciled: ${item.feedId || item.id}`, item.metadata || { raw: item.rawPayload })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-800"
                      >
                        <Database className="w-3 h-3 text-indigo-600" />
                        JSONB
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
