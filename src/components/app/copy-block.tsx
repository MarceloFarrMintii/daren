"use client"

import { useState } from "react"
import { CheckIcon, CopyIcon } from "lucide-react"
import { useCopy } from "./language"
import { toast } from "@/components/ui/toast"

export function CopyBlock({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  const { t } = useCopy()
  return (
    <div className="min-w-0 overflow-hidden rounded-xl bg-[#0b2520] text-[#edf8f1]">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-1.5 text-xs font-medium text-white/80">
        {label || t("Terminal","终端")}
        <button type="button" onClick={async () => {
          try {
            await navigator.clipboard.writeText(code)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          } catch {
            toast.error(t("Clipboard unavailable. Select and copy the code manually.","无法访问剪贴板。请选中代码并手动复制。"))
          }
        }} className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-white hover:bg-white/15"
          aria-label={t("Copy ","复制 ")+(label ?? t("command","命令"))}>
          {copied ? <CheckIcon size={14}/> : <CopyIcon size={14}/>}<span role="status">{copied ? t("Copied","已复制") : t("Copy","复制")}</span>
        </button>
      </div>
      <pre className="px-4 py-3 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap wrap-anywhere"><code>{code}</code></pre>
    </div>
  )
}
