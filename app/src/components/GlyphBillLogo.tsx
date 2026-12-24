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
        <linearGradient id="gb-logo-bg" x1="10%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stopColor="#8b7bff" />
          <stop offset="46%" stopColor="#5e48e8" />
          <stop offset="100%" stopColor="#25166b" />
        </linearGradient>
        <radialGradient id="gb-logo-glow" cx="72%" cy="22%" r="58%">
          <stop offset="0%" stopColor="#d8b4fe" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#7c5cff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="gb-logo-s3" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#c4b5fd" stopOpacity="0.11" />
        </linearGradient>
        <linearGradient id="gb-logo-s2" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.54" />
          <stop offset="100%" stopColor="#ddd6fe" stopOpacity="0.28" />
        </linearGradient>
        <linearGradient id="gb-logo-s1" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="72%" stopColor="#f5f3ff" />
          <stop offset="100%" stopColor="#e4deff" />
        </linearGradient>
        <linearGradient id="gb-logo-rib" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#6366f1" />
        </linearGradient>
      </defs>
      <rect x="20" y="20" width="472" height="472" rx="116" fill="url(#gb-logo-bg)" />
      <rect x="20" y="20" width="472" height="472" rx="116" fill="url(#gb-logo-glow)" />
      <rect x="20" y="20" width="472" height="472" rx="116" fill="none" stroke="#ffffff" strokeOpacity="0.24" strokeWidth="6" />
      <g transform="translate(264, 256) scale(0.86) translate(-256, -256)">
        <rect x="172" y="96" width="218" height="286" rx="38" transform="rotate(7 281 239)" fill="url(#gb-logo-s3)" />
        <rect x="148" y="106" width="222" height="290" rx="38" transform="rotate(3 259 251)" fill="url(#gb-logo-s2)" />
        <rect x="120" y="120" width="236" height="296" rx="38" fill="url(#gb-logo-s1)" />
        <path d="M158 120 H174 V416 H158 C137 416 120 399 120 378 V158 C120 137 137 120 158 120 Z" fill="#4f46e5" fillOpacity="0.17" />
        <path d="M286 120 H322 V192 L304 177 L286 192 Z" fill="url(#gb-logo-rib)" />
        <circle cx="212" cy="174" r="14" fill="#6c5ce7" fillOpacity="0.22" />
        <circle cx="212" cy="174" r="7" fill="#5e48e8" />
        <rect x="196" y="224" width="122" height="18" rx="9" fill="#4f46e5" />
        <rect x="196" y="262" width="84" height="18" rx="9" fill="#8b7bff" />
        <rect x="196" y="300" width="102" height="16" rx="8" fill="#c4b5fd" />
        <rect x="196" y="346" width="122" height="26" rx="13" fill="url(#gb-logo-rib)" fillOpacity="0.24" />
        <rect x="256" y="352" width="52" height="14" rx="7" fill="#5e48e8" />
        <circle cx="212" cy="359" r="6" fill="#38bdf8" />
      </g>
    </svg>
  );
}
