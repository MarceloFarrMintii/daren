import { cn } from "@/lib/utils"

export function StatCard({
  label,
  value,
  hint,
  icon,
  accent,
  className,
  children,
}: {
  label: string
  value: React.ReactNode
  hint?: React.ReactNode
  icon?: React.ReactNode
  accent?: "brand" | "violet" | "amber" | "teal"
  className?: string
  children?: React.ReactNode
}) {
  const ring = { brand: "from-brand/20", violet: "from-brand-2/20", amber: "from-brand-3/25", teal: "from-chart-4/25" }[accent ?? "brand"]
  return (
    <div className={cn("animate-rise relative overflow-hidden rounded-3xl bg-card p-5 shadow-md ring-1 ring-foreground/5", className)}>
      <div className={cn("pointer-events-none absolute -top-12 -right-12 size-32 rounded-full bg-gradient-to-br to-transparent blur-2xl", ring)} />
      <div className="relative flex items-center justify-between text-muted-foreground">
        <span className="text-xs font-medium">{label}</span>
        {icon}
      </div>
      <div className="relative mt-3 text-[28px] leading-none font-semibold tracking-tight tabular">{value}</div>
      {hint ? <div className="relative mt-2 text-xs text-muted-foreground">{hint}</div> : null}
      {children}
    </div>
  )
}
