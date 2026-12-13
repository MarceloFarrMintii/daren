import { cookies } from "next/headers"
import { AppSidebar } from "@/components/app/app-sidebar"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar"
import * as svc from "@/lib/core/service"
import { Separator } from "@/components/ui/separator"
import { LiveRefresh } from "@/components/app/live-refresh"
import { LanguageSwitch } from "@/components/app/language"
import { getCopy } from "@/lib/locale"

export const dynamic = "force-dynamic"

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const shop = svc.provider()
  const [name, conversations, pendingSamples, approvals, {t}, jar] = await Promise.all([
    shop.shopName(), shop.listConversations(), shop.listSamples("PENDING"), svc.listApprovals(), getCopy(), cookies(),
  ])
  const counts = { approvals: approvals.length, unread: conversations.reduce((a, c) => a + c.unread, 0), samples: pendingSamples.length }

  return (
    <SidebarProvider defaultOpen={jar.get("sidebar_state")?.value !== "false"}>
      <AppSidebar counts={counts} shopName={name} mode={shop.mode} />
      <SidebarInset className="min-w-0">
        <header className="flex h-[60px] shrink-0 items-center gap-2 px-4 md:px-8">
          <SidebarTrigger className="-ml-1" aria-label={t("Toggle navigation", "切换导航")} />
          <Separator orientation="vertical" className="mx-1 h-4! self-center!" />
          <span className="hidden text-[13px] font-medium sm:inline">{name.replace(" (demo)", "")}</span>
          {shop.mode === "demo" ?
            <span className="rounded-full bg-[#ffedcf] px-2.5 py-1 text-[11px] font-medium text-[#824516]">{t("Demo data", "模拟数据")}</span> :
            <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-medium text-red-900">{t("Live shop · experimental", "真实店铺 · 实验功能")}</span>}
          <div className="ml-auto flex items-center gap-4"><LiveRefresh /><LanguageSwitch /></div>
        </header>
        <div className="min-w-0 flex-1 px-4 pb-10 md:px-8">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  )
}
