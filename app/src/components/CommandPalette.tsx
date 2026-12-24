import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Building2,
  History,
  LayoutDashboard,
  Moon,
  Package,
  PlusCircle,
  Search,
  Settings,
  Sun,
  Users,
} from 'lucide-react';
import { useAppStore, type NavSection } from '../core/store';

interface CommandAction {
  id: string;
  label: string;
  hint: string;
  icon: typeof Search;
  run: () => void;
}

export function CommandPalette() {
  const open = useAppStore((s) => s.commandPaletteOpen);
  const setOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const theme = useAppStore((s) => s.theme);
  const profile = useAppStore((s) => s.profile);
  const org = useAppStore((s) => s.organization);

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const actions = useMemo<CommandAction[]>(() => {
    const go = (nav: NavSection) => () => {
      setActiveNav(nav);
      setOpen(false);
    };
    const list: CommandAction[] = [
      { id: 'nav-dashboard', label: 'Go to Dashboard', hint: 'Active bills & orders', icon: LayoutDashboard, run: go('dashboard') },
      { id: 'nav-new', label: org?.enabled_modules.tailoring ? 'New Bill / Tailoring Order' : 'New Bill / POS Sale', hint: 'Ctrl+N', icon: PlusCircle, run: go('new_bill') },
      { id: 'nav-customers', label: 'Customers & Profiles', hint: 'Search by name or phone', icon: Users, run: go('customers') },
      { id: 'nav-catalog', label: org?.enabled_modules.inventory ? 'Catalog & Stock' : 'Garment & Price Catalog', hint: 'Items & pricing', icon: Package, run: go('catalog') },
      { id: 'nav-history', label: 'Completed History', hint: 'Delivered & paid archive', icon: History, run: go('history') },
    ];
    if (isAdmin) {
      list.push(
        { id: 'nav-analytics', label: 'Analytics & Day-End Cash Book', hint: 'Admin only', icon: BarChart3, run: go('analytics') },
        { id: 'nav-settings', label: 'Business Branding & Settings', hint: 'Logo, Name, Modules, Staff', icon: Settings, run: go('settings') },
      );
    }
    if (profile?.role === 'super_admin') {
      list.push({
        id: 'nav-tenants',
        label: 'Manage Customer Businesses (Tenants)',
        hint: 'Super Admin',
        icon: Building2,
        run: go('tenants'),
      });
    }
    list.push({
      id: 'toggle-theme',
      label: theme === 'light' ? 'Switch to Dark Theme' : 'Switch to Light Theme',
      hint: 'Appearance',
      icon: theme === 'light' ? Moon : Sun,
      run: () => {
        toggleTheme();
        setOpen(false);
      },
    });
    return list;
  }, [isAdmin, org?.enabled_modules.inventory, org?.enabled_modules.tailoring, setActiveNav, setOpen, theme, toggleTheme]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q),
    );
  }, [actions, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]"
      style={{ backgroundColor: 'rgba(16, 18, 23, 0.48)' }}
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="gb-card w-full max-w-xl overflow-hidden"
        style={{ boxShadow: 'var(--shadow-lg)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center gap-3 px-4 py-3"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <Search size={18} style={{ color: 'var(--fg-muted)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0)));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(i - 1, 0));
              } else if (e.key === 'Enter' && filtered[selectedIndex]) {
                e.preventDefault();
                filtered[selectedIndex].run();
              }
            }}
            placeholder="Jump to a screen, action, or theme..."
            className="w-full bg-transparent text-sm outline-none"
            style={{ color: 'var(--fg-primary)' }}
          />
          <kbd
            className="rounded px-1.5 py-0.5 text-xs tabular"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--fg-muted)',
              border: '1px solid var(--border)',
            }}
          >
            Esc
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm" style={{ color: 'var(--fg-muted)' }}>
              No matching command. Try "Dashboard", "Branding", or "Theme".
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.run}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    color: active ? 'var(--fg-primary)' : 'var(--fg-secondary)',
                  }}
                >
                  <span className="flex items-center gap-3 font-medium">
                    <Icon size={16} style={{ color: active ? 'var(--accent)' : 'var(--fg-muted)' }} />
                    {item.label}
                  </span>
                  <span className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                    {item.hint}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
