import { useEffect } from 'react';
import { AppShell } from './components/AppShell';
import { useAppStore } from './core/store';
import { LoginScreen } from './features/auth/LoginScreen';
import { DashboardOverview } from './features/dashboard/DashboardOverview';
import { SetupWizard } from './features/onboarding/SetupWizard';
import { BrandingSettings } from './features/settings/BrandingSettings';

function PhasePlaceholder({ title, description }: { title: string; description: string }) {
  return (
    <div className="gb-card p-8 space-y-2">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-sm max-w-xl" style={{ color: 'var(--fg-secondary)' }}>
        {description}
      </p>
    </div>
  );
}

export default function App() {
  const mode = useAppStore((s) => s.mode);
  const activeNav = useAppStore((s) => s.activeNav);
  const initialize = useAppStore((s) => s.initialize);

  useEffect(() => {
    void initialize();
  }, [initialize]);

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
      {activeNav === 'dashboard' && <DashboardOverview />}
      {activeNav === 'settings' && <BrandingSettings />}
      {activeNav === 'new_bill' && (
        <PhasePlaceholder
          title="New Bill & Order Booking (Phase 2)"
          description="Unified fast POS checkout & multi-garment tailoring booking with garment-smart measurement templates, add-ons, advances, and atomic create_bill_atomic RPC."
        />
      )}
      {activeNav === 'customers' && (
        <PhasePlaceholder
          title="Customers & Measurement Profiles (Phase 2)"
          description="Instant Name/Phone CRM search, multi-profile family measurements, customer balance ledger, and order history."
        />
      )}
      {activeNav === 'catalog' && (
        <PhasePlaceholder
          title="Catalog, Rates & Stock (Phase 2)"
          description="Admin management for garments, retail items, custom order prefixes, stock quantities, and measurement field templates."
        />
      )}
      {activeNav === 'history' && (
        <PhasePlaceholder
          title="Completed & Delivered History (Phase 2)"
          description="Paginated searchable archive of delivered orders, paid invoices, and quick reprint / WhatsApp share actions."
        />
      )}
      {activeNav === 'analytics' && (
        <PhasePlaceholder
          title="Admin Analytics & Day-End Cash Book (Phase 3)"
          description="Revenue breakdown by Cash/UPI/Card, pending receivables, top items, Excel export, and automated encrypted Desktop backups."
        />
      )}
    </AppShell>
  );
}
