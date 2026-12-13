"use client"

import { useState, useTransition } from "react"
import { Loader2Icon, SaveIcon } from "lucide-react"
import { updateGuardrailsAction } from "@/app/actions"
import { useCopy } from "@/components/app/language"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toast"
import type { Guardrails } from "@/lib/core/types"

export function GuardrailsForm({ initial }: { initial: Guardrails }) {
  const { t } = useCopy()
  const [approval,setApproval] = useState(initial.requireApproval)
  const [pending, start] = useTransition()
  const fields = [
    {key:"maxMessagesBeforeReply",label:t("Unanswered messages","最多未回复消息数"),min:1,max:5},
    {key:"cooldownDays",label:t("New invite cooldown (days)","首次邀约冷却期（天）"),min:0,max:365},
    {key:"dailyCap",label:t("Invites per 24 hours","24 小时内邀约上限"),min:0,max:2000},
    {key:"minFollowers",label:t("Minimum followers","最低粉丝数"),min:0},
    {key:"quotaReservePct",label:t("Unused quota (%)","预留配额（%）"),min:0,max:100},
  ] as const
  return (
    <form className="space-y-4" onSubmit={e => {
      e.preventDefault()
      const data = new FormData(e.currentTarget)
      start(async () => {
        const patch = Object.fromEntries(fields.map(f => [f.key,Number(data.get(f.key))]))
        const blockedPhrases = [...new Set(String(data.get("phrases")).split(/[,，\n]/).map(p=>p.trim()).filter(Boolean))]
        const res = await updateGuardrailsAction({...patch,requireApproval:approval,blockedPhrases})
        if (!res.ok) return void toast.error(t("Changes not saved","保存失败"),{description:res.error})
        toast.success(t("Guardrails saved","发送限制已保存"))
      })
    }}>
      <fieldset disabled={pending} className="min-w-0 space-y-4">
        <label className="flex items-start justify-between gap-4 rounded-xl bg-[#edf5ee] p-4">
          <span>
            <span className="block text-sm font-semibold">{t("Review agent invitations","审核智能体邀约")}</span>
            <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{t("Hold outreach from MCP, REST and the CLI in Approvals. Dashboard sends, inbox replies and sample decisions take effect immediately.","MCP、REST 和命令行发起的邀约进入待审列表。控制台直接发送、消息回复和样品审核会立即生效。")}</span>
          </span>
          <Switch aria-label={t("Review agent invitations","审核智能体邀约")} checked={approval} onCheckedChange={setApproval}/>
        </label>
        {!approval && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">{t("When saved, new agent invitations can go out without review. Drafts already in the queue still need a decision.","保存后，智能体的新邀约无需审核即可发出。已有待审稿仍需处理。")}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          {fields.map(f => <label key={f.key} className="flex flex-col justify-end gap-1.5">
            <span className="text-xs font-medium">{f.label}</span>
            <input type="number" required name={f.key} defaultValue={initial[f.key]} min={f.min} max={"max" in f?f.max:undefined}
              className="h-10 w-full rounded-xl border bg-background px-3 text-sm tabular" />
          </label>)}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">{t("Unused quota stays out of reach for everyone. Set the invite cap to 0 to pause outreach. Replies allow one more unanswered message, up to five.","预留配额对所有人均不可用。将邀约上限设为 0 可暂停外联。在会话中回复可多发一条，最多累计五条未回复消息。")}</p>
        <label className="block space-y-2">
          <span className="block text-sm font-medium">{t("Blocked phrases","屏蔽词")}</span>
          <textarea rows={3} name="phrases" defaultValue={initial.blockedPhrases.join(", ")} className="block w-full rounded-xl border bg-background px-3 py-2 text-sm" />
          <span className="block text-xs text-muted-foreground">{t("Separate with commas or line breaks. Checked in invitations and replies.","用逗号或换行分隔。邀约和回复都会检查。")}</span>
        </label>
      </fieldset>
      <div className="flex justify-end"><Button type="submit" disabled={pending}>{pending ? <Loader2Icon className="animate-spin"/> : <SaveIcon/>}{t("Save guardrails","保存限制")}</Button></div>
    </form>
  )
}
