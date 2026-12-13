import Link from "next/link"
import { ArrowUpRightIcon } from "lucide-react"
import { PageHeader } from "@/components/app/page-header"
import { ProductArt } from "@/components/app/product-art"
import { SourceBadge } from "@/components/app/source-badge"
import * as svc from "@/lib/core/service"
import { getCopy } from "@/lib/locale"
import { cn } from "@/lib/utils"
import { NewCampaign } from "./new-campaign"

export default async function CampaignsPage() {
  const [campaigns, products, { t, label, ago }] = await Promise.all([svc.listCampaigns(), svc.provider().listProducts(), getCopy()])
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader title={t("Campaigns","推广活动")} description={t("Choose a product, set a commission and plan your invitations.","选择商品、设置佣金并规划达人邀约。")}>
        <NewCampaign products={products} />
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-2">
        {campaigns.map(c => (
          <Link key={c.id} href={`/campaigns/${c.id}`} className="panel group flex min-w-0 flex-col gap-5 p-5 transition hover:-translate-y-0.5 hover:shadow-md sm:p-6">
            <div className="flex items-center gap-4">
              <ProductArt id={c.product?.id} className="size-20 rounded-2xl sm:size-24" />
              <div className="min-w-0">
                <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium capitalize",c.status === "active" ? "bg-[#dff4e7] text-emerald-800" : "bg-muted text-muted-foreground")}>{label(c.status)}</span>
                <h2 className="mt-2 text-[18px] font-semibold tracking-tight wrap-anywhere">{c.name}</h2>
                <p className="mt-1 text-xs text-muted-foreground">{c.product?.title} · {c.commissionRate}% {t("commission","佣金")}</p>
              </div>
            </div>
            <div className="mt-auto grid grid-cols-3 divide-x rounded-xl bg-muted/65 py-3 text-center">
              {[[c.stats.sent, t("Invited","已邀请")], [c.stats.replied,t("Replied","已回复")], [c.stats.pending,t("Pending","待审核")]].map(([n,title]) => (
                <div key={title}><p className="text-xl font-semibold tabular">{n}</p><p className="mt-0.5 text-xs text-muted-foreground">{title}</p></div>
              ))}
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="flex items-center gap-2"><SourceBadge source={c.createdBy} /> {ago(c.createdAt)}</span>
              <span className="flex items-center gap-1 font-medium text-brand">{t("Open campaign","查看活动")}<ArrowUpRightIcon size={14} /></span>
            </div>
          </Link>
        ))}
        {!campaigns.length && <p className="text-sm text-muted-foreground">{t("Start with a new campaign.","请先创建推广活动。")}</p>}
      </div>
    </div>
  )
}
