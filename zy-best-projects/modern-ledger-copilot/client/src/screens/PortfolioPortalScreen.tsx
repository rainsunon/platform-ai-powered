import React, { useState, useMemo } from 'react';
import { useLedgerStore } from '../store/useLedgerStore';
import { PortfolioItem, AssetClass } from '../types';
import { 
  PieChart, 
  TrendingUp, 
  Plus, 
  Edit3, 
  Trash2, 
  RefreshCw, 
  Database, 
  ShieldCheck, 
  UserCheck, 
  Building2, 
  AlertCircle, 
  CheckCircle2, 
  Clock, 
  DollarSign, 
  Layers, 
  Search, 
  X,
  Sparkles,
  ArrowRightLeft
} from 'lucide-react';

export default function PortfolioPortalScreen() {
  const { 
    userRole, 
    activeClientId, 
    setActiveClientId, 
    clients, 
    members, 
    activeMemberId, 
    portfolioItems, 
    addPortfolioItem, 
    editPortfolioItem, 
    deletePortfolioItem, 
    rebalancePortfolioItem, 
    openJsonbInspector, 
    formatCurrencyAmount,
    getVisiblePortfolioItems 
  } = useLedgerStore();

  const [searchTerm, setSearchTerm] = useState('');
  const [assetClassFilter, setAssetClassFilter] = useState<string>('ALL');
  const [selectedClientFilter, setSelectedClientFilter] = useState<string>('ALL');
  
  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PortfolioItem | null>(null);
  const [rebalancingItem, setRebalancingItem] = useState<PortfolioItem | null>(null);
  const [newTargetPercent, setNewTargetPercent] = useState<number>(0);

  // Form State for Add/Edit
  const [formData, setFormData] = useState({
    clientId: activeClientId,
    assetName: '',
    ticker: '',
    assetClass: 'EQUITY' as AssetClass,
    allocationAmount: 500000,
    targetPercentage: 20,
    currentPercentage: 20,
    notes: '',
    custodian: 'State Street Bank',
    lockupDays: 0,
    autoReinvest: true,
  });

  const activeClient = clients.find((c) => c.id === activeClientId) || clients[0];
  const activeMember = members.find((m) => m.id === activeMemberId) || members[0];

  // Client role isolation rule:
  // "client can only work on his own items"
  // "member can help client on actions like add, delete, or edit on the portfolio portal"
  // "admin role can do adjustment on alert, or notification for working waiting list, change clients status, grant rights to member"
  const visibleItems = getVisiblePortfolioItems();

  const filteredItems = useMemo(() => {
    return visibleItems.filter((item) => {
      const matchesSearch = 
        item.assetName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.ticker.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.clientName.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesClass = assetClassFilter === 'ALL' || item.assetClass === assetClassFilter;
      const matchesClient = 
        userRole === 'CLIENT' 
          ? true 
          : (selectedClientFilter === 'ALL' || item.clientId === selectedClientFilter);

      return matchesSearch && matchesClass && matchesClient;
    });
  }, [visibleItems, searchTerm, assetClassFilter, selectedClientFilter, userRole]);

  // Totals & AUM
  const totalAllocation = useMemo(() => {
    return filteredItems.reduce((acc, curr) => acc + curr.allocationAmount, 0);
  }, [filteredItems]);

  const canMemberPerform = (action: 'add' | 'edit' | 'delete' | 'rebalance' | 'status' | 'jsonb') => {
    if (userRole === 'ADMIN') return true;
    if (userRole === 'MEMBER') {
      if (action === 'add') return Boolean(activeMember.rights.canAddPortfolioItems);
      if (action === 'edit') return Boolean(activeMember.rights.canEditPortfolio);
      if (action === 'delete') return Boolean(activeMember.rights.canDeletePortfolioItems);
      if (action === 'rebalance') return Boolean(activeMember.rights.canRebalancePortfolio);
      if (action === 'status') return Boolean(activeMember.rights.canManageAssetStatus);
      if (action === 'jsonb') return Boolean(activeMember.rights.canInspectJsonbMetadata);
    }
    if (userRole === 'CLIENT') {
      // Client can only work on his own items
      return true;
    }
    return false;
  };

  const handleOpenAdd = () => {
    setFormData({
      clientId: userRole === 'CLIENT' ? activeClientId : (selectedClientFilter !== 'ALL' ? selectedClientFilter : activeClientId),
      assetName: '',
      ticker: '',
      assetClass: 'EQUITY',
      allocationAmount: 250000,
      targetPercentage: 15,
      currentPercentage: 15,
      notes: '',
      custodian: 'State Street Bank',
      lockupDays: 0,
      autoReinvest: true,
    });
    setIsAddModalOpen(true);
  };

  const handleSaveAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const targetClient = clients.find((c) => c.id === formData.clientId) || activeClient;

    addPortfolioItem({
      clientId: targetClient.id,
      clientName: targetClient.name,
      assetName: formData.assetName,
      ticker: formData.ticker.toUpperCase(),
      assetClass: formData.assetClass,
      allocationAmount: Number(formData.allocationAmount),
      targetPercentage: Number(formData.targetPercentage),
      currentPercentage: Number(formData.currentPercentage),
      status: 'ACTIVE',
      notes: formData.notes || `Position onboarded via ${userRole.toLowerCase()} portal.`,
      jsonbMetadata: {
        custodian: formData.custodian,
        lockup_days: Number(formData.lockupDays),
        auto_reinvest: formData.autoReinvest,
        last_modified_by: `${userRole}: ${userRole === 'MEMBER' ? activeMember.name : targetClient.name}`,
      },
    });

    setIsAddModalOpen(false);
  };

  const handleOpenEdit = (item: PortfolioItem) => {
    setEditingItem(item);
    setFormData({
      clientId: item.clientId,
      assetName: item.assetName,
      ticker: item.ticker,
      assetClass: item.assetClass,
      allocationAmount: item.allocationAmount,
      targetPercentage: item.targetPercentage,
      currentPercentage: item.currentPercentage,
      notes: item.notes || '',
      custodian: (item.jsonbMetadata?.custodian as string) || 'State Street Bank',
      lockupDays: (item.jsonbMetadata?.lockup_days as number) || 0,
      autoReinvest: (item.jsonbMetadata?.auto_reinvest as boolean) ?? true,
    });
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    editPortfolioItem(editingItem.id, {
      assetName: formData.assetName,
      ticker: formData.ticker.toUpperCase(),
      assetClass: formData.assetClass,
      allocationAmount: Number(formData.allocationAmount),
      targetPercentage: Number(formData.targetPercentage),
      currentPercentage: Number(formData.currentPercentage),
      notes: formData.notes,
      jsonbMetadata: {
        ...editingItem.jsonbMetadata,
        custodian: formData.custodian,
        lockup_days: Number(formData.lockupDays),
        auto_reinvest: formData.autoReinvest,
        last_edited_by: `${userRole}: ${userRole === 'MEMBER' ? activeMember.name : 'Client Session'}`,
      },
    });

    setEditingItem(null);
  };

  const handleExecuteRebalance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rebalancingItem) return;
    rebalancePortfolioItem(rebalancingItem.id, Number(newTargetPercent));
    setRebalancingItem(null);
  };

  return (
    <div className="space-y-6">
      {/* Role Behavior Context Banner */}
      <div className={`p-4 rounded-xl border transition-all ${
        userRole === 'ADMIN'
          ? 'bg-slate-900 text-white border-slate-800'
          : userRole === 'MEMBER'
          ? 'bg-indigo-900 text-white border-indigo-800'
          : 'bg-emerald-950 text-white border-emerald-900'
      }`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
              userRole === 'ADMIN' ? 'bg-amber-500 text-slate-950' : userRole === 'MEMBER' ? 'bg-indigo-400 text-slate-950' : 'bg-emerald-400 text-slate-950'
            }`}>
              {userRole === 'ADMIN' && <ShieldCheck className="w-5 h-5" />}
              {userRole === 'MEMBER' && <UserCheck className="w-5 h-5" />}
              {userRole === 'CLIENT' && <Building2 className="w-5 h-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono uppercase tracking-wider px-2 py-0.5 rounded font-bold bg-white/10 text-white">
                  {userRole} MODE
                </span>
                <span className="text-xs text-white/70">
                  {userRole === 'ADMIN' && 'Enterprise System Superuser'}
                  {userRole === 'MEMBER' && `Assisting Portfolio Operations (${activeMember.name})`}
                  {userRole === 'CLIENT' && `Self-Service Client Portal (${activeClient.name})`}
                </span>
              </div>
              <h2 className="text-lg font-bold font-headline mt-0.5">
                {userRole === 'ADMIN' && 'Comprehensive Portfolio & Capital Asset Registry'}
                {userRole === 'MEMBER' && 'Client Portfolio Advisory & Asset Management Workbench'}
                {userRole === 'CLIENT' && `My Institutional Portfolio Holdings — ${activeClient.name}`}
              </h2>
              <p className="text-xs text-white/80 mt-1 max-w-2xl leading-relaxed">
                {userRole === 'ADMIN' && 'Admins have full oversight across all client assets and can configure member execution rights and alert thresholds.'}
                {userRole === 'MEMBER' && 'As a team member, you can help clients execute portfolio actions: add new assets, delete stale holdings, adjust allocation targets, and rebalance on their behalf.'}
                {userRole === 'CLIENT' && 'Client isolation active: you can strictly view, add, edit, and rebalance your own account holdings only. Other client portfolios are isolated.'}
              </p>
            </div>
          </div>

          {/* Quick Context Switchers */}
          <div className="flex flex-wrap items-center gap-2 bg-white/10 p-2 rounded-lg backdrop-blur-xs">
            {userRole === 'MEMBER' && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-indigo-200">Active Member:</span>
                <select
                  value={activeMemberId}
                  onChange={(e) => useLedgerStore.getState().setActiveMemberId(e.target.value)}
                  aria-label="Active Member Selector"
                  className="bg-black/30 border border-white/20 text-white text-xs rounded px-2.5 py-1 focus:outline-none cursor-pointer"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id} className="bg-slate-900 text-white">
                      {m.name} ({m.roleTitle})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {userRole === 'CLIENT' && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-emerald-200">Logged in as:</span>
                <select
                  value={activeClientId}
                  onChange={(e) => setActiveClientId(e.target.value)}
                  aria-label="Client Account Switcher"
                  className="bg-black/30 border border-white/20 text-white text-xs rounded px-2.5 py-1 focus:outline-none cursor-pointer"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id} className="bg-slate-900 text-white">
                      {c.name} ({c.tier})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {userRole === 'ADMIN' && (
              <div className="text-xs text-amber-300 font-mono px-2 py-1 bg-black/20 rounded">
                All Client Segments Unlocked
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Tracked Portfolio AUM</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold font-headline text-slate-900 tabular-nums">
            {formatCurrencyAmount(totalAllocation)}
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            {filteredItems.length} active holdings across asset classes
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Target Allocation Spread</span>
            <PieChart className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold font-headline text-slate-900 tabular-nums">
            {filteredItems.reduce((acc, c) => acc + c.targetPercentage, 0).toFixed(1)}%
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            Target benchmark equilibrium
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Active Client Entity</span>
            <Building2 className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-base font-bold font-headline text-slate-900 truncate">
            {userRole === 'CLIENT' ? activeClient.name : 'Multi-Client Portfolio Pool'}
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            {userRole === 'CLIENT' ? `Tier: ${activeClient.tier} · Assigned: ${activeClient.assignedMemberName}` : `${clients.length} institutional accounts`}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Rebalancing Health</span>
            <TrendingUp className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold font-headline text-slate-900 tabular-nums flex items-center gap-2">
            <span className="text-emerald-600 font-bold">In Target</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-medium">98.2%</span>
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            Low tracking error variance
          </div>
        </div>
      </div>

      {/* Action Bar & Filters */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {/* Search Input */}
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search ticker, asset, or client..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-500 bg-slate-50/50"
            />
          </div>

          {/* Asset Class Filter */}
          <select
            value={assetClassFilter}
            onChange={(e) => setAssetClassFilter(e.target.value)}
            aria-label="Filter by asset class"
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white text-slate-700 font-medium focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Asset Classes</option>
            <option value="TREASURY">Treasury & T-Bills</option>
            <option value="EQUITY">Equities & Index Funds</option>
            <option value="FIXED_INCOME">Fixed Income & Bonds</option>
            <option value="CASH_EQUIVALENT">Cash Equivalents</option>
          </select>

          {/* Client Filter (Only for Admin & Member) */}
          {userRole !== 'CLIENT' && (
            <select
              value={selectedClientFilter}
              onChange={(e) => setSelectedClientFilter(e.target.value)}
              aria-label="Filter by Client"
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white text-slate-700 font-medium focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Clients ({clients.length})</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Add Asset Button (Gated by permissions) */}
        <div>
          <button
            id="add-portfolio-asset-btn"
            onClick={handleOpenAdd}
            disabled={!canMemberPerform('add')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold shadow-xs transition-all ${
              canMemberPerform('add')
                ? 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                : 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>Add Asset Position</span>
          </button>
        </div>
      </div>

      {/* Portfolio Items Table with Expanded Action Column */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4">Asset &amp; Ticker</th>
                {userRole !== 'CLIENT' && <th className="py-3 px-4">Client Portfolio</th>}
                <th className="py-3 px-4">Asset Class</th>
                <th className="py-3 px-4 text-right">Allocation (AUM)</th>
                <th className="py-3 px-4 text-center">Target vs Current</th>
                <th className="py-3 px-4">Rebalance Status</th>
                <th className="py-3 px-4">JSONB Parameters</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 font-mono text-xs">
                    No portfolio holdings match your current filter criteria.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const drift = Math.abs(item.currentPercentage - item.targetPercentage);
                  const isDrifting = drift > 1.5;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Asset & Ticker */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded bg-indigo-50 border border-indigo-100 text-indigo-700 font-bold font-mono text-xs flex items-center justify-center flex-shrink-0">
                            {item.ticker.substring(0, 3)}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900">{item.assetName}</div>
                            <div className="text-[11px] text-slate-400 font-mono flex items-center gap-1.5">
                              <span className="font-bold text-slate-600">{item.ticker}</span>
                              <span>·</span>
                              <span>Updated {item.lastRebalanced}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Client (for Member and Admin) */}
                      {userRole !== 'CLIENT' && (
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-slate-800">{item.clientName}</div>
                          <div className="text-[10px] text-slate-400 font-mono">ID: {item.clientId}</div>
                        </td>
                      )}

                      {/* Asset Class */}
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                          {item.assetClass}
                        </span>
                      </td>

                      {/* Allocation */}
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 tabular-nums text-sm">
                        {formatCurrencyAmount(item.allocationAmount)}
                      </td>

                      {/* Target vs Current */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="inline-flex items-center gap-1 font-mono text-xs">
                          <span className="font-semibold text-slate-900">{item.currentPercentage}%</span>
                          <span className="text-slate-400">/</span>
                          <span className="text-indigo-600 font-bold">{item.targetPercentage}%</span>
                        </div>
                        <div className="w-24 bg-slate-100 h-1.5 rounded-full mx-auto mt-1 overflow-hidden">
                          <div 
                            className="bg-indigo-600 h-full rounded-full"
                            style={{ width: `${Math.min(100, item.currentPercentage)}%` }}
                          />
                        </div>
                      </td>

                      {/* Rebalance Status */}
                      <td className="py-3.5 px-4">
                        {isDrifting ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                            <Clock className="w-3 h-3" />
                            Drift Δ {drift.toFixed(1)}%
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            Balanced
                          </span>
                        )}
                      </td>

                      {/* JSONB Parameters */}
                      <td className="py-3.5 px-4">
                        <button
                          onClick={() => openJsonbInspector(`${item.ticker} Metadata`, {
                            asset: item.assetName,
                            ticker: item.ticker,
                            ...item.jsonbMetadata,
                          })}
                          disabled={!canMemberPerform('jsonb')}
                          title={canMemberPerform('jsonb') ? "Inspect PostgreSQL JSONB Schema" : "Permission Gated: Requires canInspectJsonbMetadata privilege"}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors shadow-2xs ${
                            canMemberPerform('jsonb')
                              ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer'
                              : 'bg-slate-50 text-slate-300 cursor-not-allowed border border-slate-100'
                          }`}
                        >
                          <Database className={`w-3 h-3 ${canMemberPerform('jsonb') ? 'text-indigo-600' : 'text-slate-300'}`} />
                          <span>JSONB</span>
                        </button>
                      </td>

                      {/* Action Column with comprehensive states: Edit, Delete, Rebalance */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {/* Quick Rebalance Action */}
                          <button
                            onClick={() => {
                              setRebalancingItem(item);
                              setNewTargetPercent(item.targetPercentage);
                            }}
                            disabled={!canMemberPerform('rebalance')}
                            title={canMemberPerform('rebalance') ? "Rebalance Target Allocation" : "Permission Gated: Requires canRebalancePortfolio privilege"}
                            className={`p-1.5 rounded transition-colors ${
                              canMemberPerform('rebalance')
                                ? 'text-indigo-600 hover:bg-indigo-50 cursor-pointer'
                                : 'text-slate-300 cursor-not-allowed'
                            }`}
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                          </button>

                          {/* Edit Action */}
                          <button
                            onClick={() => handleOpenEdit(item)}
                            disabled={!canMemberPerform('edit')}
                            title={canMemberPerform('edit') ? "Edit Holding" : "You do not have permission to edit"}
                            className={`p-1.5 rounded transition-colors ${
                              canMemberPerform('edit')
                                ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer'
                                : 'text-slate-300 cursor-not-allowed'
                            }`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete Action */}
                          <button
                            onClick={() => deletePortfolioItem(item.id)}
                            disabled={!canMemberPerform('delete')}
                            title={canMemberPerform('delete') ? "Delete Holding" : "You do not have permission to delete"}
                            className={`p-1.5 rounded transition-colors ${
                              canMemberPerform('delete')
                                ? 'text-rose-600 hover:text-rose-700 hover:bg-rose-50 cursor-pointer'
                                : 'text-slate-300 cursor-not-allowed'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Position Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900 font-headline">
                  Add Asset Position to Portfolio
                </h3>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAdd} className="p-6 space-y-4 text-xs">
              {userRole !== 'CLIENT' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Client Account</label>
                  <select
                    value={formData.clientId}
                    onChange={(e) => setFormData({ ...formData, clientId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white text-slate-800"
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.tier})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Asset Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. US Treasury 1-3 Year ETF"
                    value={formData.assetName}
                    onChange={(e) => setFormData({ ...formData, assetName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ticker / Identifier</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SHY"
                    value={formData.ticker}
                    onChange={(e) => setFormData({ ...formData, ticker: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs uppercase font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Asset Class</label>
                  <select
                    value={formData.assetClass}
                    onChange={(e) => setFormData({ ...formData, assetClass: e.target.value as AssetClass })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                  >
                    <option value="TREASURY">Treasury & T-Bills</option>
                    <option value="EQUITY">Equity & Index</option>
                    <option value="FIXED_INCOME">Fixed Income</option>
                    <option value="CASH_EQUIVALENT">Cash Equivalent</option>
                    <option value="ALTERNATIVE">Alternative Assets</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Allocation Amount ($)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={formData.allocationAmount}
                    onChange={(e) => setFormData({ ...formData, allocationAmount: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Allocation (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.targetPercentage}
                    onChange={(e) => setFormData({ ...formData, targetPercentage: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Custodian Entity (JSONB)</label>
                  <input
                    type="text"
                    value={formData.custodian}
                    onChange={(e) => setFormData({ ...formData, custodian: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Portfolio Advisory Notes</label>
                <textarea
                  rows={2}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="Notes regarding yield, liquidity window, or execution rationale..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-medium hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 shadow-xs"
                >
                  Commit Position
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Position Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900 font-headline">
                  Edit Position: {editingItem.ticker}
                </h3>
              </div>
              <button
                onClick={() => setEditingItem(null)}
                className="p-1 rounded text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Asset Name</label>
                  <input
                    type="text"
                    required
                    value={formData.assetName}
                    onChange={(e) => setFormData({ ...formData, assetName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ticker</label>
                  <input
                    type="text"
                    required
                    value={formData.ticker}
                    onChange={(e) => setFormData({ ...formData, ticker: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Allocation ($)</label>
                  <input
                    type="number"
                    value={formData.allocationAmount}
                    onChange={(e) => setFormData({ ...formData, allocationAmount: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target %</label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.targetPercentage}
                    onChange={(e) => setFormData({ ...formData, targetPercentage: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Advisory Notes</label>
                <textarea
                  rows={2}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-medium hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Rebalance Modal */}
      {rebalancingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-sm overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="w-5 h-5 text-indigo-600" />
                <h3 className="text-sm font-bold text-slate-900 font-headline">
                  Adjust Target: {rebalancingItem.ticker}
                </h3>
              </div>
              <button
                onClick={() => setRebalancingItem(null)}
                className="p-1 rounded text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleExecuteRebalance} className="p-5 space-y-4 text-xs">
              <div>
                <span className="text-slate-500">Current Allocation Percentage:</span>
                <div className="text-lg font-bold font-mono text-slate-900 mt-0.5">
                  {rebalancingItem.currentPercentage}%
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  New Target Allocation Percentage (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="100"
                  required
                  value={newTargetPercent}
                  onChange={(e) => setNewTargetPercent(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-base font-bold font-mono text-slate-900 focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setRebalancingItem(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-medium hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700"
                >
                  Apply Rebalance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
