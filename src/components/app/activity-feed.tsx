"use client"

import { activitySummary } from "@/lib/copy"
import { useCopy } from "./language"
import type { Activity } from "@/lib/core/types"
import { SourceBadge, SourceIcon } from "./source-badge"

export function ActivityFeed({ items }: { items: Activity[] }) {
  const { t, ago, locale } = useCopy()
  if (!items.length) return <p className="py-6 text-center text-sm text-muted-foreground">{t("Nothing yet.", "暂无记录。")}</p>
  return (
    <ol className="relative space-y-4 before:absolute before:top-2 before:bottom-2 before:left-[13px] before:w-px before:bg-border">
      {items.map((a) => (
        <li key={a.id} className="relative flex gap-3">
          <SourceIcon source={a.source} />
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-[13px] leading-snug wrap-anywhere">{activitySummary(locale,a.summary)}</p>
            <div className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
              <SourceBadge source={a.source} />
              <span>{ago(a.at)}</span>
            </div>
          </div>
        </li>
      ))}
    </ol>
  )
}
