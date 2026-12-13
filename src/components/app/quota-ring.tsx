export function QuotaRing({ used, limit, size = 120 }: { used: number; limit: number; size?: number }) {
  const r = (size - 14) / 2
  const c = 2 * Math.PI * r
  const p = limit ? Math.min(1, used / limit) : 0
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
      <defs>
        <linearGradient id="quotaGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--brand)" />
          <stop offset="100%" stopColor="var(--brand-2)" />
        </linearGradient>
      </defs>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--muted)" strokeWidth={12} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="url(#quotaGrad)"
        strokeWidth={12}
        strokeLinecap="round"
        strokeDasharray={`${c * p} ${c}`}
        style={{ transition: "stroke-dasharray 0.8s cubic-bezier(.2,.7,.2,1)" }}
      />
    </svg>
  )
}
