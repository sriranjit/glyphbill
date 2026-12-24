export function GlyphBillLogo({ size = 32 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 512 512"
      className="shrink-0"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="gbl-bg" x1="10%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="48%" stopColor="#0d9488" />
          <stop offset="100%" stopColor="#064e3b" />
        </linearGradient>
        <radialGradient id="gbl-glow" cx="76%" cy="18%" r="58%">
          <stop offset="0%" stopColor="#a7f3d0" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#14b8a6" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="gbl-paper" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="72%" stopColor="#f0fdfa" />
          <stop offset="100%" stopColor="#d1fae5" />
        </linearGradient>
        <linearGradient id="gbl-badge" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="55%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
      </defs>

      <rect x="20" y="20" width="472" height="472" rx="116" fill="url(#gbl-bg)" />
      <rect x="20" y="20" width="472" height="472" rx="116" fill="url(#gbl-glow)" />
      <rect x="20" y="20" width="472" height="472" rx="116" fill="none" stroke="#ffffff" strokeOpacity="0.24" strokeWidth="6" />

      {/* Symmetric Serrated Receipt Silhouette */}
      <path
        d="M156 98 H356 C374 98 388 112 388 130 V394 L366 374 L344 394 L322 374 L300 394 L278 374 L256 394 L234 374 L212 394 L190 374 L168 394 L146 374 L124 394 V130 C124 112 138 98 156 98 Z"
        fill="url(#gbl-paper)"
      />
      <path
        d="M156 98 H356 C374 98 388 112 388 130 V162 H124 V130 C124 112 138 98 156 98 Z"
        fill="#0d9488"
        fillOpacity="0.15"
      />
      <circle cx="164" cy="130" r="11" fill="#0d9488" />
      <rect x="188" y="121" width="112" height="18" rx="9" fill="#0f766e" />

      <rect x="156" y="196" width="124" height="18" rx="9" fill="#0f766e" fillOpacity="0.85" />
      <rect x="304" y="196" width="52" height="18" rx="9" fill="#14b8a6" />

      <rect x="156" y="236" width="98" height="18" rx="9" fill="#14b8a6" fillOpacity="0.65" />
      <rect x="312" y="236" width="44" height="18" rx="9" fill="#5eead4" />

      <rect x="156" y="276" width="112" height="16" rx="8" fill="#5eead4" fillOpacity="0.8" />
      <rect x="304" y="276" width="52" height="16" rx="8" fill="#99f6e4" />

      <line x1="156" y1="320" x2="356" y2="320" stroke="#0d9488" strokeOpacity="0.3" strokeWidth="6" strokeDasharray="10 10" strokeLinecap="round" />
      <rect x="156" y="340" width="90" height="18" rx="9" fill="#065f46" />

      {/* Paid Checkmark Coin Badge */}
      <circle cx="358" cy="356" r="68" fill="#ffffff" />
      <circle cx="358" cy="356" r="58" fill="url(#gbl-badge)" />
      <path
        d="M331 357 L350 376 L387 336"
        fill="none"
        stroke="#ffffff"
        strokeWidth="18"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
