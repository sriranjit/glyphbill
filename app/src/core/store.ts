import { create } from 'zustand';
import type { Organization, SeedCatalogItem, UserProfile } from '../types/database';
import { applyBrandBranding } from './branding';
import { getSupabaseClient } from './connection';
import { getPendingQueueCount } from './offlineDb';
import { BUSINESS_PRESETS, DEFAULT_TAILORING_ADDONS, DEFAULT_TAILORING_MEASUREMENTS } from './presets';

export type AppViewMode = 'loading' | 'unauthenticated' | 'needs_onboarding' | 'ready';
export type NavSection =
  | 'dashboard'
  | 'new_bill'
  | 'customers'
  | 'catalog'
  | 'history'
  | 'analytics'
  | 'settings';

const THEME_KEY = 'glyphbill.theme.v1';
const LOCAL_ORGS_KEY = 'glyphbill.local.orgs.v3';
const LOCAL_USERS_KEY = 'glyphbill.local.users.v3';
const LOCAL_ACTIVE_ORG_KEY = 'glyphbill.local.active_org.v3';
const LOCAL_ACTIVE_USER_KEY = 'glyphbill.local.active_user.v3';
const FORCE_CLOUD_KEY = 'glyphbill.force_cloud.v1';

export interface LocalAccount extends UserProfile {
  email: string;
  password?: string;
}

export const DEFAULT_LOCAL_ORG: Organization = {
  id: 'local-workspace-org',
  slug: 'my-business',
  name: 'My Business',
  tagline: 'Billing Workspace',
  owner_name: '',
  address: '',
  phone: '',
  email: '',
  upi_id: '',
  upi_name: 'My Business',
  gstin: '',
  currency_symbol: '₹',
  currency_code: 'INR',
  brand_color: '#0D9488',
  logo_url: '',
  signature_url: '',
  invoice_footer: 'Thank you for your business!',
  business_preset: 'tailoring',
  enabled_modules: {
    tailoring: true,
    inventory: false,
    gst: false,
    thermal_print: true,
    job_slip: true,
  },
  numbering_config: {
    mode: 'per_item',
    invoice_prefix: 'INV',
    next_invoice_seq: 1003,
    order_prefix: 'ORD',
    next_order_seq: 1005,
    customer_prefix: 'C',
    next_customer_seq: 1003,
  },
  gst_config: {
    enabled: false,
    default_rate: 5,
    inclusive: false,
  },
  addon_catalog: DEFAULT_TAILORING_ADDONS,
  measurement_catalog: DEFAULT_TAILORING_MEASUREMENTS,
  workflow_stages: ['accepted', 'cutting', 'stitching', 'ready', 'delivered'],
  staff_permissions: {
    can_view_history: true,
    max_discount_pct: 10,
  },
  is_active: true,
  created_at: new Date().toISOString(),
};

export const DEFAULT_LOCAL_ADMIN: LocalAccount = {
  id: 'local-admin-1',
  org_id: DEFAULT_LOCAL_ORG.id,
  full_name: 'Shop Admin',
  username: 'admin',
  email: 'admin@business.local',
  role: 'admin',
  is_active: true,
  created_at: new Date().toISOString(),
};

export function loadLocalOrgs(): Organization[] {
  try {
    const raw = localStorage.getItem(LOCAL_ORGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Organization[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // fallback
  }
  const initial = [DEFAULT_LOCAL_ORG];
  localStorage.setItem(LOCAL_ORGS_KEY, JSON.stringify(initial));
  return initial;
}

export function saveLocalOrgs(orgs: Organization[]) {
  localStorage.setItem(LOCAL_ORGS_KEY, JSON.stringify(orgs));
}

export function loadLocalUsers(): LocalAccount[] {
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalAccount[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((u) => (u.id === 'local-admin-1' ? { ...u, role: 'admin' } : u));
      }
    }
  } catch {
    // fallback
  }
  const initial = [DEFAULT_LOCAL_ADMIN];
  localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(initial));
  return initial;
}

