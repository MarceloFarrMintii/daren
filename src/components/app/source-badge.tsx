"use client"

import { useCopy } from "./language"
import { BotIcon, CodeIcon, SparklesIcon, TerminalIcon, UserIcon } from "lucide-react"
import type { Source } from "@/lib/core/types"
import { cn } from "@/lib/utils"

const MAP: Record<Source, { label: string; icon: typeof BotIcon; className: string }> = {
  mcp: { label: "Agent", icon: BotIcon, className: "bg-brand-2/12 text-brand-2" },
  api: { label: "API", icon: CodeIcon, className: "bg-chart-4/15 text-teal-900" },
  cli: { label: "CLI", icon: TerminalIcon, className: "bg-chart-3/20 text-amber-900" },
  ui: { label: "You", icon: UserIcon, className: "bg-muted text-muted-foreground" },
  system: { label: "System", icon: SparklesIcon, className: "bg-muted text-muted-foreground" },
}

export function SourceBadge({ source, className }: { source: Source; className?: string }) {
  const { label } = useCopy()
  const m = MAP[source]
  const Icon = m.icon
  return (
    <span className={cn("inline-flex h-5 items-center gap-1 rounded-full px-2 text-[11px] font-medium", m.className, className)}>
      <Icon className="size-3" />
      {label(m.label)}
    </span>
  )
}

export function SourceIcon({ source }: { source: Source }) {
  const m = MAP[source]
  const Icon = m.icon
  return (
    <span className={cn("inline-flex size-7 shrink-0 items-center justify-center rounded-full", m.className)}>
      <Icon className="size-3.5" />
    </span>
  )
}
