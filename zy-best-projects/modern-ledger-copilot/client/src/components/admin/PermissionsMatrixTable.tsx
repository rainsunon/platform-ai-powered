import React from 'react';
import { 
  MemberProfile, 
  ClientProfile, 
  MemberRights 
} from '../../types';
import { 
  ShieldCheck, 
  PieChart, 
  Plus, 
  Edit, 
  Trash2, 
  ArrowRightLeft, 
  ToggleLeft, 
  Database, 
  FileText, 
  Sparkles, 
  Terminal, 
  ExternalLink, 
  Shield, 
  Building2, 
  Users, 
  Search, 
  CheckCircle2, 
  Clock, 
  AlertTriangle,
  UserCheck,
  RefreshCw,
  Lock
} from 'lucide-react';

interface PermissionsMatrixTableProps {
  matrixViewMode: 'MEMBERS' | 'CLIENTS';
  filteredMembers: MemberProfile[];
  filteredClients: ClientProfile[];
  members: MemberProfile[];
  clients: ClientProfile[];
  userRole: 'ADMIN' | 'MEMBER' | 'CLIENT';
  activeMemberId: string | null;
  setUserRole: (role: 'ADMIN' | 'MEMBER' | 'CLIENT') => void;
  setActiveMemberId: (id: string) => void;
  setActiveClientId: (id: string) => void;
  setCurrentScreen: (screen: any) => void;
  formatCurrencyAmount: (amount: number) => string;
  handleToggleRight: (memberId: string, memberName: string, rightKey: keyof MemberRights, currentValue: boolean) => void;
  applyMemberPreset: (memberId: string, presetName: 'PORTFOLIO_MANAGER' | 'TRADING_SPECIALIST' | 'OPERATIONS_ANALYST' | 'RESTRICTED') => void;
  setPermissionAuditLog: React.Dispatch<React.SetStateAction<any[]>>;
  matrixClientFilter: string;
  setMatrixClientFilter: (val: string) => void;
  resetMatrixFilters: () => void;
  hasActiveFilters: boolean;
  assignClientToMember: (clientId: string, memberId: string) => void;
}

