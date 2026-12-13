import Link from "next/link"
import { CheckCheckIcon, ShieldCheckIcon, StarIcon } from "lucide-react"
import { ApprovalActions } from "@/components/app/action-buttons"
import { CreatorAvatar } from "@/components/app/creator-avatar"
import { PageHeader } from "@/components/app/page-header"
import { SourceBadge } from "@/components/app/source-badge"
import { TryDemo } from "@/components/app/try-demo"
import * as svc from "@/lib/core/service"
import { compact, money } from "@/lib/format"
import { getCopy } from "@/lib/locale"
import { reviewedExample } from "@/lib/core/demo-workflows"
import { homepage } from "../../../../package.json"

export default async function ApprovalsPage() {
  const [items, { t, ago }] = await Promise.all([svc.listApprovals(), getCopy()])
  const enabled = svc.getGuardrails().requireApproval
  const demo = svc.provider().mode === "demo"
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader title={t("Approvals","邀约审核")} description={t("Review each invitation before it leaves the queue.", "逐条检查智能体提交的邀约。")}>
        {items.length > 1 && items.length <= 100 && <ApprovalActions ids={items.map(i => i.id)} all />}
      </PageHeader>
      <div className="flex items-center gap-3 rounded-2xl bg-[#e5efe8] px-5 py-4 text-sm">
        <ShieldCheckIcon className="size-5 shrink-0 text-emerald-800" />
        <span className="flex-1">
          {enabled ? t("New agent invites require review. Sending limits are checked again on approval.","新智能体邀约需人工审核。通过时将再次检查发送限制。") : t("Approval is off for new agent invites. Existing drafts still need a decision.","新邀约已关闭人工审核。现有草稿仍需处理。")}
        </span>
        <Link href="/agent#guardrails" className="text-xs font-semibold text-brand hover:underline">{t("Settings","设置")}</Link>
      </div>
      {items.length ? (
        <ul className="space-y-4">
          {items.map(i => (
            <li key={i.id} className="panel space-y-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-3">
                <CreatorAvatar name={i.creator?.name ?? "?"} hue={i.creator?.hue ?? 0} size={44} />
                <div className="min-w-32 flex-1">
                  <p className="text-sm font-semibold">{i.creator?.name} <span className="text-xs font-normal text-muted-foreground">@{i.creator?.handle}</span></p>
                  <p className="mt-1 text-xs text-muted-foreground wrap-anywhere">{compact(i.creator?.followers ?? 0)} {t("followers","粉丝")} · {money(i.creator?.gmv30d ?? 0)} GMV · {i.campaign?.name ?? t("No campaign","无活动")}</p>
                </div>
                <SourceBadge source={i.source} />
                <span className="text-xs text-muted-foreground">{ago(i.at)}</span>
              </div>
              <p className="rounded-xl bg-muted/60 px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">{i.text}</p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">{demo ? t("Simulated send · No one will be contacted","模拟发送 · 不会联系真实达人") : t("Sends to a real creator", "将发送给真实达人")}</p>
                <ApprovalActions ids={[i.id]} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="panel grid place-items-center gap-3 px-4 py-16 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-[#c0f887]"><CheckCheckIcon /></span>
          <p className="font-semibold">{t("No invitations waiting", "暂无待审核邀约")}</p>
          <p className="mb-2 max-w-sm text-sm text-muted-foreground">{demo && enabled ? t("Try the workflow with up to three example drafts from the Vitamin C campaign. No agent or account needed.","用维 C 活动的最多三条示例草稿体验审核流程，无需账号或智能体。") : t("New invitations queued for review will appear here.", "待审核的新邀约会在这里显示。")}</p>
          {demo && enabled && <TryDemo />}
          {demo && reviewedExample() && (
            <div className="mt-1 flex w-full max-w-md flex-wrap items-center justify-center gap-2 rounded-xl bg-[#eff7ee] px-4 py-3 text-sm">
              <span>{t("Useful workflow? Save it for later.", "想保留这套流程？可以收藏项目。")}</span>
              <a href={homepage} target="_blank" rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-emerald-900/20 bg-white px-3 font-semibold text-brand hover:underline">
                <StarIcon aria-hidden="true" className="size-4" />
                {t("Star on GitHub", "在 GitHub 上点 Star")}
              </a>
            </div>
          )}
          <Link className="text-sm font-medium text-brand" href="/inbox">{t("Open inbox","打开消息")} →</Link>
        </div>
      )}
    </div>
  )
}
