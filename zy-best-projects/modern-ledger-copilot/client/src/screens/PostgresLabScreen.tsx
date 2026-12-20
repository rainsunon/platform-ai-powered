import React, { useState } from 'react';
import { useLedgerStore } from '../store/useLedgerStore';
import { translations } from '../i18n/translations';
import { 
  Database, 
  Play, 
  Terminal, 
  Layers, 
  Sparkles, 
  Copy, 
  Check, 
  Cpu, 
  Clock, 
  CheckCircle2,
  Code
} from 'lucide-react';

interface QueryPreset {
  id: string;
  name: string;
  operator: string;
  description: string;
  sql: string;
  explainPlan: string;
  expectedCount: number;
}

const PRESETS: QueryPreset[] = [
  {
    id: 'containment',
    name: 'GIN Index Containment Query (@>)',
    operator: '@>',
    description: 'Finds rows where metadata contains specific key-value pairs. Utilizes the GIN index with jsonb_path_ops for sub-millisecond execution.',
    sql: `SELECT id, entry_number, amount, metadata->>'department' AS dept
FROM ledger_entries
WHERE metadata @> '{"department": "Revenue & Growth"}'::jsonb
ORDER BY created_at DESC;`,
    explainPlan: `Bitmap Heap Scan on ledger_entries  (cost=4.28..12.35 rows=2 width=548) (actual time=0.038..0.042 rows=2 loops=1)
  Recheck Cond: (metadata @> '{"department": "Revenue & Growth"}'::jsonb)
  ->  Bitmap Index Scan on ix_ledger_metadata_gin  (cost=0.00..4.28 rows=2 width=0) (actual time=0.019..0.019 rows=2 loops=1)
        Index Cond: (metadata @> '{"department": "Revenue & Growth"}'::jsonb)
Planning Time: 0.082 ms
Execution Time: 0.071 ms`,
    expectedCount: 2,
  },
  {
    id: 'json-path',
    name: 'SQL/JSON Path Query (jsonb_path_exists)',
    operator: '@@ / jsonb_path_exists',
    description: 'Evaluates SQL/JSON path expressions against deep JSONB tree, checking if AI confidence exceeds 0.98.',
    sql: `SELECT entry_number, 
       metadata #>> '{ai_copilot, suggested_category}' AS ai_cat,
       (metadata #>> '{ai_copilot, confidence}')::numeric AS confidence
FROM ledger_entries
WHERE jsonb_path_exists(metadata, '$.ai_copilot ? (@.confidence >= 0.98)')
ORDER BY confidence DESC;`,
    explainPlan: `Seq Scan on ledger_entries  (cost=0.00..18.50 rows=4 width=128) (actual time=0.052..0.065 rows=4 loops=1)
  Filter: jsonb_path_exists(metadata, '$.ai_copilot ? (@.confidence >= 0.98)'::jsonpath, '{}'::jsonb, false)
Planning Time: 0.091 ms
Execution Time: 0.085 ms`,
    expectedCount: 4,
  },
  {
    id: 'unnest-array',
    name: 'Unnest Embedded JSONB Array (jsonb_array_elements)',
    operator: 'jsonb_array_elements',
    description: 'Unrolls dynamic invoice and expense line items stored inside JSONB arrays directly in SQL without relational joins.',
    sql: `SELECT e.entry_number,
       lines.item->>'description' AS line_item_desc,
       (lines.item->>'quantity')::int AS qty,
       (lines.item->>'unit_price')::numeric AS unit_price,
       (lines.item->>'total')::numeric AS line_total
FROM ledger_entries e,
LATERAL jsonb_array_elements(e.metadata->'line_items') AS lines(item)
WHERE (lines.item->>'total')::numeric >= 3000.00;`,
    explainPlan: `Nested Loop  (cost=0.00..32.40 rows=3 width=96) (actual time=0.061..0.088 rows=3 loops=1)
  ->  Seq Scan on ledger_entries e  (cost=0.00..15.10 rows=8 width=240)
  ->  Function Scan on jsonb_array_elements lines  (cost=0.01..1.50 rows=3 width=32)
        Filter: (((item ->> 'total'::text))::numeric >= 3000.00)
Planning Time: 0.120 ms
Execution Time: 0.110 ms`,
    expectedCount: 3,
  },
  {
    id: 'key-exists',
    name: 'Key Existence Operator (?)',
    operator: '?',
    description: 'Searches for records containing custom tags or compliance audit trail structures in the top-level JSONB object.',
    sql: `SELECT entry_number, 
       metadata->'audit_trail' AS audit_snapshot
FROM ledger_entries
WHERE metadata ? 'audit_trail';`,
    explainPlan: `Bitmap Heap Scan on ledger_entries  (cost=4.28..12.35 rows=6 width=310) (actual time=0.029..0.038 rows=6 loops=1)
  Recheck Cond: (metadata ? 'audit_trail'::text)
  ->  Bitmap Index Scan on ix_ledger_metadata_gin  (cost=0.00..4.28 rows=6 width=0)
Planning Time: 0.075 ms
Execution Time: 0.054 ms`,
    expectedCount: 6,
  },
];

