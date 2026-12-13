"use client"

import { useState, useTransition } from "react"
import { Loader2Icon, ShieldCheckIcon, SparklesIcon } from "lucide-react"
import { planAction } from "@/app/actions"
import { useCopy } from "@/components/app/language"
import { Chip } from "@/components/app/chip"
import { DraftReview } from "@/components/app/draft-review"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import type { Guardrails, PlanItem, Quota } from "@/lib/core/types"

export function Planner({ campaignId }: { campaignId: string }) {
  const { t } = useCopy()
  const [size, setSize] = useState(8)
  const [plan, setPlan] = useState<{ items: PlanItem[]; quota: Quota; guardrails: Guardrails; key: number } | null>(null)
  const [pending, start] = useTransition()

  const run = () =>
    start(async () => {
      const res = await planAction(campaignId, size)
      if (!res.ok) return void toast.error(t("Could not plan", "规划失败"), { description: res.error })
      setPlan({ items: res.data.items, quota: res.data.quota, guardrails: res.data.guardrails, key: Date.now() })
    })

  return (
    <section className="panel space-y-4 p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">{t("Plan the next batch","规划下一批邀约")}</h2>
          <p className="text-sm text-muted-foreground">{t("Rank new creators and check drafts before sending.", "筛选新达人，发送前逐条检查邀约。")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[5, 8, 15].map((n) => (
            <Chip key={n} active={size === n} onClick={() => setSize(n)}>
              {n} {t("creators","位达人")}
            </Chip>
          ))}
          <Button onClick={run} disabled={pending}>
            {pending ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
            {plan ? t("Re-plan","重新规划") : t("Plan batch","生成草稿")}
          </Button>
        </div>
      </div>

      {plan ? (
        <>
          <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-muted/50 px-4 py-2.5 text-xs text-muted-foreground">
            <ShieldCheckIcon className="size-4 text-emerald-600" />
            <span>
              {t("Used","已用")} {plan.quota.used}/{plan.quota.weeklyLimit} ({plan.guardrails.quotaReservePct}% {t("reserved","预留")})
            </span>
            <Dot />
            <span>{t("Unanswered limit","未回复上限")} {plan.guardrails.maxMessagesBeforeReply}</span>
            <Dot />
            <span>{plan.guardrails.cooldownDays} {t("days between invites","天冷却期")}</span>
            <Dot />
            <span>{t("Daily cap","每日上限")} {plan.guardrails.dailyCap}</span>
          </div>
          <DraftReview key={plan.key} items={plan.items} campaignId={campaignId} />
        </>
      ) : (
        <div className="grid place-items-center rounded-3xl border border-dashed border-border py-12 text-center">
          <SparklesIcon className="size-6 text-brand-2" />
          <p className="mt-2 text-sm font-medium">{t("No batch planned yet","尚未生成草稿")}</p>
          <p className="text-xs text-muted-foreground">{t("Planning creates editable drafts. It never sends a message.", "生成的草稿可编辑，不会自动发送。")}</p>
        </div>
      )}
    </section>
  )
}

const Dot = () => <span className="size-1 rounded-full bg-muted-foreground/40" />
