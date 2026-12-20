import React, { Suspense, lazy, useEffect } from 'react';
import { useLedgerStore } from './store/useLedgerStore';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { JsonbViewerModal } from './components/common/JsonbViewerModal';
import { ToastContainer } from './components/common/ToastContainer';
import { ScreenType } from './types';
import { Loader2 } from 'lucide-react';

// Lazy loading screens with React 19 Suspense
const DashboardScreen = lazy(() => import('./screens/DashboardScreen'));
const GeneralLedgerScreen = lazy(() => import('./screens/GeneralLedgerScreen'));
const InvoicingScreen = lazy(() => import('./screens/InvoicingScreen'));
const AiReconciliationScreen = lazy(() => import('./screens/AiReconciliationScreen'));
const PortfolioPortalScreen = lazy(() => import('./screens/PortfolioPortalScreen'));
const AdminCenterScreen = lazy(() => import('./screens/AdminCenterScreen'));
const PostgresLabScreen = lazy(() => import('./screens/PostgresLabScreen'));
const BackendCodeHubScreen = lazy(() => import('./screens/BackendCodeHubScreen'));
const SettingsScreen = lazy(() => import('./screens/SettingsScreen'));

const LoadingFallback: React.FC = () => (
  <div className="flex flex-col items-center justify-center min-h-[50vh] text-slate-400 gap-3">
    <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
    <span className="text-xs font-mono">Loading financial screen module...</span>
  </div>
);

export default function App() {
  const { currentScreen, setCurrentScreen } = useLedgerStore();

  // Sync with browser URL hash for routing
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '') as ScreenType;
      const validScreens: ScreenType[] = [
        'dashboard',
        'ledger',
        'invoicing',
        'reconciliation',
        'portfolio',
        'admin-center',
        'postgres-lab',
        'backend-hub',
        'settings'
      ];
      if (validScreens.includes(hash)) {
        setCurrentScreen(hash);
      }
    };

    if (window.location.hash) {
      handleHashChange();
    }

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [setCurrentScreen]);

  // Update URL hash when screen changes
  useEffect(() => {
    if (window.location.hash !== `#${currentScreen}`) {
      window.location.hash = currentScreen;
    }
  }, [currentScreen]);

  const renderActiveScreen = () => {
    switch (currentScreen) {
      case 'dashboard':
        return <DashboardScreen />;
      case 'ledger':
        return <GeneralLedgerScreen />;
      case 'invoicing':
        return <InvoicingScreen />;
      case 'reconciliation':
        return <AiReconciliationScreen />;
      case 'portfolio':
        return <PortfolioPortalScreen />;
      case 'admin-center':
        return <AdminCenterScreen />;
      case 'postgres-lab':
        return <PostgresLabScreen />;
      case 'backend-hub':
        return <BackendCodeHubScreen />;
      case 'settings':
        return <SettingsScreen />;
      default:
        return <DashboardScreen />;
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col font-body">
      {/* Top Application Header */}
      <Header />

      <div className="flex-1 flex overflow-hidden">
        {/* Collapsible Administrative Sidebar Spine */}
        <Sidebar />

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Suspense fallback={<LoadingFallback />}>
            {renderActiveScreen()}
          </Suspense>
        </main>
      </div>

      {/* Global JSONB Metadata Modal */}
      <JsonbViewerModal />

      {/* Toast Notifications */}
      <ToastContainer />
    </div>
  );
}
