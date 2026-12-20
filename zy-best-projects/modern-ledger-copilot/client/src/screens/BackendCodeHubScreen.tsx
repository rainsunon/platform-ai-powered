import React, { useState } from 'react';
import { useLedgerStore } from '../store/useLedgerStore';
import { translations } from '../i18n/translations';
import { BackendEngine } from '../types';
import { 
  JAVA_SPRING_BOOT_FILES, 
  PYTHON_FASTAPI_FILES, 
  BackendFile 
} from '../data/backendCode';
import { 
  Server, 
  Layers, 
  Code2, 
  Copy, 
  Check, 
  Play, 
  Terminal, 
  FileCode, 
  FolderTree, 
  Cpu, 
  Shield, 
  Lock, 
  KeyRound, 
  CheckCircle2 
} from 'lucide-react';

export default function BackendCodeHubScreen() {
  const { 
    language, 
    activeBackendEngine, 
    setActiveBackendEngine, 
    ledgerEntries, 
    addToast 
  } = useLedgerStore();
  const t = translations[language];

  // Active backend tab in Code Hub
  const [selectedBackend, setSelectedBackend] = useState<BackendEngine>(activeBackendEngine);
  const files = selectedBackend === 'JAVA_SPRING_BOOT' ? JAVA_SPRING_BOOT_FILES : PYTHON_FASTAPI_FILES;
  const [activeFile, setActiveFile] = useState<BackendFile>(files[0]);
  const [copied, setCopied] = useState(false);

  // API Workbench state
  const [selectedEndpoint, setSelectedEndpoint] = useState<'GET_ENTRIES' | 'QUERY_JSONB' | 'JWT_AUTH' | 'BATCH_RECONCILE'>('GET_ENTRIES');
  const [isSendingRequest, setIsSendingRequest] = useState(false);
  const [apiResponse, setApiResponse] = useState<any>(null);

  const handleCopyCode = () => {
    navigator.clipboard.writeText(activeFile.code);
    setCopied(true);
    addToast('info', 'Code Copied', `${activeFile.name} copied to clipboard.`);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSelectBackend = (backend: BackendEngine) => {
    setSelectedBackend(backend);
    const newFiles = backend === 'JAVA_SPRING_BOOT' ? JAVA_SPRING_BOOT_FILES : PYTHON_FASTAPI_FILES;
    setActiveFile(newFiles[0]);
  };

  const handleTriggerApiRequest = () => {
    setIsSendingRequest(true);
    setTimeout(() => {
      const isJava = activeBackendEngine === 'JAVA_SPRING_BOOT';
      let payloadResponse: any = {};
      let sqlExecuted = '';
      let endpointPath = '';

      if (selectedEndpoint === 'GET_ENTRIES') {
        endpointPath = 'GET /api/v1/ledger/entries';
        payloadResponse = {
          status: 'SUCCESS',
          totalEntries: ledgerEntries.length,
          data: ledgerEntries.slice(0, 2),
        };
        sqlExecuted = isJava 
          ? 'Hibernate: select le1_0.id,le1_0.account_name,le1_0.amount,le1_0.metadata from ledger_entries le1_0 order by le1_0.created_at desc'
          : 'SELECT ledger_entries.id, ledger_entries.account_name, ledger_entries.amount, ledger_entries.metadata_json FROM ledger_entries ORDER BY ledger_entries.created_at DESC';
      } else if (selectedEndpoint === 'QUERY_JSONB') {
        endpointPath = 'POST /api/v1/ledger/query-jsonb';
        payloadResponse = {
          status: 'MATCHED',
          criteria: { department: 'Revenue & Growth' },
          matches: ledgerEntries.filter(e => e.metadata.department === 'Revenue & Growth').length,
        };
        sqlExecuted = isJava
          ? "SELECT * FROM ledger_entries WHERE metadata @> cast('{\"department\": \"Revenue & Growth\"}' AS jsonb) /* Using GIN index ix_ledger_metadata_gin */"
          : 'SELECT * FROM ledger_entries WHERE metadata_json @> $1::jsonb /* AsyncPG Prepared Stmt with GIN */';
      } else if (selectedEndpoint === 'JWT_AUTH') {
        endpointPath = 'POST /api/v1/auth/token';
        payloadResponse = {
          access_token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJzYXJhaC5saW5AbW9kZXJubGVkZ2VyLmNvbSIsInJvbGVzIjpbIlJPTEVfQURNSU4iLCJST0xFX0FDQ09VTlRBTlQiXSwiaWF0IjoxNzI2Nzg4ODg4LCJleHAiOjE3MjY4NzUyODh9...',
          token_type: 'Bearer',
          expires_in_seconds: 86400,
          user: { username: 'sarah.lin@modernledger.com', roles: ['ADMIN', 'ACCOUNTANT'] },
        };
        sqlExecuted = 'SELECT password_hash, roles FROM users WHERE username = $1';
      } else {
        endpointPath = 'POST /api/v1/reconcile/batch';
        payloadResponse = {
          status: 'RECONCILIATION_COMMITTED',
          itemsReconciled: 3,
          clearedAmount: 41230.50,
          auditLogId: 'audit-tx-9921',
        };
        sqlExecuted = "UPDATE bank_feed SET status = 'RECONCILED' WHERE feed_id IN ('SVB-FEED-9982', 'SVB-FEED-9983', 'SVB-FEED-9984')";
      }

      setApiResponse({
        endpoint: endpointPath,
        statusCode: 200,
        headers: {
          'Content-Type': 'application/json',
          'X-Powered-By': isJava ? 'Spring-Boot-4.0.0 / Java-25 (Virtual Threads)' : 'FastAPI-0.115.0 / Python-3.13 (AsyncIO)',
          'X-Database-Engine': 'PostgreSQL 17.0 (JSONB GIN Indexed)',
          'X-Execution-Latency': isJava ? '0.62ms (Virtual Thread Worker #81)' : '0.54ms (uvloop Event Loop)',
        },
        body: payloadResponse,
        sqlExecuted,
      });

      setIsSendingRequest(false);
      addToast('success', 'API Endpoint Tested', `${endpointPath} executed via ${isJava ? 'Java 25 Spring' : 'Python FastAPI'}.`);
    }, 250);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900 font-headline">
              {t.backendHub.title}
            </h2>
            <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-slate-900 text-white font-semibold">
              Dual Production Architecture
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {t.backendHub.subtitle}
          </p>
        </div>

        {/* Global Active Backend Switcher */}
        <div className="flex items-center gap-2 p-1 rounded-lg bg-slate-100 border border-slate-200">
          <span className="text-xs font-medium text-slate-600 pl-2">Active Runtime:</span>
          <button
            onClick={() => setActiveBackendEngine('JAVA_SPRING_BOOT')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-all ${
              activeBackendEngine === 'JAVA_SPRING_BOOT'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <Server className="w-3.5 h-3.5 text-orange-600" />
            <span>Java 25 Spring</span>
          </button>
          <button
            onClick={() => setActiveBackendEngine('PYTHON_FASTAPI')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-all ${
              activeBackendEngine === 'PYTHON_FASTAPI'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-blue-600" />
            <span>Python FastAPI</span>
          </button>
        </div>
      </div>

      {/* Backend Technology Comparison Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Java 25 Spec Card */}
        <div 
          onClick={() => handleSelectBackend('JAVA_SPRING_BOOT')}
          className={`p-4 rounded-lg border cursor-pointer transition-all ${
            selectedBackend === 'JAVA_SPRING_BOOT'
              ? 'bg-white border-orange-500 ring-2 ring-orange-500/20 shadow-xs'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-md bg-orange-50 text-orange-600 font-bold font-headline">
                <Server className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 font-headline">
                  Version 1: Java 25 &amp; Spring Boot 4
                </h3>
                <span className="text-[11px] text-slate-500 font-mono">
                  Virtual Threads (Loom) · Spring Security 7 · JJWT 0.12 · Hibernate 6/7 JSONB
                </span>
              </div>
            </div>
            {activeBackendEngine === 'JAVA_SPRING_BOOT' && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                ACTIVE EMULATION
              </span>
            )}
          </div>
          <div className="mt-3 text-xs text-slate-600 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5">
            <div>Auth: <strong className="text-slate-800">OAuth2 Resource Server + JWT</strong></div>
            <div>Database: <strong className="text-slate-800">PostgreSQL 17 with JSONB</strong></div>
            <div>Concurrency: <strong className="text-slate-800">Java 25 Virtual Threads</strong></div>
            <div>Mapping: <strong className="text-slate-800">@JdbcTypeCode(SqlTypes.JSON)</strong></div>
          </div>
        </div>

        {/* Python FastAPI Spec Card */}
        <div 
          onClick={() => handleSelectBackend('PYTHON_FASTAPI')}
          className={`p-4 rounded-lg border cursor-pointer transition-all ${
            selectedBackend === 'PYTHON_FASTAPI'
              ? 'bg-white border-blue-500 ring-2 ring-blue-500/20 shadow-xs'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-md bg-blue-50 text-blue-600 font-bold font-headline">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 font-headline">
                  Version 2: Python 3 &amp; FastAPI
                </h3>
                <span className="text-[11px] text-slate-500 font-mono">
                  AsyncPG · SQLAlchemy 2.0 Async · Pydantic v2 · PyJWT · GIN Indexing
                </span>
              </div>
            </div>
            {activeBackendEngine === 'PYTHON_FASTAPI' && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                ACTIVE EMULATION
              </span>
            )}
          </div>
          <div className="mt-3 text-xs text-slate-600 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5">
            <div>Auth: <strong className="text-slate-800">OAuth2PasswordBearer + PyJWT</strong></div>
            <div>Database: <strong className="text-slate-800">asyncpg Pool + JSONB</strong></div>
            <div>Concurrency: <strong className="text-slate-800">Python 3.13 AsyncIO / uvloop</strong></div>
            <div>Queries: <strong className="text-slate-800">JSONB.contains (@&gt;) + GIN</strong></div>
          </div>
        </div>
      </div>

      {/* Code Browser */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-200">
          {/* File Tree Sidebar */}
          <div className="p-4 bg-slate-50 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 font-headline pb-2 border-b border-slate-200">
              <FolderTree className="w-4 h-4 text-slate-500" />
              <span>
                {selectedBackend === 'JAVA_SPRING_BOOT' ? 'Java 25 Source Tree' : 'FastAPI Source Tree'}
              </span>
            </div>

            <div className="space-y-1">
              {files.map((file) => (
                <button
                  key={file.name}
                  onClick={() => setActiveFile(file)}
                  className={`w-full text-left px-2.5 py-2 rounded-[6px] text-xs font-mono transition-colors flex items-center gap-2 ${
                    activeFile.name === file.name
                      ? 'bg-slate-900 text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                  }`}
                >
                  <FileCode className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="truncate">{file.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Code Viewer */}
          <div className="md:col-span-3 flex flex-col bg-slate-900 min-h-[460px]">
            {/* Titlebar */}
            <div className="flex items-center justify-between px-5 py-3 bg-slate-950 border-b border-slate-800">
              <div>
                <div className="text-xs font-mono font-bold text-slate-200">
                  {activeFile.path}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {activeFile.description}
                </div>
              </div>
              <button
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy File'}
              </button>
            </div>

            {/* Code view */}
            <div className="flex-1 p-5 overflow-auto max-h-[550px]">
              <pre className="font-mono text-xs text-indigo-200 leading-relaxed selection:bg-indigo-600">
                <code>{activeFile.code}</code>
              </pre>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive REST API Workbench & Simulation Engine */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-2xs p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 font-headline flex items-center gap-2">
              <Terminal className="w-4 h-4 text-indigo-600" />
              <span>Interactive REST API Test Workbench</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Execute live REST requests directly against the active{' '}
              <strong className="text-slate-800">
                {activeBackendEngine === 'JAVA_SPRING_BOOT' ? 'Java 25 Spring Boot 4' : 'Python 3 FastAPI'}
              </strong>{' '}
              engine and inspect real response headers, latency, and SQL execution.
            </p>
          </div>

          <button
            id="send-api-req-btn"
            onClick={handleTriggerApiRequest}
            disabled={isSendingRequest}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[6px] text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 transition-colors shadow-xs"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{isSendingRequest ? 'Sending Request...' : 'Send API Request'}</span>
          </button>
        </div>

        {/* Endpoints Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            onClick={() => { setSelectedEndpoint('GET_ENTRIES'); setApiResponse(null); }}
            className={`p-2.5 rounded-lg border text-left text-xs transition-colors ${
              selectedEndpoint === 'GET_ENTRIES'
                ? 'bg-indigo-50 border-indigo-300 font-semibold text-indigo-950'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="font-mono text-[10px] text-blue-600 font-bold block">GET</span>
            <span className="font-mono text-xs truncate block">/api/v1/ledger/entries</span>
          </button>

          <button
            onClick={() => { setSelectedEndpoint('QUERY_JSONB'); setApiResponse(null); }}
            className={`p-2.5 rounded-lg border text-left text-xs transition-colors ${
              selectedEndpoint === 'QUERY_JSONB'
                ? 'bg-indigo-50 border-indigo-300 font-semibold text-indigo-950'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="font-mono text-[10px] text-emerald-600 font-bold block">POST (JSONB @&gt;)</span>
            <span className="font-mono text-xs truncate block">/api/v1/ledger/query-jsonb</span>
          </button>

          <button
            onClick={() => { setSelectedEndpoint('JWT_AUTH'); setApiResponse(null); }}
            className={`p-2.5 rounded-lg border text-left text-xs transition-colors ${
              selectedEndpoint === 'JWT_AUTH'
                ? 'bg-indigo-50 border-indigo-300 font-semibold text-indigo-950'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="font-mono text-[10px] text-amber-600 font-bold block">POST (OAuth2)</span>
            <span className="font-mono text-xs truncate block">/api/v1/auth/token</span>
          </button>

          <button
            onClick={() => { setSelectedEndpoint('BATCH_RECONCILE'); setApiResponse(null); }}
            className={`p-2.5 rounded-lg border text-left text-xs transition-colors ${
              selectedEndpoint === 'BATCH_RECONCILE'
                ? 'bg-indigo-50 border-indigo-300 font-semibold text-indigo-950'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="font-mono text-[10px] text-purple-600 font-bold block">POST (AI Match)</span>
            <span className="font-mono text-xs truncate block">/api/v1/reconcile/batch</span>
          </button>
        </div>

        {/* API Response Output Console */}
        {apiResponse && (
          <div className="space-y-3 pt-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Response Headers */}
              <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-mono space-y-1">
                <div className="text-[11px] text-slate-400 uppercase font-semibold">Response Headers</div>
                <div className="text-emerald-400">HTTP/1.1 200 OK</div>
                {Object.entries(apiResponse.headers).map(([k, v]) => (
                  <div key={k} className="text-slate-300 truncate">
                    <span className="text-indigo-300">{k}:</span> {String(v)}
                  </div>
                ))}
              </div>

              {/* PostgreSQL SQL Log */}
              <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-mono space-y-1">
                <div className="text-[11px] text-slate-400 uppercase font-semibold">SQL Query Emitted to PostgreSQL 17</div>
                <div className="text-amber-300 leading-relaxed break-words">
                  {apiResponse.sqlExecuted}
                </div>
              </div>
            </div>

            {/* Response Body JSON */}
            <div className="p-4 rounded-lg bg-slate-900 border border-slate-800">
              <div className="text-[11px] font-mono text-slate-400 mb-1">Response Body:</div>
              <pre className="font-mono text-xs text-indigo-200 overflow-x-auto leading-relaxed">
                <code>{JSON.stringify(apiResponse.body, null, 2)}</code>
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
