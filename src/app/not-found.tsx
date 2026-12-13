import Link from "next/link"
import { getCopy } from "@/lib/locale"

export default async function NotFound() {
  const { t } = await getCopy()
  return <div className="mx-auto grid min-h-[65vh] max-w-lg place-content-center gap-4 p-6">
    <p className="text-sm font-semibold text-brand">PostSprig · 404</p>
    <h1 className="page-title">{t("Page not found","找不到此页面")}</h1>
    <p className="text-sm text-muted-foreground">{t("This item may have been removed when the demo was reset.","重置模拟店铺后，之前的内容可能已被移除。")}</p>
    <Link href="/" className="font-medium text-brand underline">{t("Back to overview","返回概览")}</Link>
  </div>
}
