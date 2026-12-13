import { cn } from "@/lib/utils"

export function Chip({ active, className, ...props }: React.ComponentProps<"button"> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium whitespace-nowrap transition",
        active ? "bg-foreground text-background shadow-sm" : "bg-muted/70 text-foreground/70 hover:bg-muted hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}
