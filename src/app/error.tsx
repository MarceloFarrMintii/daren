"use client"

import { useCopy } from "@/components/app/language"
import { Button } from "@/components/ui/button"

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  const { t } = useCopy()
  return <div className="mx-auto grid min-h-[65vh] max-w-lg place-content-center gap-4 p-6">
    <p className="text-sm font-semibold text-brand">PostSprig</p>
    <h1 className="page-title">{t("Could not load this workspace","无法加载工作区")}</h1>
    <p className="text-sm leading-relaxed text-muted-foreground">{t("Check the server log, shop mode and data directory. Keep a backup of your data before changing storage settings.","请检查服务日志、店铺模式与数据目录。更改存储设置前请先备份数据。")}</p>
    <Button className="w-fit" onClick={retry}>{t("Try again","重试")}</Button>
  </div>
}