export function saveLocalUsers(users: LocalAccount[]) {
  localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users));
}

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
  enterLocalWorkspace: (opts?: { orgId?: string; userId?: string }) => void;
  switchToCloudLogin: () => void;
  signIn: (email: string, password: string) => Promise<boolean>;
  signUp: (email: string, password: string) => Promise<{ ok: boolean; needsConfirmation?: boolean; error?: string }>;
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

  enterLocalWorkspace: (opts) => {
    localStorage.removeItem(FORCE_CLOUD_KEY);
    const theme = get().theme;
    const orgs = loadLocalOrgs();
    const users = loadLocalUsers();

    const targetOrgId = opts?.orgId || localStorage.getItem(LOCAL_ACTIVE_ORG_KEY) || orgs[0].id;
    const org = orgs.find((o) => o.id === targetOrgId) || orgs[0];
    localStorage.setItem(LOCAL_ACTIVE_ORG_KEY, org.id);

    const orgUsers = users.filter((u) => u.org_id === org.id && u.is_active);
    const targetUserId = opts?.userId || localStorage.getItem(LOCAL_ACTIVE_USER_KEY);
    const activeUser =
      users.find((u) => u.id === targetUserId && u.org_id === org.id && u.is_active) ||
      orgUsers[0] ||
      users[0];
    localStorage.setItem(LOCAL_ACTIVE_USER_KEY, activeUser.id);

    applyBrandBranding({ businessName: org.name, theme });
    set({
      mode: 'ready',
      isPreviewMode: true,
      organization: org,
      profile: activeUser,
      activeNav: 'dashboard',
      selectedInvoiceId: null,
      authError: null,
    });
  },

  switchToCloudLogin: () => {
    localStorage.setItem(FORCE_CLOUD_KEY, '1');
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

  initialize: async () => {
    const theme = get().theme;
    applyBrandBranding({ theme });

    // Only auto-open the local dev workspace when running Vite dev server.
    // Packaged Electron Desktop & Android Capacitor builds always launch into cloud auth
    // (unless explicitly lacking cloud env config, in which case local workspace is a safe fallback).
    const isDevServer = import.meta.env.DEV;
    if (isDevServer && localStorage.getItem(FORCE_CLOUD_KEY) !== '1') {
      get().enterLocalWorkspace();
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      get().enterLocalWorkspace();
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
    const cleanEmail = email.trim().toLowerCase();

    // Also allow signing into any locally created account when on localhost
    if (import.meta.env.DEV) {
      const localUsers = loadLocalUsers();
      const hit = localUsers.find(
        (u) =>
          u.email.toLowerCase() === cleanEmail &&
          (!u.password || u.password === password),
      );
      if (hit) {
        if (!hit.is_active) {
          set({ authError: 'This user account is disabled.' });
          return false;
        }
        get().enterLocalWorkspace({ orgId: hit.org_id, userId: hit.id });
        return true;
      }
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      set({ authError: 'Cloud server is not configured.' });
      return false;
    }

    localStorage.setItem(FORCE_CLOUD_KEY, '1');
    const { error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error) {
      set({ authError: error.message });
      return false;
    }
    await get().initialize();
    return true;
  },

  signUp: async (email, password) => {
    set({ authError: null });
    const cleanEmail = email.trim().toLowerCase();
    const supabase = getSupabaseClient();
    if (!supabase) {
      const err = 'Cloud server is not configured.';
      set({ authError: err });
      return { ok: false, error: err };
    }

    localStorage.setItem(FORCE_CLOUD_KEY, '1');
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
    });
    if (error) {
      set({ authError: error.message });
      return { ok: false, error: error.message };
    }
    // Supabase returns an empty identities array if the email is already registered
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      const err = 'An account with this email already exists. Switch to Sign In instead.';
      set({ authError: err });
      return { ok: false, error: err };
    }
    if (!data.session) {
      return { ok: true, needsConfirmation: true };
    }
    await get().initialize();
    return { ok: true, needsConfirmation: false };
  },

  signOut: async () => {
    const supabase = getSupabaseClient();
    if (supabase && !get().isPreviewMode) {
      await supabase.auth.signOut();
    }
    localStorage.setItem(FORCE_CLOUD_KEY, '1');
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
      const orgs = loadLocalOrgs();
      const localOrg: Organization = { ...org, id: `local-org-${Date.now()}`, is_active: true };
      saveLocalOrgs([localOrg, ...orgs]);
      const users = loadLocalUsers();
      const newAdmin: LocalAccount = {
        id: `local-admin-${Date.now()}`,
        org_id: localOrg.id,
        full_name: adminName || localOrg.owner_name || 'Owner',
        username: 'admin',
        email: localOrg.email || 'admin@business.com',
        role: 'admin',
        is_active: true,
      };
      saveLocalUsers([newAdmin, ...users]);
      localStorage.setItem(LOCAL_ACTIVE_ORG_KEY, localOrg.id);
      localStorage.setItem(LOCAL_ACTIVE_USER_KEY, newAdmin.id);
      applyBrandBranding({ businessName: localOrg.name, theme });
      set({
        mode: 'ready',
        organization: localOrg,
        previewItems: seedItems,
        profile: newAdmin,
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
    const profile = get().profile;
    if (!current) return { ok: false, error: 'No active workspace.' };

    const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';
    const patchKeys = Object.keys(patch);
    const isSequenceOnlyPatch = patchKeys.length === 1 && patchKeys[0] === 'numbering_config';
    if (!isAdmin && !isSequenceOnlyPatch) {
      return { ok: false, error: 'Admin access required to modify business settings.' };
    }

    const updated: Organization = { ...current, ...patch };

    if (get().isPreviewMode) {
      const orgs = loadLocalOrgs().map((o) => (o.id === current.id ? updated : o));
      saveLocalOrgs(orgs);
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
