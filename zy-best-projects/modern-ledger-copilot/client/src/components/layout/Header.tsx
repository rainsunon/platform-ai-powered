import React from 'react';
import { useLedgerStore } from '../../store/useLedgerStore';
import { translations } from '../../i18n/translations';
import { Language, Currency, UserRole } from '../../types';
import { 
  Menu, 
  Globe, 
  Coins, 
  Shield, 
  Sparkles, 
  CheckCircle2, 
  Layers,
  Building2,
  UserCheck
} from 'lucide-react';

export const Header: React.FC = () => {
  const { 
    language, 
    setLanguage, 
    currency, 
    setCurrency, 
    userRole, 
    setUserRole, 
    toggleSidebar,
    getBalances,
    clients,
    activeClientId,
    setActiveClientId,
    members,
    activeMemberId,
    setActiveMemberId
  } = useLedgerStore();

  const t = translations[language];
  const { isBalanced, difference } = getBalances();

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between sticky top-0 z-30 shadow-2xs">
      {/* Left section: Hamburger & Title */}
      <div className="flex items-center gap-3">
        <button
          id="toggle-sidebar-btn"
          onClick={toggleSidebar}
          className="p-2 rounded-[6px] text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors focus:outline-none cursor-pointer"
          title="Toggle Navigation Sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[6px] bg-slate-900 text-white flex items-center justify-center font-headline font-bold text-base shadow-xs">
            M
          </div>
          <div className="hidden sm:block">
            <h1 className="text-sm font-bold text-slate-900 font-headline leading-none">
              {t.appName}
            </h1>
            <p className="text-[11px] text-slate-500 font-mono leading-tight mt-0.5">
              PostgreSQL JSONB · Dual Backend
            </p>
          </div>
        </div>
      </div>

      {/* Middle section: System Status indicators */}
      <div className="hidden md:flex items-center gap-3">
        {/* Ledger Balancing Badge */}
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-xs font-mono border ${
            isBalanced
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span className="font-bold">
            {isBalanced ? t.overview.copilotAlert : 'Out of Balance'}
          </span>
        </div>
      </div>

      {/* Right section: Controls */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Currency Switcher */}
        <div className="relative flex items-center">
          <div className="flex items-center gap-1 px-2 py-1 rounded-[6px] border border-slate-200 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50">
            <Coins className="w-3.5 h-3.5 text-slate-400" />
            <select
              id="currency-selector"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as Currency)}
              aria-label="Currency Selector"
              className="bg-transparent border-none text-xs font-semibold text-slate-800 cursor-pointer focus:outline-none"
            >
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
              <option value="JPY">JPY (¥)</option>
            </select>
          </div>
        </div>

        {/* i18n Language Switcher */}
        <div className="relative flex items-center">
          <div className="flex items-center gap-1 px-2 py-1 rounded-[6px] border border-slate-200 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50">
            <Globe className="w-3.5 h-3.5 text-slate-400" />
            <select
              id="language-selector"
              value={language}
              onChange={(e) => setLanguage(e.target.value as Language)}
              aria-label="Language Selector"
              className="bg-transparent border-none text-xs font-semibold text-slate-800 cursor-pointer focus:outline-none"
            >
              <option value="en">English</option>
              <option value="es">Español</option>
              <option value="fr">Français</option>
              <option value="de">Deutsch</option>
              <option value="ja">日本語</option>
            </select>
          </div>
        </div>

        {/* RBAC Role Selector Badge: ADMIN, MEMBER, CLIENT */}
        <div className="flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-slate-200 text-xs bg-white shadow-2xs">
          <Shield className={`w-3.5 h-3.5 ${
            userRole === 'ADMIN' ? 'text-amber-600' : userRole === 'MEMBER' ? 'text-indigo-600' : 'text-emerald-600'
          }`} />
          <select
            id="role-selector"
            value={userRole}
            onChange={(e) => setUserRole(e.target.value as UserRole)}
            aria-label="User Role Selector"
            className="bg-transparent border-none text-xs font-bold text-slate-800 cursor-pointer focus:outline-none"
          >
            <option value="ADMIN">Role: Admin</option>
            <option value="MEMBER">Role: Member</option>
            <option value="CLIENT">Role: Client</option>
          </select>
        </div>

        {/* Context entity switcher when Role is CLIENT */}
        {userRole === 'CLIENT' && (
          <div className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-[6px] bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
            <Building2 className="w-3.5 h-3.5 text-emerald-600" />
            <select
              id="client-account-selector"
              value={activeClientId}
              onChange={(e) => setActiveClientId(e.target.value)}
              aria-label="Active Client Entity"
              className="bg-transparent border-none text-xs font-bold text-emerald-900 cursor-pointer focus:outline-none"
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id} className="bg-white text-slate-900">
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Context member switcher when Role is MEMBER */}
        {userRole === 'MEMBER' && (
          <div className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-[6px] bg-indigo-50 border border-indigo-200 text-xs text-indigo-800 font-medium">
            <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
            <select
              id="member-operator-selector"
              value={activeMemberId}
              onChange={(e) => setActiveMemberId(e.target.value)}
              aria-label="Active Member Operator"
              className="bg-transparent border-none text-xs font-bold text-indigo-900 cursor-pointer focus:outline-none"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id} className="bg-white text-slate-900">
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </header>
  );
};
