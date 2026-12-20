import React, { useState } from 'react';
import { useLedgerStore } from '../store/useLedgerStore';
import { ClientStatus, AlertSeverity, NotificationChannel, MemberRights } from '../types';
import { PermissionsMatrixTable } from '../components/admin/PermissionsMatrixTable';
import { 
  ShieldAlert, 
  BellRing, 
  Users, 
  UserCheck, 
  Key, 
  Sliders, 
  Send, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  Plus, 
  Edit, 
  ToggleLeft, 
  ToggleRight, 
  Mail, 
  MessageSquare, 
  Smartphone, 
  Lock,
  Building2,
  Trash2,
  Check,
  X,
  ShieldCheck,
  PieChart,
  ArrowRightLeft,
  Database,
  Search,
  FileText,
  Sparkles,
  Terminal,
  SlidersHorizontal,
  RefreshCw,
  Info,
  ExternalLink,
  Shield,
  CheckCircle,
  Filter,
  Layers,
  User,
  Briefcase
} from 'lucide-react';

export default function AdminCenterScreen() {
  const { 
    userRole, 
    setUserRole, 
    alertRules, 
    updateAlertRule, 
    toggleAlertRule, 
    waitingList, 
    updateWaitingListItemStatus, 
    updateWaitingListPriority, 
    notifyWaitingListClient, 
    addWaitingListItem, 
    clients, 
    updateClientStatus, 
    assignClientToMember, 
    members, 
    updateMemberRights,
    applyMemberPreset,
    batchUpdateAllMembersRight,
    activeMemberId,
    setActiveMemberId,
    setActiveClientId,
    setCurrentScreen,
    formatCurrencyAmount 
  } = useLedgerStore();

  const [activeTab, setActiveTab] = useState<'alerts' | 'waitingList' | 'clients' | 'members'>('alerts');

  // Access Permissions Matrix Search & Filter State
  const [matrixSearchQuery, setMatrixSearchQuery] = useState('');
  const [matrixClientFilter, setMatrixClientFilter] = useState<string>('ALL');
  const [matrixRoleFilter, setMatrixRoleFilter] = useState<string>('ALL');
  const [matrixRightFilter, setMatrixRightFilter] = useState<string>('ALL');
  const [matrixViewMode, setMatrixViewMode] = useState<'MEMBERS' | 'CLIENTS'>('MEMBERS');

  // Unique member roles for filter dropdown
  const memberRoles = Array.from(new Set(members.map((m) => m.roleTitle)));

  // Permission / Entitlement options for filter dropdown
  const PERMISSION_FILTER_OPTIONS: Array<{ key: string; label: string; rightKey?: keyof MemberRights }> = [
    { key: 'ALL', label: 'All Entitlements' },
    { key: 'canAddPortfolioItems', label: 'Can Add Assets', rightKey: 'canAddPortfolioItems' },
    { key: 'canEditPortfolio', label: 'Can Edit Assets', rightKey: 'canEditPortfolio' },
    { key: 'canDeletePortfolioItems', label: 'Can Delete Assets (High Risk)', rightKey: 'canDeletePortfolioItems' },
    { key: 'canRebalancePortfolio', label: 'Can Rebalance Portfolio', rightKey: 'canRebalancePortfolio' },
    { key: 'canManageAssetStatus', label: 'Can Manage Asset Status', rightKey: 'canManageAssetStatus' },
    { key: 'canInspectJsonbMetadata', label: 'Can Inspect JSONB Schema', rightKey: 'canInspectJsonbMetadata' },
    { key: 'canManageInvoices', label: 'Can Issue Invoices', rightKey: 'canManageInvoices' },
    { key: 'canReconcileFeeds', label: 'Can AI Reconcile', rightKey: 'canReconcileFeeds' },
    { key: 'canViewPostgresLab', label: 'Can Access SQL Lab', rightKey: 'canViewPostgresLab' },
  ];

  const getMemberClients = (memberId: string) => {
    return clients.filter((c) => c.assignedMemberId === memberId);
  };

  const hasActiveFilters =
    Boolean(matrixSearchQuery.trim()) ||
    matrixClientFilter !== 'ALL' ||
    matrixRoleFilter !== 'ALL' ||
    matrixRightFilter !== 'ALL';

  const resetMatrixFilters = () => {
    setMatrixSearchQuery('');
    setMatrixClientFilter('ALL');
    setMatrixRoleFilter('ALL');
    setMatrixRightFilter('ALL');
  };

  // Filtered Members calculation
  const filteredMembers = members.filter((member) => {
    const memberClients = getMemberClients(member.id);

    // 1. Text Search across member name, role, email, and assigned client details
    if (matrixSearchQuery.trim()) {
      const q = matrixSearchQuery.toLowerCase().trim();
      const matchesMember =
        member.name.toLowerCase().includes(q) ||
        member.email.toLowerCase().includes(q) ||
        member.roleTitle.toLowerCase().includes(q);
      const matchesClient = memberClients.some(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.contactEmail.toLowerCase().includes(q) ||
          c.tier.toLowerCase().includes(q) ||
          c.status.toLowerCase().includes(q)
      );
      if (!matchesMember && !matchesClient) return false;
    }

    // 2. Client Filter: only include member if assigned to selected client
    if (matrixClientFilter !== 'ALL') {
      const hasSelectedClient = memberClients.some((c) => c.id === matrixClientFilter);
      if (!hasSelectedClient) return false;
    }

    // 3. Role Filter
    if (matrixRoleFilter !== 'ALL') {
      if (member.roleTitle !== matrixRoleFilter) return false;
    }

    // 4. Entitlement Filter
    if (matrixRightFilter !== 'ALL') {
      if (!member.rights[matrixRightFilter as keyof MemberRights]) return false;
    }

    return true;
  });

  // Filtered Clients calculation (for Client-Centric matrix view)
  const filteredClients = clients.filter((client) => {
    const assignedMember = members.find((m) => m.id === client.assignedMemberId);

    // 1. Text Search across client name, contact email, tier, or assigned manager
    if (matrixSearchQuery.trim()) {
      const q = matrixSearchQuery.toLowerCase().trim();
      const matchesClient =
        client.name.toLowerCase().includes(q) ||
        client.contactEmail.toLowerCase().includes(q) ||
        client.tier.toLowerCase().includes(q) ||
        client.status.toLowerCase().includes(q);
      const matchesMember =
        assignedMember &&
        (assignedMember.name.toLowerCase().includes(q) ||
          assignedMember.email.toLowerCase().includes(q) ||
          assignedMember.roleTitle.toLowerCase().includes(q));
      if (!matchesClient && !matchesMember) return false;
    }

    // 2. Client Filter
    if (matrixClientFilter !== 'ALL') {
      if (client.id !== matrixClientFilter) return false;
    }

    // 3. Role Filter (by assigned member's role)
    if (matrixRoleFilter !== 'ALL') {
      if (!assignedMember || assignedMember.roleTitle !== matrixRoleFilter) return false;
    }

    // 4. Entitlement Filter (by assigned member's rights)
    if (matrixRightFilter !== 'ALL') {
      if (!assignedMember || !assignedMember.rights[matrixRightFilter as keyof MemberRights]) return false;
    }

    return true;
  });

  const [permissionAuditLog, setPermissionAuditLog] = useState<Array<{ id: string; timestamp: string; memberName: string; rightKey: string; granted: boolean }>>([
    { id: 'log-1', timestamp: '2026-09-19 20:15', memberName: 'Elena Vance', rightKey: 'canRebalancePortfolio', granted: true },
    { id: 'log-2', timestamp: '2026-09-19 19:40', memberName: 'Marcus Chen', rightKey: 'canDeletePortfolioItems', granted: false },
    { id: 'log-3', timestamp: '2026-09-19 18:22', memberName: 'Aria Montgomery', rightKey: 'canEditPortfolio', granted: false },
  ]);

  const handleToggleRight = (memberId: string, memberName: string, rightKey: keyof MemberRights, currentValue: boolean) => {
    if (userRole !== 'ADMIN') return;
    const newValue = !currentValue;
    updateMemberRights(memberId, { [rightKey]: newValue });
    setPermissionAuditLog((prev) => [
      {
        id: `log-${Date.now()}`,
        timestamp: new Date().toISOString().replace('T', ' ').substring(0, 16),
        memberName,
        rightKey: String(rightKey),
        granted: newValue,
      },
      ...prev.slice(0, 14),
    ]);
  };

  // Form for New Waiting List Prospect
  const [isAddProspectOpen, setIsAddProspectOpen] = useState(false);
  const [newProspect, setNewProspect] = useState({
    clientName: '',
    contactEmail: '',
    entityType: 'Delaware C-Corp',
    requestedAllocation: 2500000,
    priority: 'HIGH' as const,
    status: 'PENDING_REVIEW' as const,
    notes: '',
  });

  // Handle adding new waiting list prospect
  const handleAddProspect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProspect.clientName || !newProspect.contactEmail) return;

    addWaitingListItem({
      clientName: newProspect.clientName,
      contactEmail: newProspect.contactEmail,
      entityType: newProspect.entityType,
      requestedAllocation: Number(newProspect.requestedAllocation),
      priority: newProspect.priority,
      status: newProspect.status,
      notes: newProspect.notes,
    });

    setIsAddProspectOpen(false);
    setNewProspect({
      clientName: '',
      contactEmail: '',
      entityType: 'Delaware C-Corp',
      requestedAllocation: 2500000,
      priority: 'HIGH',
      status: 'PENDING_REVIEW',
      notes: '',
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-slate-900 text-white p-6 rounded-xl border border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-amber-400 text-slate-950">
              ADMIN CONTROL CENTER
            </span>
            <span className="text-xs text-slate-400 font-mono">
              Enterprise Governance &amp; RBAC Orchestrator
            </span>
          </div>
          <h2 className="text-xl font-bold font-headline mt-1">
            System Administration &amp; Operational Governance
          </h2>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
            Configure system alerts and thresholds, dispatch notifications for working waiting lists, 
            update client verification statuses, and grant functional execution rights to team members.
          </p>
        </div>

        {userRole !== 'ADMIN' && (
          <div className="flex items-center gap-3 bg-amber-500/10 border border-amber-500/30 p-3 rounded-lg">
            <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0" />
            <div className="text-xs">
              <span className="font-semibold text-amber-300 block">Read-Only Simulation</span>
              <span className="text-slate-300">Switch to Admin role to apply modifications.</span>
            </div>
            <button
              onClick={() => setUserRole('ADMIN')}
              className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded transition-colors"
            >
              Become Admin
            </button>
          </div>
        )}
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto pb-px">
        <button
          onClick={() => setActiveTab('alerts')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === 'alerts'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300'
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>1. Alert Adjustments &amp; Thresholds</span>
          <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-slate-100 font-mono">
            {alertRules.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('waitingList')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === 'waitingList'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300'
          }`}
        >
          <BellRing className="w-4 h-4" />
          <span>2. Working Waiting List &amp; Notifications</span>
          <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-amber-100 text-amber-800 font-mono font-bold">
            {waitingList.filter(w => w.status === 'PENDING_REVIEW').length} pending
          </span>
        </button>

        <button
          onClick={() => setActiveTab('clients')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === 'clients'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>3. Change Clients' Status</span>
          <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-slate-100 font-mono">
            {clients.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('members')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === 'members'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>4. Access Permissions Matrix</span>
          <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-indigo-100 text-indigo-800 font-mono font-bold">
            {members.length} members
          </span>
        </button>
      </div>

      {/* TAB 1: Alert Adjustments */}
      {activeTab === 'alerts' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 font-headline">
                Active System Telemetry &amp; Alert Rules
              </h3>
              <p className="text-xs text-slate-500">
                Adjust metric thresholds, severity classifications, and multichannel routing (Email, Slack, SMS, In-App).
              </p>
            </div>
            <span className="text-xs font-mono text-slate-400">
              Admin Exclusive Write-Access
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {alertRules.map((rule) => {
              const channelIcons: Record<NotificationChannel, React.ReactNode> = {
                EMAIL: <Mail className="w-3 h-3" />,
                SLACK: <MessageSquare className="w-3 h-3" />,
                SMS: <Smartphone className="w-3 h-3" />,
                IN_APP: <BellRing className="w-3 h-3" />,
              };

              return (
                <div 
                  key={rule.id}
                  className={`p-5 rounded-xl border transition-all ${
                    rule.enabled 
                      ? 'bg-white border-slate-200 shadow-2xs' 
                      : 'bg-slate-50 border-slate-200 opacity-60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full font-mono ${
                          rule.severity === 'HIGH' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {rule.severity} PRIORITY
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          Triggered: {rule.lastTriggered}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 font-headline mt-1.5">
                        {rule.title}
                      </h4>
                    </div>

                    {/* Enable Toggle */}
                    <button
                      onClick={() => toggleAlertRule(rule.id)}
                      disabled={userRole !== 'ADMIN'}
                      title={rule.enabled ? 'Disable Alert' : 'Enable Alert'}
                      className={`p-1 rounded text-slate-500 hover:text-slate-900 transition-colors ${
                        userRole !== 'ADMIN' ? 'cursor-not-allowed' : 'cursor-pointer'
                      }`}
                    >
                      {rule.enabled ? (
                        <ToggleRight className="w-7 h-7 text-indigo-600" />
                      ) : (
                        <ToggleLeft className="w-7 h-7 text-slate-400" />
                      )}
                    </button>
                  </div>

                  {/* Threshold Value Adjustment */}
                  <div className="mt-4 pt-3 border-t border-slate-100 space-y-3">
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-slate-600 font-medium">Trigger Threshold:</span>
                        <span className="font-mono font-bold text-slate-900">
                          {rule.thresholdValue} {rule.unit}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          step={rule.metric === 'ANOMALY_CONFIDENCE' ? '0.05' : '1'}
                          value={rule.thresholdValue}
                          disabled={userRole !== 'ADMIN'}
                          onChange={(e) => updateAlertRule(rule.id, { thresholdValue: Number(e.target.value) })}
                          className="w-28 px-2.5 py-1 text-xs font-mono font-bold rounded border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-indigo-600"
                        />
                        <span className="text-xs text-slate-500 font-mono">{rule.unit}</span>
                      </div>
                    </div>

                    {/* Severity Adjustment */}
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600">Severity Escalation:</span>
                      <select
                        value={rule.severity}
                        disabled={userRole !== 'ADMIN'}
                        onChange={(e) => updateAlertRule(rule.id, { severity: e.target.value as AlertSeverity })}
                        className="px-2 py-1 text-xs rounded border border-slate-200 bg-white font-medium text-slate-700"
                      >
                        <option value="HIGH">HIGH</option>
                        <option value="MEDIUM">MEDIUM</option>
                        <option value="LOW">LOW</option>
                      </select>
                    </div>

                    {/* Notification Channels */}
                    <div>
                      <span className="text-[11px] text-slate-500 block mb-1">
                        Active Dispatch Channels:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {rule.notificationChannels.map((channel) => (
                          <span
                            key={channel}
                            className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-semibold"
                          >
                            {channelIcons[channel]}
                            {channel}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: Working Waiting List & Notifications */}
      {activeTab === 'waitingList' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 font-headline">
                Working Waiting List &amp; Client Onboarding Queue
              </h3>
              <p className="text-xs text-slate-500">
                Manage prospect allocations, update review status, and dispatch real-time onboarding notifications.
              </p>
            </div>

            <button
              onClick={() => setIsAddProspectOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register Waiting Client</span>
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Client / Organization</th>
                    <th className="py-3 px-4">Entity &amp; Contact</th>
                    <th className="py-3 px-4 text-right">Requested Allocation</th>
                    <th className="py-3 px-4 text-center">Priority</th>
                    <th className="py-3 px-4">Queue Status</th>
                    <th className="py-3 px-4">Onboarding Notes</th>
                    <th className="py-3 px-4 text-right">Admin Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {waitingList.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4 font-semibold text-slate-900">
                        {item.clientName}
                        <div className="text-[10px] text-slate-400 font-mono">
                          Submitted: {item.submittedAt}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="text-slate-800">{item.entityType}</div>
                        <div className="text-[11px] text-slate-400 font-mono">{item.contactEmail}</div>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {formatCurrencyAmount(item.requestedAllocation)}
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        <select
                          value={item.priority}
                          disabled={userRole !== 'ADMIN'}
                          onChange={(e) => updateWaitingListPriority(item.id, e.target.value as any)}
                          className={`text-[10px] font-bold font-mono px-2 py-1 rounded border ${
                            item.priority === 'URGENT'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : item.priority === 'HIGH'
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          <option value="URGENT">URGENT</option>
                          <option value="HIGH">HIGH</option>
                          <option value="NORMAL">NORMAL</option>
                          <option value="LOW">LOW</option>
                        </select>
                      </td>

                      <td className="py-3.5 px-4">
                        <select
                          value={item.status}
                          disabled={userRole !== 'ADMIN'}
                          onChange={(e) => updateWaitingListItemStatus(item.id, e.target.value as any)}
                          className="text-xs px-2.5 py-1 rounded-md border border-slate-200 bg-white font-medium text-slate-800 focus:outline-none"
                        >
                          <option value="PENDING_REVIEW">Pending Review</option>
                          <option value="APPROVED">Approved</option>
                          <option value="NOTIFIED">Notified (Invite Sent)</option>
                          <option value="WAITLISTED">Waitlisted</option>
                          <option value="REJECTED">Rejected</option>
                        </select>
                      </td>

                      <td className="py-3.5 px-4 max-w-xs text-[11px] text-slate-500 truncate" title={item.notes}>
                        {item.notes || '—'}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          onClick={() => notifyWaitingListClient(item.id)}
                          disabled={userRole !== 'ADMIN'}
                          className={`inline-flex items-center gap-1 px-3 py-1 rounded text-xs font-semibold shadow-2xs transition-colors ${
                            item.status === 'NOTIFIED'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200'
                          }`}
                        >
                          <Send className="w-3 h-3" />
                          <span>{item.status === 'NOTIFIED' ? 'Re-Notify' : 'Dispatch Notification'}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Add Prospect Modal */}
          {isAddProspectOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
              <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
                  <div className="flex items-center gap-2">
                    <Plus className="w-5 h-5 text-indigo-600" />
                    <h3 className="text-sm font-bold text-slate-900 font-headline">
                      Register Prospect on Working Waiting List
                    </h3>
                  </div>
                  <button onClick={() => setIsAddProspectOpen(false)} className="text-slate-400 hover:text-slate-700">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleAddProspect} className="p-5 space-y-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Company / Entity Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Nexis BioSystems LLC"
                      value={newProspect.clientName}
                      onChange={(e) => setNewProspect({ ...newProspect, clientName: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Contact Email</label>
                      <input
                        type="email"
                        required
                        placeholder="billing@domain.com"
                        value={newProspect.contactEmail}
                        onChange={(e) => setNewProspect({ ...newProspect, contactEmail: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Entity Type</label>
                      <input
                        type="text"
                        placeholder="Delaware C-Corp / VC"
                        value={newProspect.entityType}
                        onChange={(e) => setNewProspect({ ...newProspect, entityType: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Allocation ($)</label>
                      <input
                        type="number"
                        min="1000"
                        value={newProspect.requestedAllocation}
                        onChange={(e) => setNewProspect({ ...newProspect, requestedAllocation: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Priority</label>
                      <select
                        value={newProspect.priority}
                        onChange={(e) => setNewProspect({ ...newProspect, priority: e.target.value as any })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                      >
                        <option value="URGENT">Urgent</option>
                        <option value="HIGH">High</option>
                        <option value="NORMAL">Normal</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                    <textarea
                      rows={2}
                      placeholder="Onboarding requirements, referral investor..."
                      value={newProspect.notes}
                      onChange={(e) => setNewProspect({ ...newProspect, notes: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setIsAddProspectOpen(false)}
                      className="px-3 py-1.5 rounded border border-slate-200 text-slate-600 font-medium"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded bg-indigo-600 text-white font-semibold hover:bg-indigo-700"
                    >
                      Enqueue Prospect
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Change Clients Status */}
      {activeTab === 'clients' && (
        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 font-headline">
              Client Entities &amp; Status Governance
            </h3>
            <p className="text-xs text-slate-500">
              Change verification status, assign accounts to portfolio managers, and audit KYC compliance.
            </p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Client Organization</th>
                    <th className="py-3 px-4">Tier</th>
                    <th className="py-3 px-4 text-right">Total AUM</th>
                    <th className="py-3 px-4">KYC Compliance</th>
                    <th className="py-3 px-4">Assigned Member</th>
                    <th className="py-3 px-4">Account Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {clients.map((client) => (
                    <tr key={client.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4 font-semibold text-slate-900">
                        {client.name}
                        <div className="text-[11px] text-slate-400 font-mono">{client.contactEmail}</div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="px-2 py-0.5 rounded bg-slate-100 font-medium text-slate-700 text-[10px]">
                          {client.tier}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {formatCurrencyAmount(client.totalAum)}
                      </td>

                      <td className="py-3.5 px-4">
                        {client.kycVerified ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                            <Clock className="w-3 h-3" />
                            Pending KYC Docs
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <select
                          value={client.assignedMemberId || ''}
                          disabled={userRole !== 'ADMIN'}
                          onChange={(e) => assignClientToMember(client.id, e.target.value)}
                          className="px-2.5 py-1 text-xs rounded border border-slate-200 bg-white font-medium text-slate-800"
                        >
                          {members.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.roleTitle})
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Direct Status Changer */}
                      <td className="py-3.5 px-4">
                        <select
                          value={client.status}
                          disabled={userRole !== 'ADMIN'}
                          onChange={(e) => updateClientStatus(client.id, e.target.value as ClientStatus)}
                          className={`text-xs font-semibold px-2.5 py-1 rounded border ${
                            client.status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : client.status === 'PENDING_KYC'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : client.status === 'IN_REVIEW'
                              ? 'bg-blue-50 text-blue-800 border-blue-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          <option value="ACTIVE">ACTIVE</option>
                          <option value="IN_REVIEW">IN_REVIEW</option>
                          <option value="PENDING_KYC">PENDING_KYC</option>
                          <option value="SUSPENDED">SUSPENDED</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Access Permissions Matrix */}
      {activeTab === 'members' && (
        <div className="space-y-6">
          {/* Header & Control Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  RBAC SECURITY ORCHESTRATOR
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  PostgreSQL Granular Entitlements
                </span>
              </div>
              <h3 className="text-base font-bold text-slate-900 font-headline mt-1">
                Access Permissions Matrix
              </h3>
              <p className="text-xs text-slate-500 max-w-2xl mt-0.5">
                Locate, filter, and audit granular member rights on specific client portfolio actions, rebalancing logic, and operational tooling.
              </p>
            </div>

            {/* View Mode Switcher & Global Presets */}
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Perspective View Toggle */}
              <div className="flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setMatrixViewMode('MEMBERS')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                    matrixViewMode === 'MEMBERS'
                      ? 'bg-white text-indigo-700 shadow-2xs border border-slate-200/80 font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="View permissions matrix organized by team member"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>By Team Member</span>
                  <span className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] ${
                    matrixViewMode === 'MEMBERS' ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-200 text-slate-600'
                  }`}>
                    {filteredMembers.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setMatrixViewMode('CLIENTS')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                    matrixViewMode === 'CLIENTS'
                      ? 'bg-white text-indigo-700 shadow-2xs border border-slate-200/80 font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="View permissions matrix organized by institutional client account"
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>By Client Account</span>
                  <span className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] ${
                    matrixViewMode === 'CLIENTS' ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-200 text-slate-600'
                  }`}>
                    {filteredClients.length}
                  </span>
                </button>
              </div>

              {/* Bulk Portfolio Rights Actions */}
              <div className="flex items-center gap-1.5 pl-1 border-l border-slate-200">
                <button
                  onClick={() => {
                    batchUpdateAllMembersRight('canAddPortfolioItems', true);
                    batchUpdateAllMembersRight('canEditPortfolio', true);
                    batchUpdateAllMembersRight('canDeletePortfolioItems', true);
                    batchUpdateAllMembersRight('canRebalancePortfolio', true);
                    batchUpdateAllMembersRight('canManageAssetStatus', true);
                    batchUpdateAllMembersRight('canInspectJsonbMetadata', true);
                  }}
                  disabled={userRole !== 'ADMIN'}
                  title={userRole === 'ADMIN' ? "Grant all portfolio rights to all members" : "Admin role required"}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    userRole === 'ADMIN'
                      ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 cursor-pointer'
                      : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                  }`}
                >
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Grant All</span>
                </button>

                <button
                  onClick={() => {
                    batchUpdateAllMembersRight('canDeletePortfolioItems', false);
                    batchUpdateAllMembersRight('canRebalancePortfolio', false);
                    batchUpdateAllMembersRight('canManageAssetStatus', false);
                  }}
                  disabled={userRole !== 'ADMIN'}
                  title={userRole === 'ADMIN' ? "Restrict high-risk portfolio actions (delete, rebalance, lock)" : "Admin role required"}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    userRole === 'ADMIN'
                      ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer'
                      : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 text-rose-600" />
                  <span>Restrict High-Risk</span>
                </button>
              </div>
            </div>
          </div>

          {/* Search & Filter Controls Suite */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3.5">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
              {/* 1. Omni Search Input (Member name, role, email, or client) */}
              <div className="lg:col-span-4 relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search member, role, email, or client (e.g. Hyperion, Apex, Vance)..."
                  value={matrixSearchQuery}
                  onChange={(e) => setMatrixSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:border-indigo-500 text-slate-800 placeholder-slate-400 transition-colors"
                />
                {matrixSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setMatrixSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200 cursor-pointer"
                    title="Clear search query"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* 2. Client Account Filter */}
              <div className="lg:col-span-3">
                <div className="relative">
                  <div className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                    <Building2 className="w-3.5 h-3.5" />
                  </div>
                  <select
                    aria-label="Filter matrix by client account"
                    value={matrixClientFilter}
                    onChange={(e) => setMatrixClientFilter(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:border-indigo-500 text-slate-700 cursor-pointer"
                  >
                    <option value="ALL">All Institutional Clients ({clients.length})</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({formatCurrencyAmount(c.totalAum)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 3. Role Title Filter */}
              <div className="lg:col-span-2">
                <div className="relative">
                  <div className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                    <Briefcase className="w-3.5 h-3.5" />
                  </div>
                  <select
                    aria-label="Filter matrix by team member role"
                    value={matrixRoleFilter}
                    onChange={(e) => setMatrixRoleFilter(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:border-indigo-500 text-slate-700 cursor-pointer"
                  >
                    <option value="ALL">All Roles ({memberRoles.length})</option>
                    {memberRoles.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 4. Entitlement Filter */}
              <div className="lg:col-span-2">
                <div className="relative">
                  <div className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                    <Key className="w-3.5 h-3.5" />
                  </div>
                  <select
                    aria-label="Filter matrix by specific granted permission"
                    value={matrixRightFilter}
                    onChange={(e) => setMatrixRightFilter(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:border-indigo-500 text-slate-700 cursor-pointer"
                  >
                    {PERMISSION_FILTER_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 5. Reset Action */}
              <div className="lg:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={resetMatrixFilters}
                  disabled={!hasActiveFilters}
                  title="Reset all search queries and active filters"
                  className={`w-full flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold transition-all ${
                    hasActiveFilters
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 cursor-pointer shadow-2xs'
                      : 'bg-slate-50 text-slate-300 border border-slate-100 cursor-not-allowed'
                  }`}
                >
                  <RefreshCw className={`w-3 h-3 ${hasActiveFilters ? 'text-indigo-600' : ''}`} />
                  <span className="hidden sm:inline">Reset</span>
                </button>
              </div>
            </div>

            {/* Active Filters Summary Bar & Quick Jumps */}
            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-400 text-[11px] font-medium flex items-center gap-1">
                  <Filter className="w-3 h-3 text-slate-400" />
                  Quick Clients:
                </span>
                {clients.map((c) => {
                  const isSelected = matrixClientFilter === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setMatrixClientFilter(isSelected ? 'ALL' : c.id)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-all flex items-center gap-1 cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-600 text-white font-semibold shadow-2xs'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200/60'
                      }`}
                    >
                      <span>{c.name}</span>
                      {isSelected && <X className="w-3 h-3" />}
                    </button>
                  );
                })}
              </div>

              {/* Match Counter Badge */}
              <div className="flex items-center gap-2 font-mono text-[11px] text-slate-500">
                <span>
                  Showing{' '}
                  <strong className="text-slate-900">
                    {matrixViewMode === 'MEMBERS' ? filteredMembers.length : filteredClients.length}
                  </strong>{' '}
                  of {matrixViewMode === 'MEMBERS' ? members.length : clients.length}{' '}
                  {matrixViewMode === 'MEMBERS' ? 'members' : 'clients'}
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetMatrixFilters}
                    className="text-indigo-600 hover:text-indigo-800 font-sans font-semibold underline underline-offset-2 ml-1 cursor-pointer"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            </div>

            {/* Active Filter Chips (if any filter is engaged) */}
            {hasActiveFilters && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[10px] uppercase font-bold text-slate-400 font-mono tracking-wider">
                  Active Filters:
                </span>
                {matrixSearchQuery && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                    <span>Search: &ldquo;{matrixSearchQuery}&rdquo;</span>
                    <button type="button" onClick={() => setMatrixSearchQuery('')} className="hover:text-amber-950 cursor-pointer">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {matrixClientFilter !== 'ALL' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-800 border border-indigo-200">
                    <Building2 className="w-3 h-3 text-indigo-600" />
                    <span>Client: {clients.find((c) => c.id === matrixClientFilter)?.name}</span>
                    <button type="button" onClick={() => setMatrixClientFilter('ALL')} className="hover:text-indigo-950 cursor-pointer">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {matrixRoleFilter !== 'ALL' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-purple-50 text-purple-800 border border-purple-200">
                    <Briefcase className="w-3 h-3 text-purple-600" />
                    <span>Role: {matrixRoleFilter}</span>
                    <button type="button" onClick={() => setMatrixRoleFilter('ALL')} className="hover:text-purple-950 cursor-pointer">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {matrixRightFilter !== 'ALL' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <Key className="w-3 h-3 text-emerald-600" />
                    <span>Entitlement: {PERMISSION_FILTER_OPTIONS.find((o) => o.key === matrixRightFilter)?.label}</span>
                    <button type="button" onClick={() => setMatrixRightFilter('ALL')} className="hover:text-emerald-950 cursor-pointer">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Access Permissions Matrix Table */}
          <PermissionsMatrixTable
            matrixViewMode={matrixViewMode}
            filteredMembers={filteredMembers}
            filteredClients={filteredClients}
            members={members}
            clients={clients}
            userRole={userRole}
            activeMemberId={activeMemberId}
            setUserRole={setUserRole}
            setActiveMemberId={setActiveMemberId}
            setActiveClientId={setActiveClientId}
            setCurrentScreen={setCurrentScreen}
            formatCurrencyAmount={formatCurrencyAmount}
            handleToggleRight={handleToggleRight}
            applyMemberPreset={applyMemberPreset}
            setPermissionAuditLog={setPermissionAuditLog}
            matrixClientFilter={matrixClientFilter}
            setMatrixClientFilter={setMatrixClientFilter}
            resetMatrixFilters={resetMatrixFilters}
            hasActiveFilters={hasActiveFilters}
            assignClientToMember={assignClientToMember}
          />

          {/* Granular Portfolio Actions Explainer Cards */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Key className="w-4 h-4 text-indigo-600" />
              <h4 className="text-sm font-bold text-slate-900 font-headline">
                Granular Portfolio Actions Policy Guide
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {/* Card 1 */}
              <div className="p-3.5 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 font-headline">
                    <Plus className="w-3.5 h-3.5 text-indigo-600" />
                    <span>1. Add Asset Position</span>
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
                    LOW RISK
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Grants member authority to create and allocate new capital positions (Equities, Treasuries, Fixed Income, Crypto, Cash) on behalf of assigned clients.
                </p>
              </div>

              {/* Card 2 */}
              <div className="p-3.5 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 font-headline">
                    <Edit className="w-3.5 h-3.5 text-indigo-600" />
                    <span>2. Edit Holding Parameters</span>
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold border border-blue-200">
                    MODERATE
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Enables modifying allocation amounts, target percentages, lockup period days, custodian declarations, and investment notes.
                </p>
              </div>

              {/* Card 3 */}
              <div className="p-3.5 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 font-headline">
                    <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                    <span>3. Delete / Liquidate Asset</span>
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 font-semibold border border-rose-200">
                    CRITICAL
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  High-risk action. Allows removing portfolio holdings and initiating liquidation workflows. Restrict to Senior Portfolio Managers.
                </p>
              </div>

              {/* Card 4 */}
              <div className="p-3.5 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 font-headline">
                    <ArrowRightLeft className="w-3.5 h-3.5 text-indigo-600" />
                    <span>4. Algorithmic Rebalancing</span>
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 font-semibold border border-amber-200">
                    EXECUTION
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Enables execution of portfolio drift correction algorithms to align current asset allocation percentages with benchmark targets.
                </p>
              </div>

              {/* Card 5 */}
              <div className="p-3.5 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 font-headline">
                    <ToggleLeft className="w-3.5 h-3.5 text-indigo-600" />
                    <span>5. Asset Status Lifecycle</span>
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold border border-slate-200">
                    GOVERNANCE
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Allows changing asset state between ACTIVE, PENDING_REBALANCE, DRAFT, and LOCKED. Freezes positions from trading when locked.
                </p>
              </div>

              {/* Card 6 */}
              <div className="p-3.5 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 font-headline">
                    <Database className="w-3.5 h-3.5 text-indigo-600" />
                    <span>6. JSONB Schema Inspection</span>
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 font-semibold border border-purple-200">
                    DATA PRIVACY
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Controls visibility of dimensional metadata, custodian wire routing details, compliance hashes, and raw PostgreSQL JSONB payloads.
                </p>
              </div>
            </div>
          </div>

          {/* Audit Trail & Changes History */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-500" />
                <h4 className="text-xs font-bold text-slate-900 font-headline uppercase tracking-wider">
                  Access Permissions Mutation Audit Log
                </h4>
              </div>
              <span className="text-[10px] text-slate-400 font-mono">
                Immutable Ledger Session Trail
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 text-[10px] font-mono uppercase">
                  <tr>
                    <th className="py-2 px-3">Timestamp</th>
                    <th className="py-2 px-3">Target Member</th>
                    <th className="py-2 px-3">Permission Key / Action</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 text-right">Actor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {permissionAuditLog.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/60 font-mono text-[11px]">
                      <td className="py-2 px-3 text-slate-500">{log.timestamp}</td>
                      <td className="py-2 px-3 font-semibold text-slate-800">{log.memberName}</td>
                      <td className="py-2 px-3 text-indigo-700">{log.rightKey}</td>
                      <td className="py-2 px-3">
                        {log.granted ? (
                          <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded font-bold border border-emerald-200">
                            <Check className="w-2.5 h-2.5" />
                            GRANTED
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] text-rose-700 bg-rose-50 px-2 py-0.5 rounded font-bold border border-rose-200">
                            <X className="w-2.5 h-2.5" />
                            REVOKED
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-400">
                        admin@modernledger.com
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
