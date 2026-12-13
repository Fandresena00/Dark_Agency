export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#05070d" />
      <path d="M18 14h14c11 0 18 7 18 18s-7 18-18 18H18z" fill="none" stroke="#2f7bff" strokeWidth="6" />
      <path d="M28 24l12 8-12 8z" fill="#5aa0ff" />
    </svg>
  );
}
