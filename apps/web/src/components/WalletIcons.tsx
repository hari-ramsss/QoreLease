export function MetaMaskIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M20.6 3.2L13.3 8.6l1.35-3.2L20.6 3.2z" fill="#E17726" />
      <path d="M3.4 3.2l7.22 5.45-1.27-3.25L3.4 3.2z" fill="#E27625" />
      <path d="M17.95 16.55l-1.93 2.95 4.13 1.14 1.18-4.02-3.38-.07z" fill="#E27625" />
      <path d="M2.68 16.62l1.17 4.02 4.13-1.14-1.93-2.95-3.37.07z" fill="#E27625" />
      <path d="M7.75 10.65L6.6 12.4l4.08.18-.14-4.38-2.79 2.45z" fill="#E27625" />
      <path d="M16.25 10.65l-2.83-2.5-.09 4.43 4.07-.18-1.15-1.75z" fill="#E27625" />
      <path d="M7.98 19.5l2.46-1.2-2.12-1.66-.34 2.86z" fill="#E27625" />
      <path d="M13.56 18.3l2.46 1.2-.34-2.86-2.12 1.66z" fill="#E27625" />
    </svg>
  );
}

export function QoreXIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="13" height="13" rx="3.5" stroke="#2563EB" strokeWidth="2.4" />
      <path
        d="M10 8v9.5a2.5 2.5 0 002.5 2.5h6a2.5 2.5 0 002.5-2.5v-6A2.5 2.5 0 0018.5 9H14"
        stroke="#06B6D4"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path d="M12.5 12.5L20 20" stroke="#2563EB" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
