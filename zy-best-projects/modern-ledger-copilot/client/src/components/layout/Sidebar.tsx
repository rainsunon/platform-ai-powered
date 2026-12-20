import React from 'react';
import { useLedgerStore } from '../../store/useLedgerStore';
import { translations } from '../../i18n/translations';
import { ScreenType } from '../../types';
import { 
  BarChart3, 
  BookOpen, 
  FileText, 
  Sparkles, 
  Database, 
  Code2, 
  Settings, 
  ShieldCheck, 
  ShieldAlert,
  PieChart,
  Zap,
  Building2,
  UserCheck
} from 'lucide-react';

export const Sidebar: React.FC = () => {
  const { 
    currentScreen, 
    setCurrentScreen, 
    language, 
    bankFeed, 
    waitingList,
    isSidebarCollapsed,
    activeBackendEngine,
    formatCurrencyAmount,
    userRole,
    activeClientId,
    clients
  } = useLedgerStore();

  const t = translations[language];
  const pendingReconcileCount = bankFeed.filter(f => f.status === 'UNMATCHED').length;
  const pendingWaitingCount = waitingList.filter(w => w.status === 'PENDING_REVIEW').length;
  const activeClient = clients.find(c => c.id === activeClientId) || clients[0];

  const navItems: Array<{
    id: ScreenType;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string | number;
    badgeVariant?: 'ai' | 'warning' | 'neutral' | 'admin';
  }> = [
    {
      id: 'dashboard',
      label: t.nav.dashboard,
      icon: BarChart3,
    },
    {
      id: 'ledger',
      label: t.nav.generalLedger,
      icon: BookOpen,
    },
    {
      id: 'invoicing',
      label: t.nav.invoicing,
      icon: FileText,
    },
    {
      id: 'portfolio',
      label: t.nav.portfolio || 'Portfolio Portal',
      icon: PieChart,
      badge: userRole === 'CLIENT' ? 'Scoped' : 'Assistance',
      badgeVariant: 'neutral',
    },
    {
      id: 'admin-center',
      label: t.nav.adminCenter || 'Admin Center',
      icon: ShieldAlert,
      badge: pendingWaitingCount > 0 ? `${pendingWaitingCount} wait` : 'Gov',
      badgeVariant: 'warning',
    },
    {
      id: 'reconciliation',
      label: t.nav.reconciliation,
      icon: Sparkles,
      badge: pendingReconcileCount > 0 ? pendingReconcileCount : undefined,
      badgeVariant: 'ai',
    },
    {
      id: 'postgres-lab',
      label: t.nav.postgresLab,
      icon: Database,
      badge: 'JSONB',
      badgeVariant: 'neutral',
    },
    {
      id: 'backend-hub',
      label: t.nav.backendHub,
      icon: Code2,
      badge: activeBackendEngine === 'JAVA_SPRING_BOOT' ? 'Spring 4' : 'FastAPI',
      badgeVariant: 'neutral',
    },
    {
      id: 'settings',
      label: userRole === 'ADMIN' ? t.nav.settings : t.nav.settingsBase,
      icon: Settings,
    },
  ];

  return (
    <aside
      className={`bg-white border-r border-slate-200 flex flex-col justify-between transition-all duration-300 z-20 ${
        isSidebarCollapsed ? 'w-16' : 'w-64'
      }`}
    >
      {/* Navigation menu */}
      <div className="p-3 space-y-1 overflow-y-auto">
        {!isSidebarCollapsed && (
          <div className="px-3 pt-2 pb-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            Finance &amp; Ledger Spine
          </div>
        )}

        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentScreen === item.id;

            return (
              <button
                key={item.id}
                id={`nav-item-${item.id}`}
                onClick={() => setCurrentScreen(item.id)}
                title={isSidebarCollapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-[6px] text-xs font-medium transition-all group cursor-pointer ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                }`}
              >
                <Icon
                  className={`w-4 h-4 flex-shrink-0 transition-colors ${
                    isActive ? 'text-white' : 'text-slate-500 group-hover:text-slate-800'
                  }`}
                />

                {!isSidebarCollapsed && (
                  <div className="flex-1 flex items-center justify-between min-w-0 text-left">
                    <span className="truncate">{item.label}</span>
                    {item.badge !== undefined && (
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full font-semibold ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : item.badgeVariant === 'ai'
                            ? 'bg-indigo-100 text-indigo-700'
                            : item.badgeVariant === 'warning'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600 border border-slate-200'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer Info Box */}
      {!isSidebarCollapsed && (
        <div className="p-3 border-t border-slate-200 bg-slate-50/60 space-y-3">
          {/* Active Role Indicator */}
          <div className="p-2.5 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-semibold text-slate-700">Active Role Mode</span>
              <span className={`text-[10px] font-mono font-bold px-1.5 py-0.2 rounded ${
                userRole === 'ADMIN' ? 'bg-amber-100 text-amber-800' : userRole === 'MEMBER' ? 'bg-indigo-100 text-indigo-800' : 'bg-emerald-100 text-emerald-800'
              }`}>
                {userRole}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {userRole === 'ADMIN' && 'Full RBAC & Alerts Controls'}
              {userRole === 'MEMBER' && 'Assisting Clients on Portfolios'}
              {userRole === 'CLIENT' && `Isolated: ${activeClient.name}`}
            </div>
          </div>

          {/* Quick Ledger Telemetry */}
          <div className="p-3 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-medium">Total Operating Liquid</span>
              <span className="font-mono text-emerald-600 font-semibold">+14.2%</span>
            </div>
            <div className="text-base font-bold text-slate-900 font-headline tabular-nums">
              {formatCurrencyAmount(2845920.00)}
            </div>
            <div className="flex items-center gap-1 text-[10px] text-slate-400 font-mono">
              <Zap className="w-3 h-3 text-indigo-500" />
              <span>
                Engine: {activeBackendEngine === 'JAVA_SPRING_BOOT' ? 'Java 25 Virtual' : 'FastAPI Async'}
              </span>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
