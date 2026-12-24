import { create } from 'zustand';
import type { Organization, SeedCatalogItem, UserProfile } from '../types/database';
import { applyBrandBranding } from './branding';
import { getSupabaseClient } from './connection';
import { getPendingQueueCount } from './offlineDb';
import { BUSINESS_PRESETS } from './presets';

export type AppViewMode = 'loading' | 'unauthenticated' | 'needs_onboarding' | 'ready';
export type NavSection =
  | 'dashboard'
  | 'new_bill'
  | 'customers'
  | 'catalog'
  | 'history'
  | 'analytics'
  | 'settings'
  | 'tenants';

const THEME_KEY = 'glyphbill.theme.v1';
const PREVIEW_ORG_KEY = 'glyphbill.preview.org.v1';
const PREVIEW_ITEMS_KEY = 'glyphbill.preview.items.v1';

// Default to Dark Theme — exact match to GlyphBook
function readInitialTheme(): 'light' | 'dark' {
  const saved = localStorage.getItem(THEME_KEY);
  return saved === 'light' ? 'light' : 'dark';
}

interface AppState {
  mode: AppViewMode;
  isPreviewMode: boolean;
  theme: 'light' | 'dark';
  activeNav: NavSection;
  selectedInvoiceId: number | null;
  pendingSyncCount: number;
  commandPaletteOpen: boolean;
  sidebarOpen: boolean;
  organization: Organization | null;
  profile: UserProfile | null;
  previewItems: SeedCatalogItem[];
  authError: string | null;

