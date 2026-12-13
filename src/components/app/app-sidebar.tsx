"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { BotIcon, CheckCheckIcon, GiftIcon, LayoutDashboardIcon, MegaphoneIcon, MessageCircleIcon, Settings2Icon, UsersIcon, StoreIcon, ChevronRightIcon } from "lucide-react"
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar"
import { Logo } from "./logo"
import { useCopy } from "./language"

type Counts = { approvals: number; unread: number; samples: number }
type Item = { href: string; label: string; icon: typeof BotIcon; count?: keyof Counts }

export function AppSidebar({ counts, shopName, mode }: { counts: Counts; shopName: string; mode: "demo" | "live" }) {
  const pathname = usePathname()
  const { t } = useCopy()
  const { setOpenMobile } = useSidebar()
  const close = () => setOpenMobile(false)
  const sections: { title: string; items: Item[] }[] = [
    { title: t("Workspace", "工作台"), items: [
      { href: "/", label: t("Overview", "概览"), icon: LayoutDashboardIcon },
      { href: "/creators", label: t("Creators", "达人库"), icon: UsersIcon },
      { href: "/campaigns", label: t("Campaigns", "推广活动"), icon: MegaphoneIcon },
      { href: "/inbox", label: t("Inbox", "消息"), icon: MessageCircleIcon, count: "unread" },
      { href: "/samples", label: t("Samples", "样品管理"), icon: GiftIcon, count: "samples" },
    ] },
    { title: t("Automation", "自动化"), items: [
      { href: "/approvals", label: t("Approvals", "邀约审核"), icon: CheckCheckIcon, count: "approvals" },
      { href: "/agent", label: t("Agent & API", "智能体与 API"), icon: BotIcon },
      { href: "/settings", label: t("Shop settings", "店铺设置"), icon: Settings2Icon },
    ] },
  ]
  return (
    <Sidebar variant="inset" collapsible="icon">
      <SidebarHeader className="px-4 pt-5 pb-4 group-data-[collapsible=icon]:px-1.5">
        <Link href="/" aria-label="PostSprig" onClick={close}><Logo /></Link>
      </SidebarHeader>
      <SidebarContent>
        {sections.map(section => (
          <SidebarGroup key={section.title}>
            <SidebarGroupLabel>{section.title}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-1">
                {section.items.map(({ href, label, icon: Icon, count }) => {
                  const active = pathname === href || pathname.startsWith(href + "/")
                  return (
                    <SidebarMenuItem key={href}>
                      <SidebarMenuButton isActive={active} tooltip={label} render={<Link aria-current={active ? "page" : undefined} href={href} onClick={close} />}>
                        <Icon /><span>{label}</span>
                      </SidebarMenuButton>
                      {count && counts[count] > 0 && <SidebarMenuBadge>{counts[count]}</SidebarMenuBadge>}
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="p-2.5 pb-4 group-data-[collapsible=icon]:hidden">
        <Link href="/settings" onClick={close} className="flex items-center gap-3 rounded-xl p-3">
          <span className="grid size-8 place-items-center rounded-lg bg-white/10"><StoreIcon size={16} /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium">{shopName.replace(" (demo)", "")}</span>
            <span className="block text-[11px] text-muted-foreground">{mode === "live" ? t("Live shop", "真实店铺") : t("Simulated shop", "模拟店铺")}</span>
          </span>
          <ChevronRightIcon size={14} />
        </Link>
      </SidebarFooter>
    </Sidebar>
  )
}
