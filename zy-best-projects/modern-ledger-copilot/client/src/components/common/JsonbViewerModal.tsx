import React, { useState } from 'react';
import { useLedgerStore } from '../../store/useLedgerStore';
import { X, Copy, Check, Database, Sparkles, Tag, ShieldCheck } from 'lucide-react';

export const JsonbViewerModal: React.FC = () => {
  const { inspectingJsonb, closeJsonbInspector, addToast } = useLedgerStore();
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'formatted' | 'raw'>('formatted');

  if (!inspectingJsonb || !inspectingJsonb.isOpen) {
    return null;
  }

  const { title, data } = inspectingJsonb;
  const jsonString = JSON.stringify(data, null, 2);

  const handleCopy = () => {
    navigator.clipboard.writeText(jsonString);
    setCopied(true);
    addToast('info', 'JSONB Copied', 'Payload copied to clipboard.');
    setTimeout(() => setCopied(false), 2000);
  };

  const metadata = data as Record<string, any>;
  const department = metadata.department;
  const costCenter = metadata.cost_center;
  const aiCopilot = metadata.ai_copilot;
  const auditTrail = metadata.audit_trail;
  const lineItems = metadata.line_items as Array<any> | undefined;
  const tags = metadata.custom_tags as string[] | undefined;

  return (
    <div 
      id="jsonb-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeJsonbInspector();
      }}
    >
      <div 
        id="jsonb-modal-dialog"
        className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden text-slate-900"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-md bg-indigo-50 text-indigo-600 border border-indigo-200/60">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-slate-900 font-headline">
                  PostgreSQL JSONB Metadata Inspector
                </h3>
                <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                  jsonb_path_ops
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate max-w-md">{title}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              id="copy-jsonb-btn"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-medium bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 transition-colors shadow-xs"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
              {copied ? 'Copied' : 'Copy JSON'}
            </button>
            <button
              id="close-jsonb-btn"
              onClick={closeJsonbInspector}
              className="p-1.5 rounded-[6px] text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab switch */}
        <div className="flex items-center gap-4 px-6 border-b border-slate-200 bg-white text-xs font-medium">
          <button
            onClick={() => setActiveTab('formatted')}
            className={`py-3 border-b-2 transition-colors ${
              activeTab === 'formatted'
                ? 'border-indigo-600 text-indigo-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Structured Dimensions &amp; Tags
          </button>
          <button
            onClick={() => setActiveTab('raw')}
            className={`py-3 border-b-2 transition-colors font-mono ${
              activeTab === 'raw'
                ? 'border-indigo-600 text-indigo-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Raw PostgreSQL JSONB Payload
          </button>
        </div>

        {/* Body content */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50 space-y-4">
          {activeTab === 'formatted' ? (
            <div className="space-y-4">
              {/* Primary Dimensions Grid */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs">
                  <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium block">
                    Department
                  </span>
                  <span className="text-sm font-semibold text-slate-800">
                    {department || 'Unspecified'}
                  </span>
                </div>
                <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs">
                  <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium block">
                    Cost Center
                  </span>
                  <span className="text-sm font-mono font-medium text-slate-800">
                    {costCenter || 'N/A'}
                  </span>
                </div>
                <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs">
                  <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium block">
                    Tax Nexus
                  </span>
                  <span className="text-sm font-medium text-slate-800">
                    {metadata.tax_nexus || 'Standard'}
                  </span>
                </div>
              </div>

              {/* AI Copilot & Audit Trail Cards */}
              {aiCopilot && (
                <div className="p-4 rounded-lg bg-indigo-50/70 border border-indigo-200/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-indigo-900 font-semibold text-sm">
                      <Sparkles className="w-4 h-4 text-indigo-600" />
                      <span>AI Copilot Analysis</span>
                    </div>
                    <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 font-medium">
                      {(aiCopilot.confidence * 100).toFixed(1)}% Match Confidence
                    </span>
                  </div>
                  <p className="text-xs text-indigo-800">
                    Categorized as <strong className="font-semibold">{aiCopilot.suggested_category}</strong> with automated reconciliation invariant checks.
                  </p>
                </div>
              )}

              {auditTrail && (
                <div className="p-3.5 rounded-lg bg-white border border-slate-200 space-y-1.5 shadow-2xs">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Immutable Audit Snapshot</span>
                  </div>
                  <div className="text-xs text-slate-600 grid grid-cols-2 gap-2">
                    <div>Approved By: <span className="font-mono text-slate-800">{auditTrail.approved_by || 'Auto-rule'}</span></div>
                    {auditTrail.ip_address && <div>IP Origin: <span className="font-mono text-slate-800">{auditTrail.ip_address}</span></div>}
                  </div>
                </div>
              )}

              {/* Line Items if available */}
              {lineItems && lineItems.length > 0 && (
                <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                    Embedded JSONB Line Items ({lineItems.length})
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    {lineItems.map((item, idx) => (
                      <div key={idx} className="p-3 flex items-center justify-between">
                        <div>
                          <div className="font-medium text-slate-800">{item.description}</div>
                          {item.sku && <div className="text-[11px] font-mono text-slate-400">SKU: {item.sku}</div>}
                        </div>
                        <div className="text-right">
                          <div className="font-medium font-mono text-slate-900 tabular-nums">
                            ${Number(item.total).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {item.quantity} × ${Number(item.unit_price).toFixed(2)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Custom Tags */}
              {tags && tags.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center gap-1 text-xs text-slate-400">
                    <Tag className="w-3 h-3" />
                    <span>JSONB Tags:</span>
                  </div>
                  {tags.map((tag, i) => (
                    <span key={i} className="text-xs font-mono px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-700">
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="relative">
              <pre className="p-4 rounded-lg bg-slate-900 text-indigo-200 font-mono text-xs overflow-x-auto leading-relaxed border border-slate-800">
                <code>{jsonString}</code>
              </pre>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-white flex items-center justify-between text-xs text-slate-500">
          <span className="font-mono text-[11px]">
            PostgreSQL: SELECT metadata-&gt;&gt;'department' FROM ledger_entries;
          </span>
          <button
            onClick={closeJsonbInspector}
            className="px-4 py-1.5 rounded-[6px] text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
