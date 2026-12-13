import Link from "next/link"
import { ArrowUpRightIcon, PackageCheckIcon, TimerIcon } from "lucide-react"
import { FollowUp } from "./follow-up"
import { MilestoneButton, SampleActions } from "@/components/app/action-buttons"
import { CreatorAvatar } from "@/components/app/creator-avatar"
import { Download } from "@/components/app/download"
import { FitPill } from "@/components/app/fit-pill"
import { PageHeader } from "@/components/app/page-header"
import { ProductArt } from "@/components/app/product-art"
import * as svc from "@/lib/core/service"
import { scoreCreator } from "@/lib/core/outreach"
import { sampleMetrics } from "@/lib/core/sample-metrics"
import { demoCreators } from "@/lib/demo/seed"
import type { SampleStatus } from "@/lib/core/types"
import { compact, money } from "@/lib/format"
import { getCopy } from "@/lib/locale"
import { cn } from "@/lib/utils"

const iso = (date?: number) => date ? new Date(date).toISOString() : ""

export default async function SamplesPage({ searchParams }: PageProps<"/samples">) {
  const [sp, all, { t, ago }] = await Promise.all([searchParams, svc.samples(), getCopy()])
  const demo = svc.provider().mode === "demo"
  const metrics = sampleMetrics(all)
  const tabs: { key: SampleStatus | "DUE"; label: string }[] = [
    { key: "PENDING", label: t("To review","待审核") },
    { key: "APPROVED", label: t("Approved","已通过") },
    { key: "SHIPPED", label: t("Shipped","已寄样") },
    { key: "DUE", label: t("Follow up","待跟进") },
    { key: "CONTENT_POSTED", label: t("Posted","已发布") },
    { key: "REJECTED", label: t("Declined","已拒绝") },
  ]
  const status = tabs.find(item => item.key === sp.s)?.key ?? "PENDING"
  const rows = (key: string) => key === "DUE" ? all.filter(x => metrics.due.includes(x.id)).sort((a,b) => a.deliveredAt! - b.deliveredAt!) : all.filter(x => x.status === key)
  const list = rows(status)
  const pool = demo ? demoCreators() : all.flatMap(x => x.creator ? [x.creator] : [])
  const threads = (await svc.inbox()).map(c => [c.creatorId,c.id] as const)
  const links = new Map(threads)
  const csvRows = [
    ["sample_id","creator","product","status","applied_utc","decision_utc","shipped_utc","delivered_utc","followed_up_utc","posted_utc","follow_up_due"],
    ...all.map(x => [x.id,x.creator?.handle,x.product?.title,x.status,iso(x.appliedAt),iso(x.decidedAt),iso(x.shippedAt),iso(x.deliveredAt),iso(x.followedUpAt),iso(x.postedAt),metrics.due.includes(x.id) ? "yes" : "no"]),
  ]
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader title={t("Samples","样品管理")} description={t("Follow each sample from request to first post.", "从申样到首次发布，逐件追踪样品进度。")}>
        <Download name="samples" rows={csvRows} />
        {status === "PENDING" && list.length > 1 && list.length <= 100 && <SampleActions ids={list.map(x => x.id)} all />}
      </PageHeader>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="panel p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-medium"><PackageCheckIcon className="size-4 text-brand"/>{t("Posted within 21 days", "签收后 21 天内发布")}</p>
            <strong className="text-2xl tracking-tight tabular">{metrics.mature ? `${metrics.posted} / ${metrics.mature}` : "—"}</strong>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{t(`Only deliveries with 21 days of follow-up. ${metrics.open} still tracking · ${metrics.missing} without a delivery date.`,`只计签收满 21 天的样品。观察中 ${metrics.open} 件，缺签收日期 ${metrics.missing} 件。`)}</p>
        </div>
        <Link href="/samples?s=DUE" className="rounded-[18px] bg-[#143e35] p-5 text-white">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-medium"><TimerIcon className="size-4 text-[#c0f887]" />{t("Ready for follow-up","需要跟进")}<ArrowUpRightIcon size={14}/></p>
            <strong className="text-2xl text-[#c0f887] tabular">{metrics.due.length}</strong>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-white/85">{t("Delivered 7+ days ago with no post or follow-up recorded. Review before contacting the creator.", "签收满 7 天且尚无发布或跟进记录。联系达人前请先核对。")}</p>
        </Link>
      </div>
      <nav aria-label={t("Sample status", "样品状态")} className="flex flex-wrap gap-1.5">
        {tabs.map(item => <Link key={item.key} aria-current={status === item.key ? "page" : undefined} href={"/samples?s=" + item.key}
          className={cn("flex h-9 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium transition", item.key === status ? "bg-[#163d34] text-white" : "bg-white text-muted-foreground ring-1 ring-border hover:bg-muted")}>
          {item.label}<span className="text-xs tabular">{rows(item.key).length}</span>
        </Link>)}
      </nav>
      {status !== "PENDING" && demo && <p className="text-xs leading-5 text-muted-foreground">{t("These buttons record simulated events only. No product ships and no video is published.", "此处只记录模拟进度，不会实际发货或发布视频。")}</p>}
      <section className="panel divide-y">
        {list.map(x => {
          const fit = x.creator ? scoreCreator(x.creator, { product: x.product }, pool).score : 0
          const thread = links.get(x.creatorId)
          const step = x.status === "APPROVED" ? "ship" : x.status === "SHIPPED" ? x.deliveredAt ? "post" : "deliver" : undefined
          const event = x.postedAt ? t("Posted", "已发布") : x.deliveredAt ? t("Delivered", "已签收") : x.shippedAt ? t("Shipped", "已发货") : x.decidedAt ? t("Reviewed", "已审核") : t("Applied", "已申请")
          return (
            <article key={x.id} className="grid items-center gap-4 p-4 sm:px-5 xl:grid-cols-[1.2fr_1fr_auto]">
              <div className="flex min-w-0 items-center gap-3">
                <CreatorAvatar name={x.creator?.name ?? "?"} hue={x.creator?.hue ?? 0} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold"><Link className="hover:text-brand hover:underline" prefetch={false} href={"/creators/"+encodeURIComponent(x.creatorId)}>{x.creator?.name}</Link> <FitPill score={fit} /></p>
                  <p className="mt-1 text-xs text-muted-foreground">{compact(x.creator?.followers ?? 0)} {t("followers","粉丝")} · {money(x.creator?.gmv30d ?? 0)} GMV</p>
                </div>
              </div>
              <div className="flex min-w-0 items-center gap-3">
                <ProductArt id={x.productId} className="size-10" />
                <div className="min-w-0">
                  <p className="text-sm font-medium">{x.product?.title}</p>
                  <p className="text-xs text-muted-foreground">{event} · {ago(x.postedAt ?? x.deliveredAt ?? x.shippedAt ?? x.decidedAt ?? x.appliedAt)}</p>
                  {x.note && status === "PENDING" && <p className="mt-1 text-xs text-muted-foreground">{x.note}</p>}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 xl:min-w-52 xl:justify-end">
                {status === "PENDING" ? <SampleActions ids={[x.id]} /> :
                  <>
                    {x.followedUpAt && <span className="rounded-full bg-muted px-2 py-1 text-xs">{t("Followed up","已跟进")}</span>}
                    {demo && metrics.due.includes(x.id) && x.creator && <FollowUp id={x.id} creator={x.creator.name} product={x.product?.title ?? "sample"} newContact={!thread}/>}
                    {thread && <Link prefetch={false} href={"/inbox?c=" + encodeURIComponent(thread)} className="inline-flex items-center gap-1 text-xs font-medium text-brand">{t("Chat", "消息")} <ArrowUpRightIcon size={14} /></Link>}
                    {step && demo && <MilestoneButton id={x.id} step={step} />}
                    {!thread && !step && <span className="text-xs text-muted-foreground">@{x.creator?.handle}</span>}
                  </>}
              </div>
            </article>
          )
        })}
        {!list.length && <p className="px-5 py-12 text-center text-sm text-muted-foreground">{t("No samples in this stage.", "此阶段暂无样品。")}</p>}
      </section>
    </div>
  )
}
