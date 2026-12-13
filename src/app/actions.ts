"use server"

import { refresh } from "next/cache"
import { z } from "zod"
import { queueExample, markMilestone, followUpSample, type Milestone } from "@/lib/core/demo-workflows"
import * as S from "@/lib/api/schemas"
import * as svc from "@/lib/core/service"
import type { Guardrails, SampleStatus } from "@/lib/core/types"

type Result<T> = { ok: true; data: T } | { ok: false; error: string }

async function run<T>(fn: () => Promise<T> | T, doRefresh = true): Promise<Result<T>> {
  try {
    const data = await fn()
    if (doRefresh) refresh()
    return { ok: true, data }
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? e.issues.map(i => i.path.join(".") + " · " + i.message).join(", ") : (e as Error).message }
  }
}

export async function draftForAction(campaignId: string, creatorIds: string[]) {
  return run(() => svc.draftFor({ campaignId: z.string().min(1).parse(campaignId), creatorIds: z.array(z.string()).min(1).max(100).parse(creatorIds) }), false)
}

export async function planAction(campaignId: string, limit = 12) {
  return run(() => svc.planOutreach(S.planOutreach.parse({ campaignId, limit }), "ui"), false)
}

export async function sendAction(campaignId: string | undefined, items: { creatorId: string; message: string }[]) {
  return run(() => svc.sendOutreach(S.sendOutreach.parse({ campaignId, items }), "ui"))
}

export async function createCampaignAction(input: unknown) {
  return run(() => svc.createCampaign(S.createCampaign.parse(input), "ui"))
}

export async function decideApprovalsAction(ids: string[], approve: boolean) {
  return run(() => { const b = S.decideApprovals.parse({ids,approve}); return svc.decideApprovals(b.ids, b.approve, "ui") })
}

export async function openConversationAction(id: string) {
  return run(() => svc.conversation(id, { markRead: true }))
}

export async function replyAction(conversationId: string, text: string) {
  return run(() => svc.replyTo(conversationId, S.reply.parse({ text }).text, "ui"))
}

export async function suggestReplyAction(conversationId: string) {
  return run(() => svc.suggestReply(conversationId), false)
}

export async function reviewSamplesAction(ids: string[], decision: "APPROVE" | "REJECT") {
  return run(() => { const b = S.reviewSamples.parse({ids,decision}); return svc.reviewSamples(b.ids, b.decision, undefined, "ui") })
}

export async function samplesAction(status?: SampleStatus) {
  return run(() => svc.samples(status), false)
}

export async function updateGuardrailsAction(patch: Partial<Guardrails>) {
  return run(() => svc.updateGuardrails(S.guardrailsPatch.parse(patch), "ui"))
}

export async function resetDemoAction() {
  return run(() => svc.resetDemo())
}

export async function queueExampleAction() {
  return run(queueExample)
}

export async function milestoneAction(id: string, step: Milestone) {
  return run(() => markMilestone(z.string().min(1).parse(id), z.enum(["ship", "deliver", "post"]).parse(step)))
}

export async function followUpAction(id: string, text: string) {
  return run(() => followUpSample(z.string().min(1).parse(id), S.reply.parse({text}).text))
}

export async function contactPreferenceAction(id: string, blocked: boolean) {
  return run(async () => {
    const creator = await svc.provider().getCreator(z.string().min(1).parse(id))
    if (!creator) throw new Error("Creator not found")
    svc.setDoNotContact(creator.id, z.boolean().parse(blocked), "ui")
  })
}
