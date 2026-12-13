import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronLeftIcon } from "lucide-react"
import { SourceBadge } from "@/components/app/source-badge"
import { ProductArt } from "@/components/app/product-art"
import * as svc from "@/lib/core/service"
import { load } from "@/lib/core/store"
import { getCopy } from "@/lib/locale"
import { Planner } from "./planner"

export default async function CampaignPage({ params }: PageProps<"/campaigns/[id]">) {
  const { id } = await params
  const {t, label, ago} = await getCopy()
  const campaign = (await svc.listCampaigns()).find(c => c.id === id)
  if (!campaign) notFound()
  const records = load().outreach.filter(o => o.campaignId === id).slice(0,12)
  const creators = await Promise.all(records.map(r => svc.provider().getCreator(r.creatorId)))
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Link href="/campaigns" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeftIcon className="size-4" /> {t("Campaigns","推广活动")}
      </Link>
      <section className="panel flex flex-wrap items-center gap-5 p-5 sm:p-6">
        <ProductArt id={campaign.product?.id} className="size-24 rounded-2xl sm:size-36" />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-xs font-medium text-muted-foreground">{campaign.product?.title} · {campaign.commissionRate}% {t("commission","佣金")}</p>
          <h1 className="page-title wrap-anywhere">{campaign.name}</h1>
          <p className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
            <span>{campaign.stats.sent} {t("invited","已邀请")}</span><span>{campaign.stats.replied} {t("replied","已回复")}</span><span>{campaign.stats.pending} {t("pending","待审核")}</span>
          </p>
          <details className="text-[13px]">
            <summary className="cursor-pointer font-medium text-brand">{t("Invitation template","邀约模板")}</summary>
            <p className="mt-2 leading-relaxed whitespace-pre-wrap wrap-anywhere">{campaign.template}</p>
          </details>
        </div>
      </section>
      {campaign.status === "active" ? <Planner campaignId={campaign.id} /> : (
        <p className="text-sm text-muted-foreground">
          {campaign.status === "done" ? t("This campaign has ended.", "此活动已结束。") : t("This campaign is a draft.", "此活动仍为草稿。")}
        </p>
      )}
      {records.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">{t("Recent invitations","最近邀约")}</h2>
          <div className="panel divide-y">
            {records.map((r,i) => (
              <div key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <span className="w-32 truncate font-medium">@{creators[i]?.handle ?? r.creatorId}</span>
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{r.text}</span>
                <SourceBadge source={r.source} />
                <span className="w-24 text-right text-xs text-muted-foreground">{r.status === "sent" ? ago(r.at) : label(r.status)}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
