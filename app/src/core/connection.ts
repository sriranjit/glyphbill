import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface ConnectionConfig {
  url: string;
  anonKey: string;
  label: string;
  source: 'env' | 'custom';
}

const STORAGE_KEY = 'glyphbill.connection.v1';
const SETUP_PREFIX = 'GB1:';

export function encodeSetupCode(cfg: { url: string; anonKey: string; label?: string }): string {
  const payload = JSON.stringify({
    u: cfg.url.trim().replace(/\/+$/, ''),
    k: cfg.anonKey.trim(),
    l: (cfg.label || 'Custom Server').trim(),
  });
  const bytes = new TextEncoder().encode(payload);
  let binary = '';
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return SETUP_PREFIX + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeSetupCode(code: string): { url: string; anonKey: string; label: string } {
  const trimmed = code.trim();
  if (!trimmed.startsWith(SETUP_PREFIX)) {
    throw new Error('Setup code must start with GB1:');
  }
  const b64 = trimmed.slice(SETUP_PREFIX.length).replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const binary = atob(b64 + pad);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const parsed = JSON.parse(new TextDecoder().decode(bytes));
  if (!parsed?.u || !parsed?.k) {
    throw new Error('Setup code is missing Supabase URL or Anon Key');
  }
  return {
    url: String(parsed.u).trim().replace(/\/+$/, ''),
    anonKey: String(parsed.k).trim(),
    label: String(parsed.l || 'Custom Server').trim(),
  };
}

export function loadConnectionConfig(): ConnectionConfig | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.url && parsed?.anonKey) {
        return {
          url: String(parsed.url).replace(/\/+$/, ''),
          anonKey: String(parsed.anonKey),
          label: String(parsed.label || 'Custom Server'),
          source: 'custom',
        };
      }
    }
  } catch {
    // ignore corrupted local storage
  }

  const envUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const envKey = (
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    ''
  ).trim();
  if (envUrl && envKey) {
    return {
      url: envUrl,
      anonKey: envKey,
      label: 'Primary Cloud',
      source: 'env',
    };
  }
  return null;
}

export function saveCustomConnection(cfg: { url: string; anonKey: string; label?: string }) {
  const clean = {
    url: cfg.url.trim().replace(/\/+$/, ''),
    anonKey: cfg.anonKey.trim(),
    label: (cfg.label || 'Custom Server').trim(),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  if (window.glyphbillDesktop?.saveConnection) {
    void window.glyphbillDesktop.saveConnection(JSON.stringify(clean));
  }
  cachedClient = null;
  cachedKey = '';
}

export function clearCustomConnection() {
  localStorage.removeItem(STORAGE_KEY);
  if (window.glyphbillDesktop?.saveConnection) {
    void window.glyphbillDesktop.saveConnection('');
  }
  cachedClient = null;
  cachedKey = '';
}

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = loadConnectionConfig();
  if (!cfg) return null;
  const sig = `${cfg.url}|${cfg.anonKey}`;
  if (cachedClient && cachedKey === sig) return cachedClient;
  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  });
  cachedKey = sig;
  return cachedClient;
}
