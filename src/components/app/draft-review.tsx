"use client"

import { useState, useTransition } from "react"
import { AlertTriangleIcon, CheckIcon, Loader2Icon, SendIcon } from "lucide-react"
import { sendAction } from "@/app/actions"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { toast } from "@/components/ui/toast"
import type { PlanItem } from "@/lib/core/types"
import { compact, money } from "@/lib/format"
import { cn } from "@/lib/utils"
import { CreatorAvatar } from "./creator-avatar"
import { useCopy } from "./language"
import { FitPill } from "./fit-pill"

export function DraftReview({ items, campaignId, onDone, compactLayout }: { items: PlanItem[]; campaignId?: string; onDone?: () => void; compactLayout?: boolean }) {
  const {t, label} = useCopy()
  const [messages, setMessages] = useState(() => Object.fromEntries(items.map((i) => [i.creator.id, i.message])))
  const [picked, setPicked] = useState(() => new Set(items.filter((i) => !i.blocked.length).map((i) => i.creator.id)))
  const [sent, setSent] = useState<Record<string, string>>({})
  const [failures, setFailures] = useState<Record<string,string>>({})
  const [pending, start] = useTransition()

  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const send = () =>
    start(async () => {
      const payload = items.filter((i) => picked.has(i.creator.id) && !sent[i.creator.id]).map((i) => ({ creatorId: i.creator.id, message: messages[i.creator.id] }))
      const res = await sendAction(campaignId, payload)
      if (!res.ok) {
        toast.error(t("Could not send", "发送失败"), { description: res.error })
        return
      }
      const map: Record<string, string> = {}
      for (const r of res.data) if (r.status !== "blocked") map[r.creatorId] = r.status
      setSent((s) => ({ ...s, ...map }))
      const ok = res.data.filter((r) => r.status === "sent").length
      const blocked = res.data.filter((r) => r.status === "blocked")
      setFailures(Object.fromEntries(blocked.map(r => [r.creatorId, r.reasons?.map(label).join(" · ") ?? t("Blocked", "已拦截")])))
      if (blocked.length) toast.error(t(`${ok} sent · ${blocked.length} blocked`,`已发送 ${ok} 条，拦截 ${blocked.length} 条`), {description:label(blocked[0].reasons?.[0] ?? "")})
      else toast.success(t(`${ok} invitation${ok === 1 ? "" : "s"} sent`,`已发送 ${ok} 条邀约`), {description:t("Check the inbox for replies.", "可在消息中查看回复。")})
      if (ok) onDone?.()
    })

  const count = items.filter((i) => picked.has(i.creator.id) && !sent[i.creator.id]).length

  if (!items.length) return <p className="py-4 text-sm text-muted-foreground">{t("No new creators match this campaign. Check existing invitations and creator filters.", "暂无匹配的新达人，请检查已发邀约及筛选条件。")}</p>
  return (
    <div className="space-y-3">
      <ul className={cn("space-y-3", compactLayout && "max-h-[55vh] overflow-y-auto pr-1")}>
        {items.map((i) => {
          const status = sent[i.creator.id]
          const blocked = i.blocked.length > 0
          return (
            <li
              key={i.creator.id}
              className={cn(
                "rounded-3xl bg-card p-4 ring-1 ring-foreground/6 transition",
                picked.has(i.creator.id) && !status && "ring-brand/40",
                (blocked || status) && "bg-muted/30"
              )}
            >
              <div className="flex items-start gap-3">
                <Checkbox
                  className="mt-3"
                  checked={picked.has(i.creator.id) && !status}
                  disabled={blocked || !!status || pending}
                  onCheckedChange={() => toggle(i.creator.id)}
                  aria-label={t("Select ","选择 ") + i.creator.name}
                />
                <CreatorAvatar name={i.creator.name} hue={i.creator.hue} size={40} />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-medium">{i.creator.name}</span>
                    <span className="text-xs text-muted-foreground">@{i.creator.handle}</span>
                    <FitPill score={i.score} />
                    <span className="text-xs text-muted-foreground tabular">
                      {compact(i.creator.followers)} {t("followers","粉丝")} · {money(i.creator.gmv30d)} GMV
                    </span>
                    {status ? (
                      <span className={cn("ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium", status === "sent" ? "bg-emerald-500/12 text-emerald-700" : "bg-destructive/10 text-destructive")}>
                        {status === "sent" ? <CheckIcon className="size-3" /> : <AlertTriangleIcon className="size-3" />}
                        {status === "sent" ? t("Sent","已发送") : label(status)}
                      </span>
                    ) : null}
                  </div>
                  {i.reasons.length ? <p className="text-xs text-muted-foreground">{i.reasons.map(label).join(" · ")}</p> : null}
                  <textarea
                    aria-label={t("Invitation for ","邀约对象 ") + i.creator.name}
                    maxLength={2000}
                    value={messages[i.creator.id]}
                    onChange={(e) => setMessages((m) => ({ ...m, [i.creator.id]: e.target.value }))}
                    disabled={!!status || pending || blocked}
                    rows={compactLayout ? 4 : 3}
                    className="w-full resize-none rounded-2xl bg-muted/50 px-3 py-2 text-[13px] leading-relaxed outline-none focus:bg-background focus:ring-2 focus:ring-brand/30"
                  />
                  {blocked || failures[i.creator.id] ? (
                    <p className="flex items-start gap-1.5 text-xs text-destructive">
                      <AlertTriangleIcon className="mt-px size-3.5 shrink-0" />
                      {failures[i.creator.id] ?? i.blocked.map(label).join(" · ")}
                    </p>
                  ) : null}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
      <div className="sticky bottom-2 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-3 shadow-md">
        <p className="text-xs text-muted-foreground">{t("Sending limits are checked again on send.","发送时会再次检查限制。")}</p>
        <Button onClick={send} disabled={!count || pending} className="bg-brand-gradient shadow-md shadow-brand/25 hover:opacity-90">
          {pending ? <Loader2Icon className="animate-spin" /> : <SendIcon />}
          {t(`Send ${count} invite${count === 1 ? "" : "s"}`, `发送 ${count} 条邀约`)}
        </Button>
      </div>
    </div>
  )
}
