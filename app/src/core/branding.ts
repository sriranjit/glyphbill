/**
 * GlyphBill Branding Helper
 * Keeps the app UI strictly identical to GlyphBook's Obsidian Dark & Crisp Light themes
 * while applying each tenant's custom business name & logo across window title, chrome, and invoices.
 */
export function applyBrandBranding(opts: {
  businessName?: string;
  theme?: 'light' | 'dark';
}) {
  const root = document.documentElement;
  const theme = opts.theme || (root.getAttribute('data-theme') as 'light' | 'dark') || 'dark';
  root.setAttribute('data-theme', theme);
  document.title = opts.businessName ? `${opts.businessName} — GlyphBill` : 'GlyphBill';
}
