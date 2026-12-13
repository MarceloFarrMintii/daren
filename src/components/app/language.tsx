"use client"

import { createContext, useContext } from "react"
import { LanguagesIcon } from "lucide-react"
import { copy, localeCookie, type Locale } from "@/lib/copy"

const Language = createContext<Locale>("en")
export function LanguageProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <Language.Provider value={locale}>{children}</Language.Provider>
}

export function useCopy() {
  return copy(useContext(Language))
}

export function LanguageSwitch() {
  const { t, zh } = useCopy()
  return (
    <button type="button" aria-label={t("中文 · Switch to Simplified Chinese", "English · 切换为英语")}
      onClick={() => {
        document.cookie = localeCookie + "=" + (zh ? "en" : "zh") + "; path=/; max-age=31536000; SameSite=Lax"
        window.location.reload()
      }}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border bg-card px-2.5 py-1.5 text-xs font-medium hover:bg-muted">
      <LanguagesIcon className="size-4" />
      {t("中文", "English")}
    </button>
  )
}
