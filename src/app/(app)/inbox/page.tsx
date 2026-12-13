import Link from "next/link"
import { ArrowLeftIcon, ArrowUpRightIcon, GiftIcon, MessageCircleIcon } from "lucide-react"
import { CreatorAvatar } from "@/components/app/creator-avatar"
import { ProductArt } from "@/components/app/product-art"
import { PageHeader } from "@/components/app/page-header"
import { load } from "@/lib/core/store"
import * as svc from "@/lib/core/service"
import { compact, money } from "@/lib/format"
import { getCopy } from "@/lib/locale"
import { cn } from "@/lib/utils"
import { Composer, ReadReceipt } from "./composer"

export default async function InboxPage({ searchParams }: PageProps<"/inbox">) {
  const [sp, all, products, {t, ago}] = await Promise.all([searchParams,svc.inbox(),svc.provider().listProducts(),getCopy()])
  const waiting = all.filter(c => c.awaitingUs)
  const filtered = sp.filter === "waiting"
  const list = filtered ? waiting : all
  const requested = typeof sp.c === "string" && sp.c ? sp.c : null
  const selectedId = requested ?? waiting[0]?.id ?? list[0]?.id
  const conv = selectedId && all.some(c => c.id === selectedId) ? await svc.conversation(selectedId) : null
  const url = (id?: string) => "/inbox" + (filtered ? "?filter=waiting" : "") + (id ? (filtered ? "&c=" : "?c=") + encodeURIComponent(id) : "")
  const blocked = !!conv && load().doNotContact.includes(conv.creatorId)

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader title={t("Inbox","消息")} description={t("Review creator replies and keep each collaboration in one thread.","跟进达人回复，集中查看每次合作的沟通记录。")} />
      <div className="panel grid h-[calc(100dvh-14rem)] min-h-[460px] overflow-hidden lg:grid-cols-[minmax(260px,32%)_minmax(0,1fr)]">
        <aside className={cn("min-h-0 min-w-0 flex-col lg:flex lg:border-r", requested ? "hidden" : "flex")}>
          <nav aria-label={t("Conversation filter","会话筛选")} className="flex flex-wrap gap-2 border-b px-4 py-4 text-xs font-medium">
            {[{href:"/inbox",current:!filtered,title:t("All","全部"),count:all.length},{href:"/inbox?filter=waiting",current:filtered,title:t("Needs reply","待回复"),count:waiting.length}].map(tab =>
              <Link key={tab.href} href={tab.href} prefetch={false} aria-current={tab.current ? "page":undefined} className={cn("rounded-full px-3 py-2",tab.current?"bg-[#143e35] text-white":"bg-muted hover:bg-secondary")}>{tab.title} · {tab.count}</Link>)}
          </nav>
          <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
            {list.map(c => <li key={c.id}>
              <Link href={url(c.id)} prefetch={false} scroll={false} aria-current={c.id === requested ? "page" : undefined}
                className={cn("flex gap-3 rounded-xl p-3 transition hover:bg-muted/70", c.id === selectedId && "lg:bg-[#e8f3ea]")}>
                <div className="relative">
                  <CreatorAvatar name={c.creator?.name ?? "?"} hue={c.creator?.hue ?? 0} size={40} />
                  {c.unread > 0 && <span className="absolute -top-0.5 -right-0.5 size-3 rounded-full bg-brand ring-2 ring-card"><span className="sr-only">{t("Unread","未读")}</span></span>}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={cn("truncate text-sm", c.unread ? "font-semibold" : "font-medium")}>{c.creator?.name ?? c.creatorId}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">{ago(c.updatedAt)}</span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{c.lastMessage?.from === "seller" ? t("You · ","你 · ") : ""}{c.lastMessage?.text ?? t("Collaboration card","合作卡片")}</p>
                  {c.awaitingUs && <p className="mt-1.5 text-[11px] font-medium text-primary">{t("Needs reply","待回复")}</p>}
                </div>
              </Link>
            </li>)}
            {!list.length && <li className="p-5 text-sm text-muted-foreground">{filtered ? t("All caught up.","暂无待回复的消息。") : t("No conversations yet.","暂无消息。")}</li>}
          </ul>
        </aside>
        <section className={cn("min-h-0 min-w-0 flex-col lg:flex", requested ? "flex" : "hidden")}>
          <Link href={url()} className="flex items-center gap-2 px-4 pt-3 text-xs font-medium text-brand lg:hidden"><ArrowLeftIcon size={15}/>{t("Conversations","返回会话列表")}</Link>
          {conv ? <>
            <ReadReceipt key={"receipt-"+conv.id} id={conv.id} url={url(conv.id)} explicit={!!requested} unread={conv.unread} updatedAt={conv.updatedAt}/>
            <header className="flex flex-wrap items-center gap-3 border-b px-4 py-3 md:px-5">
              <CreatorAvatar name={conv.creator?.name ?? "?"} hue={conv.creator?.hue ?? 0} size={40} />
              <div className="min-w-0 flex-1">
                <Link prefetch={false} href={"/creators/"+encodeURIComponent(conv.creatorId)} className="inline-flex items-center gap-1 font-semibold hover:text-brand">{conv.creator?.name ?? conv.creatorId}<ArrowUpRightIcon size={14}/></Link>
                <p className="text-xs text-muted-foreground">@{conv.creator?.handle} · {compact(conv.creator?.followers ?? 0)} {t("followers","粉丝")}<span className="hidden sm:inline"> · {money(conv.creator?.gmv30d ?? 0)} {t("GMV in 30d","近 30 天成交额")}</span></p>
              </div>
            </header>
            <div tabIndex={0} role="region" aria-label={t("Message history","历史消息")} className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto bg-[#f3f7f3] bg-[radial-gradient(circle_at_1px_1px,#cedfd4_0.7px,transparent_0)] [background-size:18px_18px] px-4 py-5 md:px-6">
              <div className="space-y-3">
                {conv.messages.map(m => {
                  const mine = m.from === "seller"
                  const product = m.type === "TEXT" ? null : products.find(x => x.id === m.productId)
                  return (
                    <div key={m.id} className={cn("flex", mine && "justify-end")}>
                      <span className="sr-only">{mine ? t("You","你") : conv.creator?.name}</span>
                      {m.type !== "TEXT" ? <div className="flex w-fit max-w-full items-center gap-3 rounded-2xl bg-card p-3 shadow-sm ring-1 ring-foreground/8">
                        <ProductArt id={product?.id} />
                        <div className="min-w-0">
                          <p className="flex items-center gap-1 text-[10px] tracking-wide text-muted-foreground uppercase"><GiftIcon className="size-3" /> {t("Collaboration","商品合作")}</p>
                          <p className="truncate text-sm font-medium">{product?.title ?? t("Product","商品")}</p>
                          {product && <p className="text-xs text-muted-foreground">{money(product.price,2)} · {m.commissionRate ?? product.commissionRate}% {t("commission","佣金")}</p>}
                        </div>
                      </div> : <div className={cn("max-w-[85%] rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed whitespace-pre-wrap wrap-anywhere shadow-sm sm:max-w-[75%]",mine ? "rounded-br-sm bg-primary text-white":"rounded-bl-sm bg-card ring-1 ring-foreground/8")}>
                        {m.text}
                        <span className={cn("mt-1 block text-[11px]",mine ? "text-white/85":"text-muted-foreground")}>{ago(m.at)}</span>
                      </div>}
                    </div>
                  )
                })}
              </div>
            </div>
            <Composer key={conv.id} conversationId={conv.id} remaining={conv.remainingBeforeReply} blocked={blocked} />
          </> : <div className="flex flex-1 flex-col items-center justify-center gap-3 p-4 text-sm text-muted-foreground">
            <MessageCircleIcon className="size-6"/>{requested ? t("Conversation unavailable.","该会话不存在。") : t("No conversation selected.","未选择会话。")}
            <Link className="text-brand underline" href="/inbox">{t("All conversations","所有会话")}</Link>
          </div>}
        </section>
      </div>
    </div>
  )
}
