import { PageHeader } from "@/components/app/page-header"
import * as svc from "@/lib/core/service"
import { load } from "@/lib/core/store"
import { getCopy } from "@/lib/locale"
import { CreatorsExplorer } from "./explorer"

export default async function CreatorsPage() {
  const demo = svc.provider().mode === "demo"
  const [creators, campaigns, {t}] = await Promise.all([svc.searchCreators({limit: demo ? 200 : 60}), svc.listCampaigns(), getCopy()])
  const state = load()
  const queued = state.outreach.filter(r => r.status === "pending_approval").map(r => r.creatorId)
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader title={t("Creators","达人库")} description={t("Open a profile to see past collaborations, or select creators to draft invitations.", "查看达人档案和合作记录，或选择达人并起草邀约。")} />
      <CreatorsExplorer initial={creators} pending={queued} blocked={state.doNotContact} minSize={state.guardrails.minFollowers}
        campaigns={campaigns.filter(c => c.status === "active").map(c => ({ id: c.id, name: c.name }))} />
    </div>
  )
}
