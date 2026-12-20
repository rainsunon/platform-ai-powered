import React from 'react';
import { useLedgerStore } from '../store/useLedgerStore';
import { translations } from '../i18n/translations';
import { StatusBadge } from '../components/common/Badge';
import { 
  TrendingUp, 
  TrendingDown, 
  DollarSign, 
  Calendar, 
  Sparkles, 
  ArrowUpRight, 
  ArrowDownRight, 
  Database, 
  ShieldCheck, 
  Check, 
  Layers, 
  ArrowRight
} from 'lucide-react';

export default function DashboardScreen() {
  const { 
    language, 
    ledgerEntries, 
    aiInsights, 
    formatCurrencyAmount, 
    openJsonbInspector,
    batchReconcileAll,
    setCurrentScreen
  } = useLedgerStore();

  const t = translations[language];

  // Calculated metrics
  const cashBalance = 2845920.00;
  const netMonthlyBurn = 84200.00;
  const annualRunRate = 4120500.00;
  const runwayMonths = 33.8;

  const recentEntries = ledgerEntries.slice(0, 6);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Top Banner / AI Copilot Alert Ribbon */}
      <div className="p-4 rounded-lg bg-gradient-to-r from-indigo-50 via-indigo-50/70 to-slate-50 border border-indigo-200/80 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-full bg-indigo-600 text-white shadow-xs">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 font-headline">
                Copilot Reconciliation Invariant
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 font-semibold">
                Confidence 98.4%
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              {t.overview.copilotAlert}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto">
          <button
            id="dash-quick-reconcile-btn"
            onClick={batchReconcileAll}
            className="flex-1 md:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[6px] text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-all shadow-xs ai-glow"
          >
            <Check className="w-3.5 h-3.5" />
            {t.overview.quickReconcile}
          </button>
          <button
            onClick={() => setCurrentScreen('reconciliation')}
            className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-[6px] text-xs font-medium text-indigo-700 bg-indigo-100 hover:bg-indigo-200 transition-colors"
          >
            Review Feeds
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* 4 Key Institutional Financial Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Operating Cash Balance */}
        <div className="p-5 rounded-lg bg-white border border-slate-200 shadow-2xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {t.overview.cashBalance}
            </span>
            <span className="inline-flex items-center text-[11px] font-medium font-mono text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
              <TrendingUp className="w-3 h-3 mr-0.5" />
              +14.2% MoM
            </span>
          </div>
          <div className="text-2xl font-bold text-slate-900 font-headline mt-2 tabular-nums">
            {formatCurrencyAmount(cashBalance)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 font-mono">
            SVB &amp; Chase Operating Clearing
          </div>
        </div>

        {/* Metric 2: Net Monthly Burn */}
        <div className="p-5 rounded-lg bg-white border border-slate-200 shadow-2xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {t.overview.monthlyBurn}
            </span>
            <span className="inline-flex items-center text-[11px] font-medium font-mono text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
              <TrendingDown className="w-3 h-3 mr-0.5" />
              -8.1% Reduced
            </span>
          </div>
          <div className="text-2xl font-bold text-slate-900 font-headline mt-2 tabular-nums">
            {formatCurrencyAmount(netMonthlyBurn)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 font-mono">
            Payroll + Infrastructure Net
          </div>
        </div>

        {/* Metric 3: ARR */}
        <div className="p-5 rounded-lg bg-white border border-slate-200 shadow-2xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {t.overview.annualRunRate}
            </span>
            <span className="inline-flex items-center text-[11px] font-medium font-mono text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
              <TrendingUp className="w-3 h-3 mr-0.5" />
              +22.4% YoY
            </span>
          </div>
          <div className="text-2xl font-bold text-slate-900 font-headline mt-2 tabular-nums">
            {formatCurrencyAmount(annualRunRate)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 font-mono">
            Contracted SaaS Subscriptions
          </div>
        </div>

        {/* Metric 4: Cash Runway */}
        <div className="p-5 rounded-lg bg-white border border-slate-200 shadow-2xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {t.overview.runwayMonths}
            </span>
            <span className="inline-flex items-center text-[11px] font-medium font-mono text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
              Safe Invariant
            </span>
          </div>
          <div className="text-2xl font-bold text-slate-900 font-headline mt-2 tabular-nums">
            {runwayMonths} <span className="text-sm font-normal text-slate-500">Months</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1 font-mono">
            Zero financing requirement date: 2029
          </div>
        </div>
      </div>

      {/* Cash Flow Forecast Chart + AI Intelligence Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Cash Flow Forecast Visualizer */}
        <div className="lg:col-span-2 p-5 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 font-headline">
                {t.overview.cashFlowForecast}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Monte Carlo liquidity projections generated with seasonal SaaS collections.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-900" />
                <span className="text-slate-600 font-medium">Actuals</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
                <span className="text-slate-600 font-medium">AI Forecast</span>
              </div>
            </div>
          </div>

          {/* SVG Cash Flow Timeline Chart */}
          <div className="w-full h-56 pt-2">
            <svg viewBox="0 0 600 200" className="w-full h-full overflow-visible">
              <defs>
                <linearGradient id="forecastGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366F1" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#6366F1" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="actualGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0F172A" stopOpacity="0.15" />
                  <stop offset="100%" stopColor="#0F172A" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Grid Lines */}
              <line x1="0" y1="40" x2="600" y2="40" stroke="#F1F5F9" strokeWidth="1" strokeDasharray="4" />
              <line x1="0" y1="90" x2="600" y2="90" stroke="#F1F5F9" strokeWidth="1" strokeDasharray="4" />
              <line x1="0" y1="140" x2="600" y2="140" stroke="#F1F5F9" strokeWidth="1" strokeDasharray="4" />
              <line x1="0" y1="180" x2="600" y2="180" stroke="#E2E8F0" strokeWidth="1" />

              {/* Today line divider */}
              <line x1="300" y1="20" x2="300" y2="180" stroke="#6366F1" strokeWidth="1.5" strokeDasharray="3 3" />
              <text x="305" y="32" fill="#6366F1" fontSize="10" fontFamily="JetBrains Mono" fontWeight="600">TODAY</text>

              {/* Shaded Forecast Area (Days 15 to 30) */}
              <path
                d="M 300 110 L 350 95 L 400 80 L 450 65 L 500 55 L 550 45 L 600 38 L 600 180 L 300 180 Z"
                fill="url(#forecastGradient)"
              />

              {/* Shaded Actuals Area (Days 0 to 15) */}
              <path
                d="M 0 140 L 50 135 L 100 120 L 150 130 L 200 115 L 250 125 L 300 110 L 300 180 L 0 180 Z"
                fill="url(#actualGradient)"
              />

              {/* Historical Line */}
              <path
                d="M 0 140 L 50 135 L 100 120 L 150 130 L 200 115 L 250 125 L 300 110"
                fill="none"
                stroke="#0F172A"
                strokeWidth="2.5"
                strokeLinecap="round"
              />

              {/* Projected Line */}
              <path
                d="M 300 110 L 350 95 L 400 80 L 450 65 L 500 55 L 550 45 L 600 38"
                fill="none"
                stroke="#6366F1"
                strokeWidth="2.5"
                strokeDasharray="4 2"
                strokeLinecap="round"
              />

              {/* Key Data Nodes */}
              <circle cx="300" cy="110" r="4.5" fill="#0F172A" stroke="#FFFFFF" strokeWidth="2" />
              <circle cx="450" cy="65" r="4" fill="#6366F1" stroke="#FFFFFF" strokeWidth="2" />
              <circle cx="600" cy="38" r="4" fill="#6366F1" stroke="#FFFFFF" strokeWidth="2" />

              {/* Axis labels */}
              <text x="5" y="195" fill="#94A3B8" fontSize="10" fontFamily="Inter">Sep 01</text>
              <text x="140" y="195" fill="#94A3B8" fontSize="10" fontFamily="Inter">Sep 10</text>
              <text x="290" y="195" fill="#6366F1" fontSize="10" fontFamily="Inter" fontWeight="bold">Sep 19 (Now)</text>
              <text x="440" y="195" fill="#94A3B8" fontSize="10" fontFamily="Inter">Sep 25</text>
              <text x="560" y="195" fill="#94A3B8" fontSize="10" fontFamily="Inter">Oct 01</text>
            </svg>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
            <span className="font-mono">Current Inflows: +$142,500.00</span>
            <span className="font-mono text-indigo-600 font-semibold">
              Projected End-of-Month Reserve: $2,988,420.00
            </span>
          </div>
        </div>

        {/* Right 1 Col: AI Strategic Copilot Insights */}
        <div className="p-5 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-bold text-slate-900 font-headline">
                Copilot Insights
              </h3>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
              3 Active Audits
            </span>
          </div>

          <div className="space-y-3">
            {aiInsights.map((insight) => (
              <div
                key={insight.id}
                className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/90 space-y-2 hover:bg-slate-100/70 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-xs font-semibold text-slate-800 leading-snug">
                    {insight.title}
                  </h4>
                  <span className="text-[10px] font-mono font-bold text-indigo-600 flex-shrink-0">
                    {(insight.confidence * 100).toFixed(0)}%
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {insight.description}
                </p>
                {insight.impactAmount && (
                  <div className="text-[11px] font-mono text-emerald-700 font-semibold">
                    Value Impact: {formatCurrencyAmount(insight.impactAmount)}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Verified General Ledger Recent Transactions with JSONB Tagging */}
      <div className="p-5 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 font-headline">
              {t.overview.recentActivity}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Entries posted to the double-entry journal with PostgreSQL JSONB dimensional attributes.
            </p>
          </div>
          <button
            onClick={() => setCurrentScreen('ledger')}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-950 font-semibold transition-colors"
          >
            <span>Full Ledger Sheet</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-semibold border-y border-slate-200 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-2.5 px-3">Entry #</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Account &amp; Description</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">JSONB Dimensions</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {recentEntries.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-3 font-mono font-medium text-slate-900">
                    {entry.entryNumber}
                  </td>
                  <td className="py-3 px-3 text-slate-500 text-[11px] whitespace-nowrap">
                    {entry.timestamp.split(' ')[0]}
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-semibold text-slate-900">{entry.accountName}</div>
                    <div className="text-[11px] text-slate-500 truncate max-w-xs">
                      {entry.description}
                    </div>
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
                    {formatCurrencyAmount(entry.amount)}
                  </td>
                  <td className="py-3 px-3">
                    <StatusBadge status={entry.status} />
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {entry.metadata.department && (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {entry.metadata.department}
                        </span>
                      )}
                      {entry.metadata.cost_center && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                          {entry.metadata.cost_center}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right">
                    <button
                      onClick={() => openJsonbInspector(`${entry.entryNumber} - ${entry.accountName}`, entry.metadata)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors"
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
    </div>
  );
}
