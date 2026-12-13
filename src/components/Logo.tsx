export function LogoMark() {
  return (
    <span className="logo-mark" aria-hidden="true">
      <svg viewBox="0 0 64 64" fill="none">
        <rect width="64" height="64" rx="14" fill="#111923" />
        <path d="M21 10 H38 L46 18 V51 A3 3 0 0 1 43 54 H21 A3 3 0 0 1 18 51 V13 A3 3 0 0 1 21 10 Z" fill="#F5F1E8" />
        <path d="M38 10 L46 18 H41 A3 3 0 0 1 38 15 Z" fill="#C4BCA6" />
        <rect x="23" y="20" width="14" height="4" rx="2" fill="#111923" />
        <rect x="23" y="27.5" width="19" height="4" rx="2" fill="#111923" />
        <rect x="23" y="46" width="11" height="4" rx="2" fill="#111923" />
        <rect x="12" y="34" width="40" height="7" rx="3.5" fill="#FF5C35" />
      </svg>
    </span>
  );
}

export function Brand() {
  return (
    <span className="brand">
      <span className="brand-name">
        ATS<i>·</i>LAB
      </span>
    </span>
  );
}
