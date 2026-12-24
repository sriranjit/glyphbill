import { useEffect } from 'react';
import { AppShell } from './components/AppShell';
import { flushOfflineQueue } from './core/dataService';
import { useAppStore } from './core/store';
import { AnalyticsView } from './features/analytics/AnalyticsView';
import { LoginScreen } from './features/auth/LoginScreen';
import { NewBillView } from './features/billing/NewBillView';
import { CatalogView } from './features/catalog/CatalogView';
import { CustomersView } from './features/customers/CustomersView';
import { ActiveDashboardView } from './features/dashboard/ActiveDashboardView';
import { HistoryView } from './features/history/HistoryView';
import { SetupWizard } from './features/onboarding/SetupWizard';
import { InvoiceDetailView } from './features/orders/InvoiceDetailView';
import { BrandingSettings } from './features/settings/BrandingSettings';
import { TenantsView } from './features/tenants/TenantsView';

export default function App() {
  const mode = useAppStore((s) => s.mode);
  const activeNav = useAppStore((s) => s.activeNav);
  const selectedInvoiceId = useAppStore((s) => s.selectedInvoiceId);
  const initialize = useAppStore((s) => s.initialize);
  const refreshSyncQueue = useAppStore((s) => s.refreshSyncQueue);

  useEffect(() => {
    void initialize();
    void refreshSyncQueue();
    const onOnline = () => {
      void flushOfflineQueue();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [initialize, refreshSyncQueue]);

  if (mode === 'loading') {
    return (
      <div className="flex h-screen items-center justify-center p-6" style={{ backgroundColor: 'var(--bg-canvas)' }}>
        <div className="w-full max-w-sm space-y-3">
          <div className="h-4 w-32 rounded animate-pulse" style={{ backgroundColor: 'var(--border)' }} />
          <div className="h-24 w-full rounded-xl animate-pulse" style={{ backgroundColor: 'var(--border)' }} />
        </div>
      </div>
    );
  }

  if (mode === 'unauthenticated') {
    return <LoginScreen />;
  }

  if (mode === 'needs_onboarding') {
    return <SetupWizard />;
  }

  return (
    <AppShell>
      {selectedInvoiceId !== null ? (
        <InvoiceDetailView invoiceId={selectedInvoiceId} />
      ) : (
        <>
          {activeNav === 'dashboard' && <ActiveDashboardView />}
          {activeNav === 'new_bill' && <NewBillView />}
          {activeNav === 'customers' && <CustomersView />}
          {activeNav === 'catalog' && <CatalogView />}
          {activeNav === 'history' && <HistoryView />}
          {activeNav === 'analytics' && <AnalyticsView />}
          {activeNav === 'settings' && <BrandingSettings />}
          {activeNav === 'tenants' && <TenantsView />}
        </>
      )}
    </AppShell>
  );
}
