import Link from "next/link"
import { ArrowRightIcon, CheckCheckIcon, GiftIcon, MessageCircleIcon, PlusIcon, ArrowUpRightIcon } from "lucide-react"
import { ActivityFeed } from "@/components/app/activity-feed"
import { CreatorAvatar } from "@/components/app/creator-avatar"
import { ProductArt } from "@/components/app/product-art"
import { SalesChart } from "@/components/app/sales-chart"
import { TryDemo } from "@/components/app/try-demo"
import { buttonVariants } from "@/components/ui/button"
import * as svc from "@/lib/core/service"
import { getCopy } from "@/lib/locale"
import { pct, timeUntil } from "@/lib/format"
import { cn } from "@/lib/utils"

export default async function OverviewPage() {
  const [o, { t, label }, conversations] = await Promise.all([svc.overview(), getCopy(), svc.inbox()])
  const k = o.kpis
  const waiting = conversations.filter(c => c.awaitingUs)
  const tasks = [
    { href: "/approvals", title: t("Drafts to approve", "待审核邀约"), count: k.pendingApprovals, icon: CheckCheckIcon, color: "bg-[#eae5ff]" },
    { href: "/inbox?filter=waiting", title: t("Waiting for a reply", "待回复会话"), count: waiting.length, icon: MessageCircleIcon, color: "bg-[#d9f5ea]" },
    { href: "/samples", title: t("Sample requests", "待审核样品申请"), count: k.pendingSamples, icon: GiftIcon, color: "bg-[#ffead7]" },
  ]
  const left = Math.max(0, o.quota.weeklyLimit - o.quota.used)
  const reset = timeUntil(o.quota.resetsAt)
  const active = o.campaigns.find(x => x.status === "active")
  const example = o.mode === "demo" && svc.getGuardrails().requireApproval && !k.pendingApprovals

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">{t("Overview", "概览")}</h1>
        <div className="flex flex-wrap items-center gap-2">
          {example ? <TryDemo /> : k.pendingApprovals > 0 ?
            <Link href="/approvals" className={buttonVariants()}><CheckCheckIcon />{t("Review drafts", "审核邀约")}</Link> : null}
          <Link href={active ? "/campaigns/" + active.id : "/campaigns"} className={buttonVariants({variant: example || k.pendingApprovals > 0 ? "outline" : "default"})}>
            <PlusIcon />{t("Plan outreach", "规划邀约")}
          </Link>
        </div>
      </div>
      <section className="grid gap-5 lg:grid-cols-[minmax(0,1.82fr)_minmax(280px,1fr)]">
        <div className="panel min-w-0 p-5 sm:p-6">
          {o.mode === "live" && <p className="mb-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">{t("Partial data · Up to 100 orders in 60 days. Confirm totals in Seller Center.", "数据不完整 · 60 天内最多 100 笔订单。请在卖家中心核对。")}</p>}
          <SalesChart data={o.sales} change={o.mode === "live" ? 0 : k.gmvChange} />
        </div>
        <div className="flex flex-col gap-4">
          <div className="panel flex-1 px-5 pt-5 pb-2">
            <h2 className="mb-2 font-semibold">{t("Needs attention", "待办事项")}</h2>
            <div className="divide-y">
              {tasks.map(({ href, title, count, icon: Icon, color }) => (
                <Link key={href} href={href} className="group flex items-center gap-3 py-3 text-sm hover:text-brand">
                  <span className={cn("grid size-8 place-items-center rounded-[10px] text-[#173e36]", color)}><Icon size={16} /></span>
                  {title}<strong className="ml-auto tabular">{count}</strong>
                  <ArrowRightIcon className="size-4 text-muted-foreground transition group-hover:translate-x-1" />
                </Link>
              ))}
            </div>
          </div>
          <Link href="/campaigns" className="relative isolate overflow-hidden rounded-[18px] bg-[#123e35] p-5 text-white">
            <svg aria-hidden className="absolute -top-12 -right-14 -z-10 w-52 text-[#c2fa84]/45" viewBox="0 0 200 200">
              {Array.from({length: 18}, (_,i) => <ellipse key={i} cx="100" cy="100" rx="96" ry="33" transform={`rotate(${i*7} 100 100)`} fill="none" stroke="currentColor" />)}
            </svg>
            <div className="text-sm font-medium">{t("Weekly invites", "本周邀约额度")}</div>
            <p className="my-2 text-sm"><b className="text-[32px] font-medium tracking-tight text-[#c0f887] tabular">{left}</b> {t("left of " + o.quota.weeklyLimit, "剩余 / 共 " + o.quota.weeklyLimit + " 次")}</p>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/20"><div className="h-full bg-[#c0f887]" style={{width: pct(left / Math.max(1,o.quota.weeklyLimit))}} /></div>
            <p className="mt-2.5 text-xs text-white/85">{t(o.quota.used + " used · Resets in " + reset, "已用 " + o.quota.used + " 次 · " + reset.replace("h"," 小时").replace("d"," 天") + "后重置")}</p>
          </Link>
        </div>
      </section>
      <section className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="panel min-w-0 px-5 py-5 sm:px-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">{t("Campaigns", "推广活动")}</h2>
            <Link href="/campaigns" className="inline-flex items-center gap-1 text-xs font-medium text-brand">{t("View all", "查看全部")}<ArrowUpRightIcon size={14} /></Link>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{t(k.contactedWeek + " invites sent in the last 7 days", "过去 7 天发送了 " + k.contactedWeek + " 条邀约")}</p>
          <div className="mt-3 divide-y">
            {o.campaigns.slice(0,3).map(c => {
              const product = o.products.find(p => p.id === c.productId)
              return <Link key={c.id} href={`/campaigns/${c.id}`} className="group flex items-center gap-3 py-3.5 hover:text-brand">
                <ProductArt id={product?.id} className="size-14" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{c.name}</p>
                  <p className="mt-1 truncate text-xs text-muted-foreground">{product?.title} · {c.commissionRate}% {t("commission", "佣金")}</p>
                </div>
                <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium capitalize", c.status === "active" ? "bg-[#dff4e7] text-emerald-800" : "bg-muted text-muted-foreground")}>{label(c.status)}</span>
                <ArrowRightIcon className="hidden size-4 text-muted-foreground transition group-hover:translate-x-0.5 sm:block" />
              </Link>
            })}
            {!o.campaigns.length && <Link className="text-sm text-brand" href="/campaigns">{t("Create a campaign", "创建推广活动")}</Link>}
          </div>
        </div>
        <div className="panel min-w-0 p-5">
          <div className="flex justify-between gap-2">
            <h2 className="font-semibold">{t("Creator replies", "达人回复")}</h2>
            <Link href="/inbox" className="inline-flex items-center gap-1 text-xs font-medium text-brand">{t("Inbox", "消息")} <ArrowUpRightIcon size={14} /></Link>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{t(pct(k.replyRate) + " of conversations have a reply", pct(k.replyRate) + " 的会话已有回复")}</p>
          <div className="mt-3 space-y-1">
            {waiting.slice(0,3).map(c => <Link key={c.id} href={"/inbox?c=" + encodeURIComponent(c.id)} prefetch={false} className="flex items-center gap-3 rounded-xl py-2 hover:bg-muted">
              <CreatorAvatar name={c.creator?.name ?? "?"} hue={c.creator?.hue ?? 0} size={36} />
              <div className="min-w-0"><p className="truncate text-[13px] font-medium">{c.creator?.name}</p><p className="truncate text-xs text-muted-foreground">{c.lastMessage?.text}</p></div>
              {c.unread > 0 && <span className="ml-auto size-2 shrink-0 rounded-full bg-brand" />}
            </Link>)}
            {!waiting.length && <p className="py-6 text-sm text-muted-foreground">{t("All caught up.", "消息已全部处理。")}</p>}
          </div>
        </div>
      </section>
      <section className="panel p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{t("Recent actions", "最近操作")}</h2>
          <Link href="/agent#audit" className="text-xs font-medium text-brand">{t("View log", "操作记录")} ↗</Link>
        </div>
        <ActivityFeed items={o.activity.slice(0,4)} />
      </section>
    </div>
  )
}
