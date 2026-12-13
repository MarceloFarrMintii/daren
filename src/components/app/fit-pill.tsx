"use client"

import { useCopy } from "./language"
import { cn } from "@/lib/utils"

export function FitPill({ score, className }: { score: number; className?: string }) {
  const { t } = useCopy()
  const tone = score >= 75 ? "bg-brand-gradient text-white shadow-sm shadow-brand/25" : score >= 55 ? "bg-brand-2/12 text-brand-2" : "bg-muted text-muted-foreground"
  return (
    <span className={cn("inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-semibold tabular", tone, className)}>
      {score}
      <span className="font-normal">{t("fit", "匹配分")}</span>
    </span>
  )
}