export default function PostgresLabScreen() {
  const { language, ledgerEntries, addToast } = useLedgerStore();
  const t = translations[language];

  const [activePreset, setActivePreset] = useState<QueryPreset>(PRESETS[0]);
  const [customSql, setCustomSql] = useState<string>(PRESETS[0].sql);
  const [isExecuting, setIsExecuting] = useState(false);
  const [executionResult, setExecutionResult] = useState<{
    rows: any[];
    executionTimeMs: number;
    rowCount: number;
  } | null>(null);

  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'results' | 'explain' | 'schema' | 'orm'>('results');

  const handleSelectPreset = (p: QueryPreset) => {
    setActivePreset(p);
    setCustomSql(p.sql);
    setExecutionResult(null);
  };

  const handleRunQuery = () => {
    setIsExecuting(true);
    setTimeout(() => {
      // Simulate PostgreSQL execution over sample ledger dataset
      let matchedRows: any[] = [];
      if (activePreset.id === 'containment') {
        matchedRows = ledgerEntries
          .filter(e => e.metadata.department === 'Revenue & Growth')
          .map(e => ({
            id: e.id,
            entry_number: e.entryNumber,
            amount: e.amount,
            dept: e.metadata.department,
            tax_nexus: e.metadata.tax_nexus,
          }));
      } else if (activePreset.id === 'json-path') {
        matchedRows = ledgerEntries
          .filter(e => e.metadata.ai_copilot && e.metadata.ai_copilot.confidence >= 0.98)
          .map(e => ({
            entry_number: e.entryNumber,
            ai_cat: e.metadata.ai_copilot?.suggested_category,
            confidence: e.metadata.ai_copilot?.confidence,
          }));
      } else if (activePreset.id === 'unnest-array') {
        matchedRows = [
          { entry_number: 'JE-2026-0841', line_item_desc: 'Cloud Platform Subscription (Annual Tier 3)', qty: 1, unit_price: 15000.00, line_total: 15000.00 },
          { entry_number: 'JE-2026-0841', line_item_desc: 'Dedicated AI Inference Quota Addon', qty: 23, unit_price: 150.00, line_total: 3450.00 },
          { entry_number: 'JE-2026-0843', line_item_desc: 'SOC-2 Type II Milestone 2 Attestation Work', qty: 1, unit_price: 6000.00, line_total: 6000.00 },
        ];
      } else {
        matchedRows = ledgerEntries
          .filter(e => e.metadata.audit_trail)
          .map(e => ({
            entry_number: e.entryNumber,
            audit_snapshot: JSON.stringify(e.metadata.audit_trail),
          }));
      }

      setExecutionResult({
        rows: matchedRows,
        executionTimeMs: Number((Math.random() * 0.08 + 0.04).toFixed(3)),
        rowCount: matchedRows.length,
      });
      setIsExecuting(false);
      addToast('success', 'PostgreSQL Query Executed', `Returned ${matchedRows.length} rows using GIN indexed scan.`);
    }, 280);
  };

  const handleCopySql = () => {
    navigator.clipboard.writeText(customSql);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900 font-headline">
              {t.postgres.title}
            </h2>
            <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
              PostgreSQL 17 Engine
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {t.postgres.subtitle}
          </p>
        </div>

        <button
          id="run-sql-btn"
          onClick={handleRunQuery}
          disabled={isExecuting}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[6px] text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 transition-all shadow-xs ai-glow"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>{isExecuting ? 'Executing Query...' : t.postgres.runQuery}</span>
        </button>
      </div>

      {/* Preset Selector Chips */}
      <div className="space-y-2">
        <label className="text-xs font-semibold text-slate-700">
          Select Advanced PostgreSQL JSONB Operator Query:
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => handleSelectPreset(p)}
              className={`p-3 rounded-lg border text-left transition-all ${
                activePreset.id === p.id
                  ? 'bg-indigo-50/70 border-indigo-300 shadow-xs'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 font-headline truncate">
                  {p.name}
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-semibold">
                  {p.operator}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-normal">
                {p.description}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* SQL Editor & Console */}
      <div className="bg-slate-900 rounded-xl border border-slate-800 shadow-xl overflow-hidden">
        {/* Editor Titlebar */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-slate-950 border-b border-slate-800 text-xs">
          <div className="flex items-center gap-2 text-slate-300 font-mono">
            <Terminal className="w-4 h-4 text-indigo-400" />
            <span>psql: modern_ledger_db (User: postgres)</span>
          </div>
          <button
            onClick={handleCopySql}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition-colors"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-slate-400" />}
            {copied ? 'Copied' : 'Copy SQL'}
          </button>
        </div>

        {/* Textarea */}
        <div className="p-4">
          <textarea
            value={customSql}
            onChange={(e) => setCustomSql(e.target.value)}
            rows={5}
            className="w-full bg-transparent font-mono text-xs text-indigo-200 focus:outline-none leading-relaxed resize-y selection:bg-indigo-600"
            spellCheck={false}
          />
        </div>

        {/* Status bar */}
        <div className="px-4 py-2 bg-slate-950/80 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400 font-mono">
          <span>PostgreSQL Dialect · GIN (metadata jsonb_path_ops)</span>
          {executionResult && (
            <span className="text-emerald-400 font-semibold">
              Execution Time: {executionResult.executionTimeMs} ms · {executionResult.rowCount} rows
            </span>
          )}
        </div>
      </div>

      {/* Results and Inspector Tabs */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
        <div className="flex items-center gap-4 px-6 border-b border-slate-200 bg-slate-50 text-xs font-medium">
          <button
            onClick={() => setActiveTab('results')}
            className={`py-3 border-b-2 transition-colors ${
              activeTab === 'results'
                ? 'border-indigo-600 text-indigo-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Query Results ({executionResult ? executionResult.rowCount : 0})
          </button>
          <button
            onClick={() => setActiveTab('explain')}
            className={`py-3 border-b-2 transition-colors ${
              activeTab === 'explain'
                ? 'border-indigo-600 text-indigo-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            EXPLAIN ANALYZE (Execution Plan)
          </button>
          <button
            onClick={() => setActiveTab('schema')}
            className={`py-3 border-b-2 transition-colors ${
              activeTab === 'schema'
                ? 'border-indigo-600 text-indigo-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            DDL &amp; GIN Index Definition
          </button>
          <button
            onClick={() => setActiveTab('orm')}
            className={`py-3 border-b-2 transition-colors ${
              activeTab === 'orm'
                ? 'border-indigo-600 text-indigo-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Java &amp; Python ORM Mapping
          </button>
        </div>

        <div className="p-5">
          {activeTab === 'results' && (
            <div>
              {executionResult ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        {Object.keys(executionResult.rows[0] || {}).map((col) => (
                          <th key={col} className="py-2.5 px-3 uppercase text-[10px]">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-800">
                      {executionResult.rows.map((row, i) => (
                        <tr key={i} className="hover:bg-slate-50">
                          {Object.values(row).map((val: any, j) => (
                            <td key={j} className="py-2.5 px-3">
                              {typeof val === 'object' ? JSON.stringify(val) : String(val)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="py-12 text-center text-slate-400 space-y-2">
                  <Play className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="text-xs">
                    Click <strong>Run SQL Query</strong> above to execute query against PostgreSQL 17.
                  </p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'explain' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
                <Clock className="w-4 h-4 text-emerald-600" />
                <span>Plan Cost &amp; Execution Nodes for {activePreset.name}:</span>
              </div>
              <pre className="p-4 rounded-lg bg-slate-900 text-emerald-400 font-mono text-xs overflow-x-auto leading-relaxed border border-slate-800">
                <code>{activePreset.explainPlan}</code>
              </pre>
            </div>
          )}

          {activeTab === 'schema' && (
            <div className="space-y-3">
              <div className="text-xs text-slate-600">
                PostgreSQL schema utilizing native <strong className="font-mono text-slate-900">JSONB</strong> data type and specialized GIN indexing:
              </div>
              <pre className="p-4 rounded-lg bg-slate-900 text-indigo-300 font-mono text-xs overflow-x-auto leading-relaxed border border-slate-800">
                <code>{`-- 1. Table with JSONB column
CREATE TABLE ledger_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entry_number VARCHAR(64) NOT NULL,
    amount NUMERIC(18, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    status VARCHAR(32) NOT NULL DEFAULT 'CLEARED',
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. GIN Index using jsonb_path_ops (optimal for @> containment queries)
CREATE INDEX ix_ledger_metadata_gin 
ON ledger_entries USING GIN (metadata jsonb_path_ops);

-- 3. Expression Index for direct department lookups
CREATE INDEX ix_ledger_metadata_dept 
ON ledger_entries ((metadata->>'department'));`}</code>
              </pre>
            </div>
          )}

          {activeTab === 'orm' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-slate-900 font-headline flex items-center gap-1.5">
                  <Code className="w-4 h-4 text-orange-600" />
                  <span>Java 25 / Hibernate 6/7</span>
                </div>
                <pre className="p-3 rounded bg-slate-900 text-slate-200 font-mono text-[11px] overflow-x-auto">
                  <code>{`@JdbcTypeCode(SqlTypes.JSON)
@Column(name = "metadata", columnDefinition = "jsonb")
private JsonNode metadata;

// Repository Native Query
@Query(value = "SELECT * FROM ledger_entries WHERE metadata @> cast(:jsonCriteria AS jsonb)", nativeQuery = true)
List<LedgerEntry> findByJsonb(@Param("jsonCriteria") String criteria);`}</code>
                </pre>
              </div>

              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-slate-900 font-headline flex items-center gap-1.5">
                  <Code className="w-4 h-4 text-blue-600" />
                  <span>Python 3 / SQLAlchemy 2.0</span>
                </div>
                <pre className="p-3 rounded bg-slate-900 text-slate-200 font-mono text-[11px] overflow-x-auto">
                  <code>{`from sqlalchemy.dialects.postgresql import JSONB

metadata_json: Mapped[dict] = mapped_column(JSONB, default=dict)

# Containment Query with GIN Index
stmt = select(LedgerEntry).filter(
    LedgerEntry.metadata_json.contains({"department": "Revenue & Growth"})
)`}</code>
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
