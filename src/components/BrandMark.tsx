/**
 * Inline vector of the extension icon (assets/icon-source.png): a purple tile with a browser window,
 * a sticky note and a pen. Drawn as SVG instead of an <img> so host-page CSP and the ban on
 * web_accessible_resources don't apply.
 */
export function BrandMark({ size = 28 }: Readonly<{ size?: number }>) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className="shrink-0 drop-shadow-sm" aria-hidden="true">
      <defs>
        <linearGradient id="keep-notes-mark-tile" x1="0.15" y1="0" x2="0.7" y2="1">
          <stop offset="0" stopColor="#a566ff" />
          <stop offset="1" stopColor="#5a3cf6" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" rx="26" fill="url(#keep-notes-mark-tile)" />
      {/* Browser window */}
      <rect x="11" y="27" width="78" height="56" rx="9" fill="#f1eefb" />
      <path d="M11 36a9 9 0 0 1 9-9h60a9 9 0 0 1 9 9v2H11z" fill="#dcd6f3" />
      <circle cx="21" cy="33" r="3" fill="#ff4040" />
      <circle cx="30" cy="33" r="3" fill="#ffc21a" />
      <circle cx="39" cy="33" r="3" fill="#27c24c" />
      <g stroke="#cfc9ea" strokeWidth="5" strokeLinecap="round">
        <path d="M20 50h14M20 60h14M20 70h14" />
      </g>
      {/* Sticky note */}
      <g transform="rotate(-8 50 62)">
        <rect x="32" y="42" width="38" height="38" rx="3" fill="#ffd95c" />
        <path d="M70 66v8a6 6 0 0 1-6 6h-8c1-6 6-11 14-14z" fill="#f7b92e" />
        <path d="M39 53h24M39 61h22M39 69h14" stroke="#34285f" strokeWidth="3.4" strokeLinecap="round" />
      </g>
      {/* Pen */}
      <path
        d="M85 34 71 58l-8 9-1.5-1.5 2-12L79 31a4.6 4.6 0 0 1 6 3z"
        fill="#34285f"
      />
      <path d="M62 66l2.5-7 4.5 4z" fill="#e7eeef" />
      {/* Sparks */}
      <path d="M74 12l-3 9M86 18l-6 6" stroke="#ffd23f" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  )
}
