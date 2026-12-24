import { useEffect } from 'react';
import {
  BarChart3,
  History,
  LayoutDashboard,
  LogOut,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  Search,
  Settings,
  Sun,
  Users,
} from 'lucide-react';
import { useAppStore, type NavSection } from '../core/store';
import { CommandPalette } from './CommandPalette';

interface NavItem {
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const org = useAppStore((s) => s.organization);
  const profile = useAppStore((s) => s.profile);
  const activeNav = useAppStore((s) => s.activeNav);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const signOut = useAppStore((s) => s.signOut);
  const isPreviewMode = useAppStore((s) => s.isPreviewMode);
  const connectionLabel = useAppStore((s) => s.connectionLabel);

  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setActiveNav('new_bill');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setActiveNav]);

  if (!org || !profile) return null;

  const allNavItems: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'new_bill', label: org.enabled_modules.tailoring ? 'New Order / Bill' : 'New Bill', icon: PlusCircle },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'catalog', label: org.enabled_modules.inventory ? 'Catalog & Stock' : 'Garments & Rates', icon: Package },
    { id: 'history', label: 'History', icon: History },
    { id: 'analytics', label: 'Analytics & Cash', icon: BarChart3, adminOnly: true },
    { id: 'settings', label: 'Branding & Settings', icon: Settings, adminOnly: true },
  ];
  const navItems = allNavItems.filter((item) => !item.adminOnly || isAdmin);

  return (
    <div className="flex h-screen w-screen overflow-hidden" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      {/* Desktop Sidebar */}
      <aside
        className="hidden md:flex flex-col shrink-0 transition-[width] duration-150"
        style={{
          width: sidebarCollapsed ? 72 : 248,
          backgroundColor: 'var(--bg-sidebar)',
          borderRight: '1px solid var(--border)',
        }}
      >
        {/* Dynamic White-Label Business Header */}
        <div
          className="flex h-16 items-center gap-3 px-3.5"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg"
            style={{
              backgroundColor: org.logo_url ? 'var(--bg-surface)' : 'var(--accent)',
              color: 'var(--accent-fg)',
              border: org.logo_url ? '1px solid var(--border)' : 'none',
            }}
          >
            {org.logo_url ? (
              <img src={org.logo_url} alt={org.name} className="h-full w-full object-contain p-0.5" />
            ) : (
              <span className="text-xs font-bold">{org.name.slice(0, 2).toUpperCase()}</span>
            )}
          </div>
          {!sidebarCollapsed && (
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold leading-tight">{org.name}</div>
              <div className="truncate text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                {org.tagline || 'Powered by GlyphBill'}
              </div>
            </div>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto p-2.5" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                title={sidebarCollapsed ? item.label : undefined}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium cursor-pointer border-0 transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--fg-secondary)',
                }}
              >
                <Icon size={18} className="shrink-0" />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* User Footer */}
        <div
          className="p-2.5 space-y-1.5"
          style={{ borderTop: '1px solid var(--border)' }}
        >
          {!sidebarCollapsed && (
            <div className="flex items-center justify-between px-2 py-1">
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold">{profile.full_name}</div>
                <div className="text-[11px] capitalize" style={{ color: 'var(--fg-muted)' }}>
                  {profile.role.replace('_', ' ')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void signOut()}
                className="gb-btn gb-btn-ghost p-1.5"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut size={15} />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={toggleSidebar}
            className="flex w-full items-center justify-center gap-2 rounded-lg py-1.5 text-xs bg-transparent border-0 cursor-pointer"
            style={{ color: 'var(--fg-muted)' }}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            {!sidebarCollapsed && <span>Collapse sidebar</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Top Utility Bar */}
        <header
          className="flex h-14 shrink-0 items-center justify-between gap-3 px-4 md:px-6"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderBottom: '1px solid var(--border)',
          }}
        >
          {/* Mobile Brand Header */}
          <div className="flex items-center gap-2.5 md:hidden min-w-0">
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg"
              style={{
                backgroundColor: org.logo_url ? 'var(--bg-subtle)' : 'var(--accent)',
                color: 'var(--accent-fg)',
              }}
            >
              {org.logo_url ? (
                <img src={org.logo_url} alt={org.name} className="h-full w-full object-contain p-0.5" />
              ) : (
                <span className="text-[11px] font-bold">{org.name.slice(0, 2).toUpperCase()}</span>
              )}
            </div>
            <span className="truncate text-sm font-semibold">{org.name}</span>
          </div>

          {/* Command Palette Trigger */}
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            className="hidden sm:flex items-center justify-between gap-6 rounded-lg border px-3 py-1.5 text-xs cursor-pointer transition-colors"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border)',
              color: 'var(--fg-muted)',
              minWidth: 260,
            }}
          >
            <span className="flex items-center gap-2">
              <Search size={14} />
              Search customers, orders, actions…
            </span>
            <kbd
              className="rounded px-1.5 py-0.5 text-[10px] tabular"
              style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)' }}
            >
              Ctrl+K
            </kbd>
          </button>

          <div className="flex items-center gap-2">
            <span
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium"
              style={{
                backgroundColor: isPreviewMode ? 'var(--warning-soft)' : 'var(--success-soft)',
                color: isPreviewMode ? 'var(--warning)' : 'var(--success)',
              }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: isPreviewMode ? 'var(--warning)' : 'var(--success)' }}
              />
              {isPreviewMode ? 'Local Preview' : connectionLabel}
            </span>

            <button
              type="button"
              onClick={toggleTheme}
              className="gb-btn gb-btn-ghost p-2"
              title={theme === 'light' ? 'Dark theme' : 'Light theme'}
              aria-label="Toggle theme"
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Canvas */}
        <main className="flex-1 overflow-y-auto p-4 pb-20 md:p-6 md:pb-6">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-4 md:hidden"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderTop: '1px solid var(--border)',
          }}
          aria-label="Mobile navigation"
        >
          {[
            { id: 'dashboard' as NavSection, label: 'Home', icon: LayoutDashboard },
            { id: 'new_bill' as NavSection, label: 'New Bill', icon: PlusCircle },
            { id: 'customers' as NavSection, label: 'Customers', icon: Users },
            { id: (isAdmin ? 'settings' : 'history') as NavSection, label: isAdmin ? 'Settings' : 'History', icon: isAdmin ? Settings : History },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeNav === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveNav(tab.id)}
                className="flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium bg-transparent border-0 cursor-pointer"
                style={{ color: active ? 'var(--accent)' : 'var(--fg-muted)' }}
              >
                <Icon size={18} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <CommandPalette />
    </div>
  );
}
