"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useCopy } from "./language"

export function LiveRefresh({ every = 12000 }: { every?: number }) {
  const router = useRouter()
  const [enabled, setEnabled] = useState(true)
  const { t } = useCopy()
  useEffect(() => {
    if (!enabled) return
    const id = setInterval(() => {
      if (document.visibilityState === "visible" && !document.activeElement?.matches("textarea, input, select, [contenteditable=true]")) router.refresh()
    }, every)
    return () => clearInterval(id)
  }, [router, every, enabled])
  return (
    <button type="button" aria-pressed={enabled} onClick={() => setEnabled(!enabled)}
      className="hidden items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground sm:flex">
      <span className={enabled ? "size-1.5 rounded-full bg-emerald-600" : "size-1.5 rounded-full bg-stone-400"} />
      {enabled ? t("Auto-refresh", "自动刷新") : t("Refresh paused", "已暂停刷新")}
    </button>
  )
}
