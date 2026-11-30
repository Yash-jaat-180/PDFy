export default function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <defs>
        <linearGradient id="pdfy-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4f8cff" />
          <stop offset=".5" stopColor="#a855f7" />
          <stop offset="1" stopColor="#ec4899" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="36" height="36" rx="11" fill="url(#pdfy-g)" />
      <path d="M13 11h10l6 6v12a2 2 0 0 1-2 2H13a2 2 0 0 1-2-2V13a2 2 0 0 1 2-2Z" fill="#fff" fillOpacity=".95" />
      <path d="M23 11v5a1 1 0 0 0 1 1h5" fill="none" stroke="#a855f7" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M20 19.5l1.1 2.4 2.4 1.1-2.4 1.1L20 26.5l-1.1-2.4-2.4-1.1 2.4-1.1Z" fill="#a855f7" />
    </svg>
  );
}
