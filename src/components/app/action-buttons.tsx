"use client"

import { useTransition } from "react"
import { CheckIcon, Loader2Icon, XIcon } from "lucide-react"
import { decideApprovalsAction, reviewSamplesAction, milestoneAction } from "@/app/actions"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { useCopy } from "./language"
import type { Milestone } from "@/lib/core/demo-workflows"

export function SampleActions({ ids, all }: { ids: string[]; all?: boolean }) {
  const { t } = useCopy()
  const [pending, start] = useTransition()
  const act = (decision: "APPROVE" | "REJECT") => {
    if (all && !window.confirm(t(`Approve all ${ids.length} sample requests? This does not ship any products.`, `确认通过全部 ${ids.length} 条样品申请？此操作不发货。`))) return
    start(async () => {
      const res = await reviewSamplesAction(ids, decision)
      if (!res.ok) return void toast.error(t("Could not update","更新失败"), { description: res.error })
      const n = res.data.length
      toast.success(decision === "APPROVE" ? t(`Approved ${n} sample${n === 1 ? "" : "s"}`,`已通过 ${n} 条样品申请`) : t("Declined","已拒绝"))
    })
  }
  return (
    <div className="flex gap-1.5">
      {!all && <Button variant="outline" size="sm" disabled={pending} onClick={() => act("REJECT")}>
        <XIcon /> {t("Decline","拒绝")}
      </Button>}
      <Button size="sm" disabled={pending} onClick={() => act("APPROVE")}>
        {pending ? <Loader2Icon className="animate-spin" /> : <CheckIcon />} {all ? t("Approve all " + ids.length,"全部通过 " + ids.length) : t("Approve","通过")}
      </Button>
    </div>
  )
}

export function MilestoneButton({ id, step }: { id: string; step: Milestone }) {
  const [pending, start] = useTransition()
  const { t } = useCopy()
  const titles = { ship: t("Mark shipped", "标记已发货"), deliver: t("Mark delivered","确认签收"), post: t("Record post","记录已发布") }
  return <Button size="sm" variant="outline" disabled={pending} onClick={() => start(async () => {
    const r = await milestoneAction(id, step)
    if (!r.ok) return void toast.error(t("Could not update", "更新失败"), { description: r.error })
    toast.success(step === "post" ? t("Moved to Posted","已移至已发布") : step === "ship" ? t("Moved to Shipped","已移至已寄样") : t("Delivery recorded", "已记录签收"))
  })}>{pending && <Loader2Icon className="animate-spin" />}{titles[step]}</Button>
}

export function ApprovalActions({ ids, all }: { ids: string[]; all?: boolean }) {
  const { t } = useCopy()
  const [pending, start] = useTransition()
  const act = (approve: boolean) => {
    if (all && !window.confirm(approve ? t(`Approve and send ${ids.length} invitations?`,`确认通过并发送 ${ids.length} 条邀约？`) : t(`Reject ${ids.length} invitations?`,`确认拒绝 ${ids.length} 条邀约？`))) return
    start(async () => {
      const res = await decideApprovalsAction(ids, approve)
      if (!res.ok) return void toast.error(t("Could not update", "更新失败"), { description: res.error })
      const sent = res.data.filter(r => r.status === "sent").length
      const blocked = res.data.filter(r => r.status === "blocked")
      if (!approve) return void toast(t(`Rejected ${res.data.length}`,`已拒绝 ${res.data.length} 条`))
      if (blocked.length) toast.error(t(`${sent} sent · ${blocked.length} blocked`, `已发送 ${sent} 条，拦截 ${blocked.length} 条`), {description: blocked[0].reasons?.[0]})
      else toast.success(t(`${sent} sent`, `已发送 ${sent} 条`))
    })
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      <Button variant="outline" size="sm" disabled={pending} onClick={() => act(false)}>
        <XIcon /> {all ? t("Reject all","全部拒绝") : t("Reject","拒绝")}
      </Button>
      <Button size="sm" disabled={pending} onClick={() => act(true)}>
        {pending ? <Loader2Icon className="animate-spin" /> : <CheckIcon />} {all ? t(`Approve all ${ids.length}`,`全部通过 ${ids.length}`) : t("Approve & send","通过并发送")}
      </Button>
    </div>
  )
}