  initialize: () => Promise<void>;
  setTheme: (theme: 'light' | 'dark') => void;
  toggleTheme: () => void;
  setActiveNav: (nav: NavSection) => void;
  openInvoiceDetail: (invoiceId: number | null) => void;
  refreshSyncQueue: () => Promise<void>;
  setCommandPaletteOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  signIn: (email: string, password: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  completeOnboarding: (payload: {
    org: Omit<Organization, 'id' | 'is_active'>;
    adminName: string;
    seedItems: SeedCatalogItem[];
  }) => Promise<{ ok: boolean; error?: string }>;
  updateOrganization: (patch: Partial<Organization>) => Promise<{ ok: boolean; error?: string }>;
}

export const useAppStore = create<AppState>((set, get) => ({
  mode: 'loading',
  isPreviewMode: false,
  theme: readInitialTheme(),
  activeNav: 'dashboard',
  selectedInvoiceId: null,
  pendingSyncCount: 0,
  commandPaletteOpen: false,
  sidebarOpen: true,
  organization: null,
  profile: null,
  previewItems: BUSINESS_PRESETS[0].seedItems,
  authError: null,

  setTheme: (theme) => {
    localStorage.setItem(THEME_KEY, theme);
    applyBrandBranding({ businessName: get().organization?.name, theme });
    set({ theme });
  },

  toggleTheme: () => {
    get().setTheme(get().theme === 'dark' ? 'light' : 'dark');
  },

  setActiveNav: (nav) => set({ activeNav: nav, selectedInvoiceId: null }),
  openInvoiceDetail: (invoiceId) => set({ selectedInvoiceId: invoiceId }),
  refreshSyncQueue: async () => {
    set({ pendingSyncCount: await getPendingQueueCount() });
  },
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),

  initialize: async () => {
    const theme = get().theme;
    applyBrandBranding({ theme });

    const supabase = getSupabaseClient();
    if (!supabase) {
      set({
        mode: 'unauthenticated',
        isPreviewMode: false,
        authError: 'Supabase credentials are missing in app/.env.',
      });
      return;
    }

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session?.user) {
        set({ mode: 'unauthenticated', organization: null, profile: null, authError: null });
        return;
      }

      const userId = sessionData.session.user.id;
      const { data: profile, error: profErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (profErr) {
        set({ mode: 'unauthenticated', authError: profErr.message });
        return;
      }

      if (!profile) {
        set({ mode: 'needs_onboarding', organization: null, profile: null, authError: null });
        return;
      }

      if (!profile.is_active) {
        await supabase.auth.signOut();
        set({ mode: 'unauthenticated', authError: 'Your account has been deactivated by an administrator.' });
        return;
      }

      const { data: org, error: orgErr } = await supabase
        .from('organizations')
        .select('*')
        .eq('id', profile.org_id)
        .single();

      if (orgErr || !org) {
        set({ mode: 'unauthenticated', authError: orgErr?.message || 'Unable to load your business workspace.' });
        return;
      }

      if (!org.is_active && profile.role !== 'super_admin') {
        await supabase.auth.signOut();
        set({ mode: 'unauthenticated', authError: 'This business workspace is currently paused. Contact support.' });
        return;
      }

      applyBrandBranding({ businessName: org.name, theme });
      set({
        mode: 'ready',
        isPreviewMode: false,
        organization: org as Organization,
        profile: profile as UserProfile,
        authError: null,
      });
    } catch (err) {
      set({ mode: 'unauthenticated', authError: err instanceof Error ? err.message : 'Unable to reach cloud server.' });
    }
  },

  signIn: async (email, password) => {
    set({ authError: null });
    const supabase = getSupabaseClient();
    if (!supabase) {
      set({ authError: 'Cloud server is not configured.' });
      return false;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      set({ authError: error.message });
      return false;
    }
    await get().initialize();
    return true;
  },

  signOut: async () => {
    const supabase = getSupabaseClient();
    if (supabase && !get().isPreviewMode) {
      await supabase.auth.signOut();
    }
    applyBrandBranding({ theme: get().theme });
    set({
      mode: 'unauthenticated',
      isPreviewMode: false,
      organization: null,
      profile: null,
      activeNav: 'dashboard',
      selectedInvoiceId: null,
      authError: null,
    });
  },

  completeOnboarding: async ({ org, adminName, seedItems }) => {
    const theme = get().theme;
    if (get().isPreviewMode) {
      const localOrg: Organization = { ...org, id: 'preview-org-1', is_active: true };
      localStorage.setItem(PREVIEW_ORG_KEY, JSON.stringify(localOrg));
      localStorage.setItem(PREVIEW_ITEMS_KEY, JSON.stringify(seedItems));
      applyBrandBranding({ businessName: localOrg.name, theme });
      set({
        mode: 'ready',
        organization: localOrg,
        previewItems: seedItems,
        profile: {
          id: 'preview-admin',
          org_id: localOrg.id,
          full_name: adminName || localOrg.owner_name || 'Owner',
          username: 'admin',
          role: 'super_admin',
          is_active: true,
        },
        activeNav: 'dashboard',
      });
      return { ok: true };
    }

    const supabase = getSupabaseClient();
    if (!supabase) return { ok: false, error: 'Cloud server is not configured.' };

    const { data, error } = await supabase.rpc('bootstrap_first_org', {
      p_payload: {
        ...org,
        admin_name: adminName,
        seed_items: seedItems,
      },
    });

    if (error || !data?.organization) {
      return { ok: false, error: error?.message || 'Failed to set up business workspace.' };
    }

    const createdOrg = data.organization as Organization;
    const createdProfile = data.profile as UserProfile;
    applyBrandBranding({ businessName: createdOrg.name, theme });
    set({
      mode: 'ready',
      organization: createdOrg,
      profile: createdProfile,
      activeNav: 'dashboard',
    });
    return { ok: true };
  },

  updateOrganization: async (patch) => {
    const current = get().organization;
    if (!current) return { ok: false, error: 'No active workspace.' };
    const updated: Organization = { ...current, ...patch };

    if (get().isPreviewMode) {
      localStorage.setItem(PREVIEW_ORG_KEY, JSON.stringify(updated));
      applyBrandBranding({ businessName: updated.name, theme: get().theme });
      set({ organization: updated });
      return { ok: true };
    }

    const supabase = getSupabaseClient();
    if (!supabase) return { ok: false, error: 'Not connected.' };

    const { data, error } = await supabase
      .from('organizations')
      .update(patch)
      .eq('id', current.id)
      .select()
      .single();

    if (error || !data) {
      return { ok: false, error: error?.message || 'Failed to save changes.' };
    }

    const persisted = data as Organization;
    applyBrandBranding({ businessName: persisted.name, theme: get().theme });
    set({ organization: persisted });
    return { ok: true };
  },
}));
