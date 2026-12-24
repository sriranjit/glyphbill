function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return { r: 124, g: 45, b: 79 }; // fallback #7C2D4F
  }
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixRgb(a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }, weightB: number) {
  return {
    r: a.r * (1 - weightB) + b.r * weightB,
    g: a.g * (1 - weightB) + b.g * weightB,
    b: a.b * (1 - weightB) + b.b * weightB,
  };
}

function relativeLuminance({ r, g, b }: { r: number; g: number; b: number }): number {
  const srgb = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

export function applyBrandBranding(opts: {
  brandColor?: string;
  businessName?: string;
  theme?: 'light' | 'dark';
}) {
  const root = document.documentElement;
  const theme = opts.theme || (root.getAttribute('data-theme') as 'light' | 'dark') || 'light';
  root.setAttribute('data-theme', theme);

  const baseHex = opts.brandColor || '#7C2D4F';
  const base = hexToRgb(baseHex);
  const darkBase = mixRgb(base, { r: 255, g: 255, b: 255 }, 0.34);
  const active = theme === 'dark' ? darkBase : base;
  const hover = theme === 'dark'
    ? mixRgb(active, { r: 255, g: 255, b: 255 }, 0.14)
    : mixRgb(active, { r: 0, g: 0, b: 0 }, 0.14);

  const lum = relativeLuminance(active);
  const fg = lum > 0.42 ? '#111318' : '#FFFFFF';

  root.style.setProperty('--accent', rgbToHex(active.r, active.g, active.b));
  root.style.setProperty('--accent-hover', rgbToHex(hover.r, hover.g, hover.b));
  root.style.setProperty('--accent-fg', fg);
  root.style.setProperty('--accent-soft', `rgba(${Math.round(active.r)}, ${Math.round(active.g)}, ${Math.round(active.b)}, ${theme === 'dark' ? '0.18' : '0.10'})`);
  root.style.setProperty('--accent-ring', `rgba(${Math.round(active.r)}, ${Math.round(active.g)}, ${Math.round(active.b)}, 0.32)`);

  if (opts.businessName) {
    document.title = `${opts.businessName} — GlyphBill`;
  } else {
    document.title = 'GlyphBill';
  }
}