export const PermissionsMatrixTable: React.FC<PermissionsMatrixTableProps> = ({
  matrixViewMode,
  filteredMembers,
  filteredClients,
  members,
  clients,
  userRole,
  activeMemberId,
  setUserRole,
  setActiveMemberId,
  setActiveClientId,
  setCurrentScreen,
  formatCurrencyAmount,
  handleToggleRight,
  applyMemberPreset,
  setPermissionAuditLog,
  matrixClientFilter,
  setMatrixClientFilter,
  resetMatrixFilters,
  hasActiveFilters,
  assignClientToMember
}) => {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
      <div className="overflow-x-auto">
        {matrixViewMode === 'MEMBERS' ? (
          /* =========================================================================
             MEMBER-CENTRIC MATRIX VIEW
             ========================================================================= */
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              {/* Category Group Header Row */}
              <tr className="border-b border-slate-200 bg-slate-100/70 text-slate-600 uppercase text-[10px] font-bold tracking-wider font-mono">
                <th colSpan={2} className="py-2.5 px-4 border-r border-slate-200">
                  <div className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Team Member Identity & Delegations</span>
                  </div>
                </th>
                <th colSpan={6} className="py-2.5 px-4 border-r border-slate-200 bg-indigo-50/70 text-indigo-900 text-center">
                  <div className="flex items-center justify-center gap-1.5">
                    <PieChart className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Granular Portfolio Actions (Client Delegation)</span>
                  </div>
                </th>
                <th colSpan={3} className="py-2.5 px-4 border-r border-slate-200 bg-slate-50 text-slate-700 text-center">
                  Cross-Functional Operations
                </th>
                <th className="py-2.5 px-4 text-center">
                  Simulation
                </th>
              </tr>

              {/* Individual Column Header Row */}
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-semibold text-[10px] uppercase tracking-wider">
                <th className="py-3 px-4 min-w-[230px]">Member, Role & Assigned Clients</th>
                <th className="py-3 px-3 min-w-[145px] border-r border-slate-200">Preset Template</th>
                
                {/* Portfolio Action Columns */}
                <th className="py-3 px-3 text-center bg-indigo-50/40 min-w-[95px]" title="Create and allocate new holdings on behalf of clients">
                  <div className="flex flex-col items-center gap-0.5">
                    <Plus className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Add Asset</span>
                  </div>
                </th>
                <th className="py-3 px-3 text-center bg-indigo-50/40 min-w-[95px]" title="Modify allocation amounts, targets, and notes">
                  <div className="flex flex-col items-center gap-0.5">
                    <Edit className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Edit Asset</span>
                  </div>
                </th>
                <th className="py-3 px-3 text-center bg-indigo-50/40 min-w-[95px]" title="Liquidate and remove client portfolio holdings">
                  <div className="flex flex-col items-center gap-0.5">
                    <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                    <span>Delete Asset</span>
                  </div>
                </th>
                <th className="py-3 px-3 text-center bg-indigo-50/40 min-w-[95px]" title="Execute target rebalance calculations">
                  <div className="flex flex-col items-center gap-0.5">
                    <ArrowRightLeft className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Rebalance</span>
                  </div>
                </th>
                <th className="py-3 px-3 text-center bg-indigo-50/40 min-w-[95px]" title="Change status: Active, Draft, Locked">
                  <div className="flex flex-col items-center gap-0.5">
                    <ToggleLeft className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Asset Status</span>
                  </div>
                </th>
                <th className="py-3 px-3 text-center bg-indigo-50/40 min-w-[95px] border-r border-slate-200" title="Inspect raw PostgreSQL JSONB metadata">
                  <div className="flex flex-col items-center gap-0.5">
                    <Database className="w-3.5 h-3.5 text-indigo-600" />
                    <span>JSONB Data</span>
                  </div>
                </th>

                {/* Auxiliary Rights */}
                <th className="py-3 px-3 text-center min-w-[90px]" title="Issue and adjust client invoices">
                  <div className="flex flex-col items-center gap-0.5">
                    <FileText className="w-3.5 h-3.5 text-slate-600" />
                    <span>Invoicing</span>
                  </div>
                </th>
                <th className="py-3 px-3 text-center min-w-[90px]" title="Autonomous bank statement reconciliation">
                  <div className="flex flex-col items-center gap-0.5">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                    <span>AI Reconcile</span>
                  </div>
                </th>
                <th className="py-3 px-3 text-center min-w-[90px] border-r border-slate-200" title="Query PostgreSQL JSONB directly">
                  <div className="flex flex-col items-center gap-0.5">
                    <Terminal className="w-3.5 h-3.5 text-slate-600" />
                    <span>SQL Lab</span>
                  </div>
                </th>

                {/* Test & Simulation */}
                <th className="py-3 px-4 text-center min-w-[120px]">Active Test</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-12 text-center bg-slate-50/50">
                    <div className="max-w-sm mx-auto flex flex-col items-center text-slate-400">
                      <Search className="w-8 h-8 text-slate-300 mb-2 stroke-[1.5]" />
                      <p className="text-xs font-semibold text-slate-700">No team members match your filter criteria</p>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Try clearing search terms, client filters, or active entitlement restrictions.
                      </p>
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={resetMatrixFilters}
                          className="mt-3.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3 text-indigo-600" />
                          <span>Reset all filters</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredMembers.map((member) => {
                  const isSimulated = activeMemberId === member.id && userRole === 'MEMBER';
                  const portfolioRightsCount = [
                    member.rights.canAddPortfolioItems,
                    member.rights.canEditPortfolio,
                    member.rights.canDeletePortfolioItems,
                    member.rights.canRebalancePortfolio,
                    member.rights.canManageAssetStatus,
                    member.rights.canInspectJsonbMetadata,
                  ].filter(Boolean).length;

                  // Find assigned client objects for this member
                  const assignedClients = clients.filter((c) => c.assignedMemberId === member.id);

                  return (
                    <tr key={member.id} className={`hover:bg-slate-50/80 transition-colors ${isSimulated ? 'bg-indigo-50/30' : ''}`}>
                      {/* Member Identity & Client Badges */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-start gap-3">
                          <div className={`w-8 h-8 rounded-full font-bold flex items-center justify-center text-xs flex-shrink-0 mt-0.5 ${
                            isSimulated 
                              ? 'bg-indigo-600 text-white shadow-xs ring-2 ring-indigo-300'
                              : 'bg-slate-100 text-slate-700'
                          }`}>
                            {member.name.split(' ').map(n => n[0]).join('')}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-900 truncate font-headline">{member.name}</span>
                              {isSimulated && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-indigo-600 text-white">
                                  ACTIVE
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">{member.roleTitle} &bull; <span className="font-mono text-slate-400">{member.email}</span></div>
                            
                            {/* Interactive Assigned Client Tags */}
                            <div className="flex flex-wrap items-center gap-1 mt-1.5">
                              {assignedClients.length > 0 ? (
                                assignedClients.map((cl) => {
                                  const isCurrentClientFilter = matrixClientFilter === cl.id;
                                  return (
                                    <button
                                      key={cl.id}
                                      type="button"
                                      onClick={() => setMatrixClientFilter(isCurrentClientFilter ? 'ALL' : cl.id)}
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium transition-all cursor-pointer ${
                                        isCurrentClientFilter
                                          ? 'bg-indigo-600 text-white font-semibold shadow-2xs'
                                          : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200/80'
                                      }`}
                                      title={`Filter matrix to ${cl.name} (${formatCurrencyAmount(cl.totalAum)})`}
                                    >
                                      <Building2 className="w-2.5 h-2.5" />
                                      <span className="truncate max-w-[110px]">{cl.name}</span>
                                    </button>
                                  );
                                })
                              ) : (
                                <span className="text-[10px] text-slate-400 italic">No assigned clients</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Preset Selector */}
                      <td className="py-3.5 px-3 border-r border-slate-200">
                        <select
                          aria-label={`Security template for ${member.name}`}
                          disabled={userRole !== 'ADMIN'}
                          onChange={(e) => {
                            if (e.target.value) {
                              applyMemberPreset(member.id, e.target.value as any);
                              setPermissionAuditLog((prev) => [
                                {
                                  id: `log-${Date.now()}`,
                                  timestamp: new Date().toISOString().replace('T', ' ').substring(0, 16),
                                  memberName: member.name,
                                  rightKey: `Preset: ${e.target.value}`,
                                  granted: true,
                                },
                                ...prev.slice(0, 14),
                              ]);
                            }
                          }}
                          defaultValue=""
                          className="w-full text-[11px] font-medium py-1 px-2 rounded border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-indigo-500 cursor-pointer"
                        >
                          <option value="" disabled>Apply Preset...</option>
                          <option value="PORTFOLIO_MANAGER">Portfolio Manager</option>
                          <option value="TRADING_SPECIALIST">Trading Specialist</option>
                          <option value="OPERATIONS_ANALYST">Operations Analyst</option>
                          <option value="RESTRICTED">Restricted (Read-Only)</option>
                        </select>
                        <div className="mt-1 text-[10px] font-mono text-indigo-600 font-semibold">
                          {portfolioRightsCount}/6 Portfolio Rights
                        </div>
                      </td>

                      {/* 1. Add Asset Holding */}
                      <td className="py-3.5 px-3 text-center bg-indigo-50/20">
                        <button
                          type="button"
                          onClick={() => handleToggleRight(member.id, member.name, 'canAddPortfolioItems', member.rights.canAddPortfolioItems)}
                          disabled={userRole !== 'ADMIN'}
                          title={`${member.rights.canAddPortfolioItems ? 'Revoke' : 'Grant'} Add Asset Holding for ${member.name}`}
                          className={`w-9 h-5 inline-flex items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                            member.rights.canAddPortfolioItems ? 'bg-indigo-600' : 'bg-slate-200'
                          } ${userRole === 'ADMIN' ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                        >
                          <span
                            className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                              member.rights.canAddPortfolioItems ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </td>

                      {/* 2. Edit Asset Holding */}
                      <td className="py-3.5 px-3 text-center bg-indigo-50/20">
                        <button
                          type="button"
                          onClick={() => handleToggleRight(member.id, member.name, 'canEditPortfolio', member.rights.canEditPortfolio)}
                          disabled={userRole !== 'ADMIN'}
                          title={`${member.rights.canEditPortfolio ? 'Revoke' : 'Grant'} Edit Asset Holding for ${member.name}`}
                          className={`w-9 h-5 inline-flex items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                            member.rights.canEditPortfolio ? 'bg-indigo-600' : 'bg-slate-200'
                          } ${userRole === 'ADMIN' ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                        >
                          <span
                            className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                              member.rights.canEditPortfolio ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </td>

                      {/* 3. Delete Asset Holding */}
                      <td className="py-3.5 px-3 text-center bg-indigo-50/20">
                        <button
                          type="button"
                          onClick={() => handleToggleRight(member.id, member.name, 'canDeletePortfolioItems', member.rights.canDeletePortfolioItems)}
                          disabled={userRole !== 'ADMIN'}
                          title={`${member.rights.canDeletePortfolioItems ? 'Revoke' : 'Grant'} Delete Asset Holding for ${member.name}`}
                          className={`w-9 h-5 inline-flex items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                            member.rights.canDeletePortfolioItems ? 'bg-rose-600' : 'bg-slate-200'
                          } ${userRole === 'ADMIN' ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                        >
                          <span
                            className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                              member.rights.canDeletePortfolioItems ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </td>

                      {/* 4. Rebalance Portfolio */}
                      <td className="py-3.5 px-3 text-center bg-indigo-50/20">
                        <button
                          type="button"
                          onClick={() => handleToggleRight(member.id, member.name, 'canRebalancePortfolio', member.rights.canRebalancePortfolio)}
                          disabled={userRole !== 'ADMIN'}
                          title={`${member.rights.canRebalancePortfolio ? 'Revoke' : 'Grant'} Rebalance Portfolio for ${member.name}`}
                          className={`w-9 h-5 inline-flex items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                            member.rights.canRebalancePortfolio ? 'bg-indigo-600' : 'bg-slate-200'
                          } ${userRole === 'ADMIN' ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                        >
                          <span
                            className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                              member.rights.canRebalancePortfolio ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </td>

                      {/* 5. Asset Status Control */}
                      <td className="py-3.5 px-3 text-center bg-indigo-50/20">
                        <button
                          type="button"
                          onClick={() => handleToggleRight(member.id, member.name, 'canManageAssetStatus', member.rights.canManageAssetStatus)}
                          disabled={userRole !== 'ADMIN'}
                          title={`${member.rights.canManageAssetStatus ? 'Revoke' : 'Grant'} Asset Status Control for ${member.name}`}
                          className={`w-9 h-5 inline-flex items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                            member.rights.canManageAssetStatus ? 'bg-indigo-600' : 'bg-slate-200'
                          } ${userRole === 'ADMIN' ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                        >
                          <span
                            className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                              member.rights.canManageAssetStatus ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </td>

                      {/* 6. JSONB Schema Inspection */}
                      <td className="py-3.5 px-3 text-center bg-indigo-50/20 border-r border-slate-200">
                        <button
                          type="button"
                          onClick={() => handleToggleRight(member.id, member.name, 'canInspectJsonbMetadata', member.rights.canInspectJsonbMetadata)}
                          disabled={userRole !== 'ADMIN'}
                          title={`${member.rights.canInspectJsonbMetadata ? 'Revoke' : 'Grant'} JSONB Schema Inspection for ${member.name}`}
                          className={`w-9 h-5 inline-flex items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                            member.rights.canInspectJsonbMetadata ? 'bg-indigo-600' : 'bg-slate-200'
                          } ${userRole === 'ADMIN' ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                        >
                          <span
                            className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                              member.rights.canInspectJsonbMetadata ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </td>

                      {/* Auxiliary 7: Invoicing */}
                      <td className="py-3.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleRight(member.id, member.name, 'canManageInvoices', member.rights.canManageInvoices)}
                          disabled={userRole !== 'ADMIN'}
                          title={`${member.rights.canManageInvoices ? 'Revoke' : 'Grant'} Invoicing for ${member.name}`}
                          className={`w-9 h-5 inline-flex items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                            member.rights.canManageInvoices ? 'bg-slate-800' : 'bg-slate-200'
                          } ${userRole === 'ADMIN' ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                        >
                          <span
                            className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                              member.rights.canManageInvoices ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </td>

                      {/* Auxiliary 8: AI Reconcile */}
                      <td className="py-3.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleRight(member.id, member.name, 'canReconcileFeeds', member.rights.canReconcileFeeds)}
                          disabled={userRole !== 'ADMIN'}
                          title={`${member.rights.canReconcileFeeds ? 'Revoke' : 'Grant'} AI Reconcile for ${member.name}`}
                          className={`w-9 h-5 inline-flex items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                            member.rights.canReconcileFeeds ? 'bg-slate-800' : 'bg-slate-200'
                          } ${userRole === 'ADMIN' ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                        >
                          <span
                            className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                              member.rights.canReconcileFeeds ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </td>

                      {/* Auxiliary 9: SQL Lab */}
                      <td className="py-3.5 px-3 text-center border-r border-slate-200">
                        <button
                          type="button"
                          onClick={() => handleToggleRight(member.id, member.name, 'canViewPostgresLab', member.rights.canViewPostgresLab)}
                          disabled={userRole !== 'ADMIN'}
                          title={`${member.rights.canViewPostgresLab ? 'Revoke' : 'Grant'} SQL Lab Access for ${member.name}`}
                          className={`w-9 h-5 inline-flex items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                            member.rights.canViewPostgresLab ? 'bg-slate-800' : 'bg-slate-200'
                          } ${userRole === 'ADMIN' ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                        >
                          <span
                            className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                              member.rights.canViewPostgresLab ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </td>

                      {/* Active Simulation Column */}
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => {
                            setUserRole('MEMBER');
                            setActiveMemberId(member.id);
                            if (assignedClients.length > 0) {
                              setActiveClientId(assignedClients[0].id);
                            }
                            setCurrentScreen('portfolio');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition-colors shadow-2xs cursor-pointer"
                          title={`Switch to ${member.name} and test portfolio permissions live`}
                        >
                          <span>Test Portal</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        ) : (
          /* =========================================================================
             CLIENT-CENTRIC MATRIX VIEW
             ========================================================================= */
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              {/* Category Group Header Row */}
              <tr className="border-b border-slate-200 bg-slate-100/70 text-slate-600 uppercase text-[10px] font-bold tracking-wider font-mono">
                <th colSpan={2} className="py-2.5 px-4 border-r border-slate-200">
                  <div className="flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Institutional Client Account & Assigned RM</span>
                  </div>
                </th>
                <th colSpan={6} className="py-2.5 px-4 border-r border-slate-200 bg-indigo-50/70 text-indigo-900 text-center">
                  <div className="flex items-center justify-center gap-1.5">
                    <PieChart className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Portfolio Delegation Rights on Client Holdings</span>
                  </div>
                </th>
                <th colSpan={3} className="py-2.5 px-4 border-r border-slate-200 bg-slate-50 text-slate-700 text-center">
                  Operational Scope
                </th>
                <th className="py-2.5 px-4 text-center">
                  Live Action
                </th>
              </tr>

              {/* Individual Column Header Row */}
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-semibold text-[10px] uppercase tracking-wider">
                <th className="py-3 px-4 min-w-[220px]">Institutional Client & AUM</th>
                <th className="py-3 px-3 min-w-[190px] border-r border-slate-200">Relationship Manager</th>
                
                {/* Portfolio Action Columns */}
                <th className="py-3 px-3 text-center bg-indigo-50/40 min-w-[95px]" title="Create and allocate new holdings on behalf of clients">
                  <div className="flex flex-col items-center gap-0.5">
                    <Plus className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Add Asset</span>
                  </div>
                </th>
                <th className="py-3 px-3 text-center bg-indigo-50/40 min-w-[95px]" title="Modify allocation amounts, targets, and notes">
                  <div className="flex flex-col items-center gap-0.5">
                    <Edit className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Edit Asset</span>
                  </div>
                </th>
                <th className="py-3 px-3 text-center bg-indigo-50/40 min-w-[95px]" title="Liquidate and remove client portfolio holdings">
                  <div className="flex flex-col items-center gap-0.5">
                    <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                    <span>Delete Asset</span>
                  </div>
                </th>
                <th className="py-3 px-3 text-center bg-indigo-50/40 min-w-[95px]" title="Execute target rebalance calculations">
                  <div className="flex flex-col items-center gap-0.5">
                    <ArrowRightLeft className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Rebalance</span>
                  </div>
                </th>
                <th className="py-3 px-3 text-center bg-indigo-50/40 min-w-[95px]" title="Change status: Active, Draft, Locked">
                  <div className="flex flex-col items-center gap-0.5">
                    <ToggleLeft className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Asset Status</span>
                  </div>
                </th>
                <th className="py-3 px-3 text-center bg-indigo-50/40 min-w-[95px] border-r border-slate-200" title="Inspect raw PostgreSQL JSONB metadata">
                  <div className="flex flex-col items-center gap-0.5">
                    <Database className="w-3.5 h-3.5 text-indigo-600" />
                    <span>JSONB Data</span>
                  </div>
                </th>

                {/* Auxiliary Rights */}
                <th className="py-3 px-3 text-center min-w-[90px]" title="Issue and adjust client invoices">
                  <div className="flex flex-col items-center gap-0.5">
                    <FileText className="w-3.5 h-3.5 text-slate-600" />
                    <span>Invoicing</span>
                  </div>
                </th>
                <th className="py-3 px-3 text-center min-w-[90px]" title="Autonomous bank statement reconciliation">
                  <div className="flex flex-col items-center gap-0.5">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                    <span>AI Reconcile</span>
                  </div>
                </th>
                <th className="py-3 px-3 text-center min-w-[90px] border-r border-slate-200" title="Query PostgreSQL JSONB directly">
                  <div className="flex flex-col items-center gap-0.5">
                    <Terminal className="w-3.5 h-3.5 text-slate-600" />
                    <span>SQL Lab</span>
                  </div>
                </th>

                {/* Live Client Test */}
                <th className="py-3 px-4 text-center min-w-[130px]">Portal Simulation</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {filteredClients.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-12 text-center bg-slate-50/50">
                    <div className="max-w-sm mx-auto flex flex-col items-center text-slate-400">
                      <Building2 className="w-8 h-8 text-slate-300 mb-2 stroke-[1.5]" />
                      <p className="text-xs font-semibold text-slate-700">No institutional clients match your filter criteria</p>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Adjust your search query, role filter, or reset all active matrix filters.
                      </p>
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={resetMatrixFilters}
                          className="mt-3.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3 text-indigo-600" />
                          <span>Reset all filters</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredClients.map((client) => {
                  const assignedMember = members.find((m) => m.id === client.assignedMemberId);
                  const isSimulated = activeMemberId === client.assignedMemberId && userRole === 'MEMBER';

                  const portfolioRightsCount = assignedMember
                    ? [
                        assignedMember.rights.canAddPortfolioItems,
                        assignedMember.rights.canEditPortfolio,
                        assignedMember.rights.canDeletePortfolioItems,
                        assignedMember.rights.canRebalancePortfolio,
                        assignedMember.rights.canManageAssetStatus,
                        assignedMember.rights.canInspectJsonbMetadata,
                      ].filter(Boolean).length
                    : 0;

                  return (
                    <tr key={client.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Client Account Identity */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-start gap-3">
                          <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center justify-center font-bold text-xs flex-shrink-0 mt-0.5">
                            <Building2 className="w-4 h-4 text-indigo-600" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-900 truncate font-headline">{client.name}</span>
                              <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${
                                client.kycVerified ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}>
                                {client.kycVerified ? 'KYC VERIFIED' : 'KYC PENDING'}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              Tier: <span className="font-semibold text-slate-700">{client.tier}</span> &bull; <span className="font-mono text-slate-400">{client.contactEmail}</span>
                            </div>
                            <div className="text-[11px] font-mono font-bold text-indigo-900 mt-0.5">
                              AUM: {formatCurrencyAmount(client.totalAum)}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Assigned Relationship Manager (with inline Re-assignment) */}
                      <td className="py-3.5 px-3 border-r border-slate-200">
                        {assignedMember ? (
                          <div>
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded-full bg-slate-200 text-slate-700 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                                {assignedMember.name.split(' ').map(n => n[0]).join('')}
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-800 truncate">{assignedMember.name}</div>
                                <div className="text-[10px] text-slate-400 truncate">{assignedMember.roleTitle}</div>
                              </div>
                            </div>

                            {/* Manager Reassignment Dropdown (ADMIN only) */}
                            {userRole === 'ADMIN' && (
                              <div className="mt-1.5">
                                <select
                                  aria-label={`Reassign manager for ${client.name}`}
                                  value={client.assignedMemberId || ''}
                                  onChange={(e) => {
                                    assignClientToMember(client.id, e.target.value);
                                    const newMgr = members.find((m) => m.id === e.target.value);
                                    setPermissionAuditLog((prev) => [
                                      {
                                        id: `log-${Date.now()}`,
                                        timestamp: new Date().toISOString().replace('T', ' ').substring(0, 16),
                                        memberName: newMgr?.name || e.target.value,
                                        rightKey: `Reassigned Manager for ${client.name}`,
                                        granted: true,
                                      },
                                      ...prev.slice(0, 14),
                                    ]);
                                  }}
                                  className="w-full text-[10px] font-medium py-1 px-1.5 rounded border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-indigo-500 cursor-pointer"
                                >
                                  {members.map((m) => (
                                    <option key={m.id} value={m.id}>
                                      Reassign: {m.name} ({m.roleTitle})
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            <div className="mt-1 text-[10px] font-mono text-indigo-600 font-semibold">
                              {portfolioRightsCount}/6 Rights Delegated
                            </div>
                          </div>
                        ) : (
                          <div className="text-slate-400 italic text-xs">Unassigned</div>
                        )}
                      </td>

                      {/* If no assigned member, display locked placeholders */}
                      {!assignedMember ? (
                        <td colSpan={10} className="py-3.5 px-4 text-center text-slate-400 bg-slate-50/40 italic">
                          Assign a relationship manager to configure permissions
                        </td>
                      ) : (
                        <>
                          {/* 1. Add Asset Holding */}
                          <td className="py-3.5 px-3 text-center bg-indigo-50/20">
                            <button
                              type="button"
                              onClick={() => handleToggleRight(assignedMember.id, assignedMember.name, 'canAddPortfolioItems', assignedMember.rights.canAddPortfolioItems)}
                              disabled={userRole !== 'ADMIN'}
                              title={`${assignedMember.rights.canAddPortfolioItems ? 'Revoke' : 'Grant'} Add Asset Holding for ${assignedMember.name} on ${client.name}`}
                              className={`w-9 h-5 inline-flex items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                                assignedMember.rights.canAddPortfolioItems ? 'bg-indigo-600' : 'bg-slate-200'
                              } ${userRole === 'ADMIN' ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                            >
                              <span
                                className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                                  assignedMember.rights.canAddPortfolioItems ? 'translate-x-4' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </td>

                          {/* 2. Edit Asset Holding */}
                          <td className="py-3.5 px-3 text-center bg-indigo-50/20">
                            <button
                              type="button"
                              onClick={() => handleToggleRight(assignedMember.id, assignedMember.name, 'canEditPortfolio', assignedMember.rights.canEditPortfolio)}
                              disabled={userRole !== 'ADMIN'}
                              title={`${assignedMember.rights.canEditPortfolio ? 'Revoke' : 'Grant'} Edit Asset Holding for ${assignedMember.name} on ${client.name}`}
                              className={`w-9 h-5 inline-flex items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                                assignedMember.rights.canEditPortfolio ? 'bg-indigo-600' : 'bg-slate-200'
                              } ${userRole === 'ADMIN' ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                            >
                              <span
                                className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                                  assignedMember.rights.canEditPortfolio ? 'translate-x-4' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </td>

                          {/* 3. Delete Asset Holding */}
                          <td className="py-3.5 px-3 text-center bg-indigo-50/20">
                            <button
                              type="button"
                              onClick={() => handleToggleRight(assignedMember.id, assignedMember.name, 'canDeletePortfolioItems', assignedMember.rights.canDeletePortfolioItems)}
                              disabled={userRole !== 'ADMIN'}
                              title={`${assignedMember.rights.canDeletePortfolioItems ? 'Revoke' : 'Grant'} Delete Asset Holding for ${assignedMember.name} on ${client.name}`}
                              className={`w-9 h-5 inline-flex items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                                assignedMember.rights.canDeletePortfolioItems ? 'bg-rose-600' : 'bg-slate-200'
                              } ${userRole === 'ADMIN' ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                            >
                              <span
                                className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                                  assignedMember.rights.canDeletePortfolioItems ? 'translate-x-4' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </td>

                          {/* 4. Rebalance Portfolio */}
                          <td className="py-3.5 px-3 text-center bg-indigo-50/20">
                            <button
                              type="button"
                              onClick={() => handleToggleRight(assignedMember.id, assignedMember.name, 'canRebalancePortfolio', assignedMember.rights.canRebalancePortfolio)}
                              disabled={userRole !== 'ADMIN'}
                              title={`${assignedMember.rights.canRebalancePortfolio ? 'Revoke' : 'Grant'} Rebalance Portfolio for ${assignedMember.name} on ${client.name}`}
                              className={`w-9 h-5 inline-flex items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                                assignedMember.rights.canRebalancePortfolio ? 'bg-indigo-600' : 'bg-slate-200'
                              } ${userRole === 'ADMIN' ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                            >
                              <span
                                className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                                  assignedMember.rights.canRebalancePortfolio ? 'translate-x-4' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </td>

                          {/* 5. Asset Status Control */}
                          <td className="py-3.5 px-3 text-center bg-indigo-50/20">
                            <button
                              type="button"
                              onClick={() => handleToggleRight(assignedMember.id, assignedMember.name, 'canManageAssetStatus', assignedMember.rights.canManageAssetStatus)}
                              disabled={userRole !== 'ADMIN'}
                              title={`${assignedMember.rights.canManageAssetStatus ? 'Revoke' : 'Grant'} Asset Status Control for ${assignedMember.name} on ${client.name}`}
                              className={`w-9 h-5 inline-flex items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                                assignedMember.rights.canManageAssetStatus ? 'bg-indigo-600' : 'bg-slate-200'
                              } ${userRole === 'ADMIN' ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                            >
                              <span
                                className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                                  assignedMember.rights.canManageAssetStatus ? 'translate-x-4' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </td>

                          {/* 6. JSONB Schema Inspection */}
                          <td className="py-3.5 px-3 text-center bg-indigo-50/20 border-r border-slate-200">
                            <button
                              type="button"
                              onClick={() => handleToggleRight(assignedMember.id, assignedMember.name, 'canInspectJsonbMetadata', assignedMember.rights.canInspectJsonbMetadata)}
                              disabled={userRole !== 'ADMIN'}
                              title={`${assignedMember.rights.canInspectJsonbMetadata ? 'Revoke' : 'Grant'} JSONB Schema Inspection for ${assignedMember.name} on ${client.name}`}
                              className={`w-9 h-5 inline-flex items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                                assignedMember.rights.canInspectJsonbMetadata ? 'bg-indigo-600' : 'bg-slate-200'
                              } ${userRole === 'ADMIN' ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                            >
                              <span
                                className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                                  assignedMember.rights.canInspectJsonbMetadata ? 'translate-x-4' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </td>

                          {/* Auxiliary 7: Invoicing */}
                          <td className="py-3.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleRight(assignedMember.id, assignedMember.name, 'canManageInvoices', assignedMember.rights.canManageInvoices)}
                              disabled={userRole !== 'ADMIN'}
                              title={`${assignedMember.rights.canManageInvoices ? 'Revoke' : 'Grant'} Invoicing for ${assignedMember.name} on ${client.name}`}
                              className={`w-9 h-5 inline-flex items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                                assignedMember.rights.canManageInvoices ? 'bg-slate-800' : 'bg-slate-200'
                              } ${userRole === 'ADMIN' ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                            >
                              <span
                                className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                                  assignedMember.rights.canManageInvoices ? 'translate-x-4' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </td>

                          {/* Auxiliary 8: AI Reconcile */}
                          <td className="py-3.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleRight(assignedMember.id, assignedMember.name, 'canReconcileFeeds', assignedMember.rights.canReconcileFeeds)}
                              disabled={userRole !== 'ADMIN'}
                              title={`${assignedMember.rights.canReconcileFeeds ? 'Revoke' : 'Grant'} AI Reconcile for ${assignedMember.name} on ${client.name}`}
                              className={`w-9 h-5 inline-flex items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                                assignedMember.rights.canReconcileFeeds ? 'bg-slate-800' : 'bg-slate-200'
                              } ${userRole === 'ADMIN' ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                            >
                              <span
                                className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                                  assignedMember.rights.canReconcileFeeds ? 'translate-x-4' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </td>

                          {/* Auxiliary 9: SQL Lab */}
                          <td className="py-3.5 px-3 text-center border-r border-slate-200">
                            <button
                              type="button"
                              onClick={() => handleToggleRight(assignedMember.id, assignedMember.name, 'canViewPostgresLab', assignedMember.rights.canViewPostgresLab)}
                              disabled={userRole !== 'ADMIN'}
                              title={`${assignedMember.rights.canViewPostgresLab ? 'Revoke' : 'Grant'} SQL Lab Access for ${assignedMember.name} on ${client.name}`}
                              className={`w-9 h-5 inline-flex items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                                assignedMember.rights.canViewPostgresLab ? 'bg-slate-800' : 'bg-slate-200'
                              } ${userRole === 'ADMIN' ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                            >
                              <span
                                className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                                  assignedMember.rights.canViewPostgresLab ? 'translate-x-4' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </td>

                          {/* Live Simulation Column */}
                          <td className="py-3.5 px-4 text-center">
                            <button
                              onClick={() => {
                                setUserRole('MEMBER');
                                setActiveMemberId(assignedMember.id);
                                setActiveClientId(client.id);
                                setCurrentScreen('portfolio');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition-colors shadow-2xs cursor-pointer"
                              title={`Simulate ${assignedMember.name} operating on ${client.name} in Portfolio Portal`}
                            >
                              <span>Test as RM</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Matrix Status Bar */}
      <div className="bg-slate-50 px-4 py-2.5 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-500 gap-2">
        <div className="flex items-center gap-2">
          <Shield className="w-3.5 h-3.5 text-indigo-600" />
          <span>
            {matrixViewMode === 'MEMBERS' 
              ? <>Auditing <strong>{filteredMembers.length} team members</strong> across portfolio, invoicing, and reconciliation policies.</>
              : <>Auditing <strong>{filteredClients.length} institutional client accounts</strong> and their delegated relationship managers.</>
            }
          </span>
        </div>
        <div className="font-mono text-slate-600 flex items-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span>Matrix Engine: <strong className="text-slate-900">v2.5.0-RBAC</strong></span>
        </div>
      </div>
    </div>
  );
};
