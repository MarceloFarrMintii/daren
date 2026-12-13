import { cn } from "@/lib/utils"

export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("size-9 shrink-0", className)} aria-hidden="true">
      <rect width="40" height="40" rx="12" fill="#c0f887" />
      <path d="M10 30v-9C10 12 16 8 24 8h7v5c0 9-5 14-14 14h-2v5h-5z" fill="#103c33"/>
      <path d="M17 13.5v9l8-4.5z" fill="#c0f887"/>
    </svg>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5",className)}>
      <Mark />
      <span className="text-[21px] font-semibold tracking-[-0.055em] group-data-[collapsible=icon]:hidden">PostSprig</span>
    </span>
  )
}
