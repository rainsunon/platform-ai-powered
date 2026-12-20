import React from 'react';
import { useLedgerStore } from '../store/useLedgerStore';
import { translations } from '../i18n/translations';
import { Language, Currency, UserRole } from '../types';
import { 
  Shield, 
  Globe, 
  Coins, 
  Database, 
  Check, 
  UserCheck, 
  KeyRound, 
  Lock, 
  HardDrive,
  Building2,
  BellRing
} from 'lucide-react';

export default function SettingsScreen() {
  const { 
    language, 
    setLanguage, 
    currency, 
    setCurrency, 
    userRole, 
    setUserRole, 
    addToast 
  } = useLedgerStore();

  const t = translations[language];

  const handleRoleChange = (newRole: UserRole) => {
    setUserRole(newRole);
    addToast('info', 'Role Switched', `Active RBAC role set to ${newRole}.`);
  };

  const permissionsMatrix = [
    { module: 'Alert adjustments & Waiting list notifications', admin: true, member: false, client: false },
    { module: 'Change client status & Grant member rights', admin: true, member: false, client: false },
    { module: 'Portfolio portal: Add, edit, delete assets', admin: true, member: true, client: true },
    { module: 'Client isolation boundary enforcement', admin: false, member: false, client: true },
    { module: 'General ledger: Post, edit & delete entries', admin: true, member: true, client: false },
    { module: 'Client invoicing: Issue, edit & duplicate', admin: true, member: true, client: false },
    { module: 'Execute raw PostgreSQL JSONB queries', admin: true, member: true, client: false },
    { module: 'Switch backend runtime emulation', admin: true, member: true, client: false },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-slate-900 font-headline">
          {t.nav.settings}
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Role-Based Access Control (RBAC), multi-currency accounting standards, and internationalization.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left 2 Cols: RBAC & Permissions */}
        <div className="md:col-span-2 space-y-6">
          {/* Active Role Selector Card */}
          <div className="p-5 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-indigo-600" />
                <h3 className="text-sm font-bold text-slate-900 font-headline">
                  User Role &amp; Security Principal
                </h3>
              </div>
              <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                JWT Claims Active
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* ADMIN */}
              <button
                id="role-btn-admin"
                onClick={() => handleRoleChange('ADMIN')}
                className={`p-3.5 rounded-lg border text-left transition-all cursor-pointer ${
                  userRole === 'ADMIN'
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : 'bg-white border-slate-200 hover:border-slate-300 text-slate-800'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-amber-500" />
                  <span className="text-xs font-bold font-headline">Admin</span>
                </div>
                <div className={`text-[11px] mt-1.5 ${userRole === 'ADMIN' ? 'text-slate-300' : 'text-slate-500'}`}>
                  Adjust alerts, waiting list notifications, change clients status, and grant rights to members.
                </div>
              </button>

              {/* MEMBER */}
              <button
                id="role-btn-member"
                onClick={() => handleRoleChange('MEMBER')}
                className={`p-3.5 rounded-lg border text-left transition-all cursor-pointer ${
                  userRole === 'MEMBER'
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : 'bg-white border-slate-200 hover:border-slate-300 text-slate-800'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-indigo-500" />
                  <span className="text-xs font-bold font-headline">Member</span>
                </div>
                <div className={`text-[11px] mt-1.5 ${userRole === 'MEMBER' ? 'text-slate-300' : 'text-slate-500'}`}>
                  Assist clients on actions like add, delete, or edit on the portfolio portal, and manage operations.
                </div>
              </button>

              {/* CLIENT */}
              <button
                id="role-btn-client"
                onClick={() => handleRoleChange('CLIENT')}
                className={`p-3.5 rounded-lg border text-left transition-all cursor-pointer ${
                  userRole === 'CLIENT'
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : 'bg-white border-slate-200 hover:border-slate-300 text-slate-800'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-emerald-500" />
                  <span className="text-xs font-bold font-headline">Client</span>
                </div>
                <div className={`text-[11px] mt-1.5 ${userRole === 'CLIENT' ? 'text-slate-300' : 'text-slate-500'}`}>
                  Isolated scope: can only work on his own items, view scoped invoices, and adjust self assets.
                </div>
              </button>
            </div>
          </div>

          {/* RBAC Entitlements Matrix */}
          <div className="p-5 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 font-headline">
              Entitlements &amp; Security Policy Matrix
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-semibold border-y border-slate-200 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-2.5 px-4">Functional Permission</th>
                    <th className="py-2.5 px-3 text-center">Admin</th>
                    <th className="py-2.5 px-3 text-center">Member</th>
                    <th className="py-2.5 px-3 text-center">Client</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {permissionsMatrix.map((item, i) => (
                    <tr key={i} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-medium text-slate-900">{item.module}</td>
                      <td className="py-3 px-3 text-center">
                        {item.admin ? (
                          <Check className="w-4 h-4 text-emerald-600 mx-auto" />
                        ) : (
                          <span className="text-slate-300 font-mono">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {item.member ? (
                          <Check className="w-4 h-4 text-emerald-600 mx-auto" />
                        ) : (
                          <span className="text-slate-300 font-mono">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {item.client ? (
                          <span className="text-emerald-700 font-semibold text-[10px] bg-emerald-50 px-1.5 py-0.5 rounded">
                            Self Only
                          </span>
                        ) : (
                          <span className="text-slate-300 font-mono">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Col: Localization & Database Invariants */}
        <div className="space-y-6">
          {/* Multi-language selector card */}
          <div className="p-5 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-3">
            <div className="flex items-center gap-2 text-slate-900 font-bold font-headline text-sm border-b border-slate-100 pb-2">
              <Globe className="w-4 h-4 text-indigo-600" />
              <span>Internationalization (i18n)</span>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-600 block">
                Default Interface Language:
              </label>
              <div className="grid grid-cols-1 gap-1.5">
                {[
                  { code: 'en', name: 'English (US)', flag: '🇺🇸' },
                  { code: 'es', name: 'Español (ES)', flag: '🇪🇸' },
                  { code: 'fr', name: 'Français (FR)', flag: '🇫🇷' },
                  { code: 'de', name: 'Deutsch (DE)', flag: '🇩🇪' },
                  { code: 'ja', name: '日本語 (JA)', flag: '🇯🇵' },
                ].map((lang) => (
                  <button
                    key={lang.code}
                    onClick={() => setLanguage(lang.code as Language)}
                    className={`flex items-center justify-between p-2 rounded-md text-xs border transition-all cursor-pointer ${
                      language === lang.code
                        ? 'border-indigo-600 bg-indigo-50/50 text-indigo-950 font-bold'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span>{lang.flag}</span>
                      <span>{lang.name}</span>
                    </span>
                    {language === lang.code && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Currency Display Selector */}
          <div className="p-5 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-3">
            <div className="flex items-center gap-2 text-slate-900 font-bold font-headline text-sm border-b border-slate-100 pb-2">
              <Coins className="w-4 h-4 text-indigo-600" />
              <span>Reporting Currency</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['USD', 'EUR', 'GBP', 'JPY'] as Currency[]).map((curr) => (
                <button
                  key={curr}
                  onClick={() => setCurrency(curr)}
                  className={`p-2 rounded-md text-xs font-mono font-bold border transition-all cursor-pointer ${
                    currency === curr
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-950'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  {curr}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
