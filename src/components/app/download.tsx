"use client"

import { DownloadIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { csv } from "@/lib/csv"
import { useCopy } from "./language"

export function Download({ rows, name }: { rows: Parameters<typeof csv>[0]; name: string }) {
  const { t } = useCopy()
  return <Button variant="outline" size="sm" disabled={rows.length < 2} onClick={() => {
    const a = document.createElement("a")
    a.href = URL.createObjectURL(new Blob([csv(rows)], { type: "text/csv;charset=utf-8" }))
    a.download = name + ".csv"
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  }}><DownloadIcon />{t("Export CSV", "导出 CSV")}</Button>
}
