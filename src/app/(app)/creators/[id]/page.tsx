import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon, ArrowUpRightIcon, MessageCircleIcon } from "lucide-react"
import { CreatorAvatar } from "@/components/app/creator-avatar"
import { ProductArt } from "@/components/app/product-art"
import { getCopy } from "@/lib/locale"
import { compact, money, pct } from "@/lib/format"
import * as svc from "@/lib/core/service"
import { Preference } from "./preference"

export default async function Profile({ params }: PageProps<"/creators/[id]">) {
  const { id } = await params
  const [detail, products, {t, label, ago}] = await Promise.all([svc.creatorDetail(id), svc.provider().listProducts(), getCopy()])
  if (!detail) notFound()
  const { creator: c, samples, outreach, conversation, doNotContact } = detail
  const metrics = [
    [t("Followers","粉丝数"),compact(c.followers)],
    [t("GMV · 30 days","近 30 天成交额"),money(c.gmv30d)],
    [t("Units sold · 30 days","近 30 天销量"),compact(c.unitsSold30d)],
    [t("Engagement","互动率"),pct(c.engagementRate,1)],
    [t("Average views","平均播放量"),compact(c.avgViews)],
    [t("Video / LIVE","短视频 / 直播"),pct(c.contentMix.video)+" / "+pct(c.contentMix.live)],
  ]
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link href="/creators" className="inline-flex items-center gap-2 text-sm font-medium text-brand hover:underline"><ArrowLeftIcon size={16}/>{t("All creators","返回达人库")}</Link>
      <header className="flex flex-wrap items-center gap-4">
        <CreatorAvatar name={c.name} hue={c.hue} size={72} />
        <div className="min-w-0 flex-1 basis-52 space-y-1">
          <h1 className="page-title">{c.name}</h1>
          <p className="text-sm text-muted-foreground">@{c.handle} · {c.region} · {c.categories.map(label).join(" / ")}</p>
          <p className="text-sm">{c.bio}</p>
        </div>
        {conversation && <Link prefetch={false} href={"/inbox?c="+encodeURIComponent(conversation.id)} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-white"><MessageCircleIcon size={16}/>{t("Open conversation","查看对话")}</Link>}
      </header>
      <dl className="panel grid grid-cols-2 gap-5 p-5 sm:grid-cols-3 xl:grid-cols-6">
        {metrics.map(([k,v]) => <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="mt-2 text-xl font-semibold tracking-tight tabular">{v}</dd></div>)}
      </dl>
      <div className="grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
        <section className="panel divide-y">
          <h2 className="p-5 font-semibold">{t("Invitation history","邀约记录")}</h2>
          {outreach.map(r => <article key={r.id} className="space-y-2 p-5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="rounded-full bg-muted px-2.5 py-1 font-medium capitalize">{label(r.status)}</span>
              {r.status === "pending_approval" && <Link href="/approvals" className="text-brand underline">{t("Review","审核")}</Link>}
              <span className="text-muted-foreground">{ago(r.at)}</span>
            </div>
            <p className="leading-relaxed whitespace-pre-wrap wrap-anywhere">{r.text}</p>
            {r.reasons && <p className="text-xs text-destructive">{r.reasons.map(label).join(" · ")}</p>}
          </article>)}
          {!outreach.length && <p className="p-5 text-sm text-muted-foreground">{t("No invitations recorded. Select this creator in Creators to prepare a draft.","暂无邀约记录，可在达人库选择该达人并起草邀约。")}</p>}
        </section>
        <div className="space-y-5">
          <section className="panel space-y-4 p-5">
            <h2 className="font-semibold">{t("Contact preferences","联系设置")}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{doNotContact ? t("Contact is blocked. New invitations, queued invitations and inbox replies will be refused.","已禁止联系。新的邀约、待审核邀约和消息回复均会被拦截。") : t("Add this creator to the do-not-contact list to stop invitations and replies across all tools.","加入禁止联系名单后，所有工具均无法向该达人发出邀约或回复。")}</p>
            <Preference id={c.id} blocked={doNotContact} />
          </section>
          <section className="panel divide-y">
            <h2 className="p-5 font-semibold">{t("Samples","样品")}</h2>
            {samples.map(s => <Link key={s.id} href={"/samples?s="+s.status} className="flex items-center gap-3 p-5 text-sm hover:text-brand">
              <ProductArt id={s.productId}/>
              <div className="flex-1"><p className="font-medium">{products.find(p=>p.id===s.productId)?.title ?? s.productId}</p><p className="text-xs text-muted-foreground">{label(s.status)} · {ago(s.appliedAt)}</p></div><ArrowUpRightIcon size={16}/>
            </Link>)}
            {!samples.length && <p className="p-5 text-sm text-muted-foreground">{t("No sample requests yet.","暂无样品申请。")}</p>}
          </section>
        </div>
      </div>
    </div>
  )
}
