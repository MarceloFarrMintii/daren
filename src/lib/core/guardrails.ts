import type { Creator, Guardrails, OutreachRecord, Quota, Source } from "./types"

export const DEFAULT_GUARDRAILS: Guardrails = {
  maxMessagesBeforeReply: 2,
  cooldownDays: 30,
  dailyCap: 60,
  minFollowers: 1000,
  quotaReservePct: 10,
  requireApproval: true,
  blockedPhrases: ["whatsapp", "telegram", "guaranteed sales", "pay you outside", "venmo"],
}

/** Upper bound in the demo. Operators can set a stricter limit. */
export const PLATFORM_MAX_MESSAGES = 5
export const MESSAGE_MAX_CHARS = 2000

const DAY = 86_400_000

export type GuardrailContext = {
  creator: Creator
  text: string
  now: number
  settings: Guardrails
  quota: Quota
  history: OutreachRecord[]
  doNotContact: string[]
  /** Messages the shop sent in this creator's conversation since their last reply. */
  unansweredInThread: number
  /** True when the shop already has a conversation with this creator (does not use quota). */
  existingRelationship: boolean
  /** Outreach already approved in this batch, counted against caps. */
  batchCount?: number
  /** Another message to this creator is already waiting for a human decision. */
  pendingApproval?: boolean
}

/** Refuse missing values, including non-English field names and malformed tags. */
export function hasPlaceholder(text: string) {
  return text.includes("{{") || text.includes("}}")
}

/** Returns the reasons a message must not be sent. Empty means it can go. */
export function checkOutreach(ctx: GuardrailContext): string[] {
  const { creator, text, now, settings, quota, history } = ctx
  const reasons: string[] = []

  if (ctx.doNotContact.includes(creator.id)) reasons.push("Creator is on the do-not-contact list")
  if (ctx.pendingApproval) reasons.push("A message to this creator is already awaiting approval")
  if (!creator.eligible && !ctx.existingRelationship) reasons.push("TikTok marks this creator as not eligible for outreach this week")
  if (creator.followers < settings.minFollowers) reasons.push(`Below the ${settings.minFollowers.toLocaleString("en-US")} follower minimum`)

  const maxMsgs = Math.min(settings.maxMessagesBeforeReply, PLATFORM_MAX_MESSAGES)
  if (ctx.unansweredInThread >= maxMsgs) reasons.push(`Already ${ctx.unansweredInThread} unanswered messages (limit ${maxMsgs})`)

  // New outreach respects the cooldown; follow-ups in an open thread are bounded by the unanswered limit above.
  if (!ctx.existingRelationship) {
    const contactedBefore = history.find(
      (h) => h.creatorId === creator.id && h.status === "sent" && now - h.at < settings.cooldownDays * DAY
    )
    if (contactedBefore) reasons.push(`Contacted ${Math.round((now - contactedBefore.at) / DAY)}d ago (cooldown ${settings.cooldownDays}d)`)
  }

  const sentToday = history.filter((h) => h.status === "sent" && now - h.at < DAY).length + (ctx.batchCount ?? 0)
  if (sentToday >= settings.dailyCap) reasons.push(`Daily cap of ${settings.dailyCap} reached`)

  if (!ctx.existingRelationship) {
    const usable = Math.floor(quota.weeklyLimit * (1 - settings.quotaReservePct / 100))
    if (quota.used + (ctx.batchCount ?? 0) >= usable)
      reasons.push(`Weekly outreach quota used (${quota.used}/${quota.weeklyLimit}, ${settings.quotaReservePct}% reserved)`)
  }

  if (!text.trim()) reasons.push("Message is empty")
  if (text.length > MESSAGE_MAX_CHARS) reasons.push(`Message is longer than ${MESSAGE_MAX_CHARS} characters`)
  const lower = text.toLowerCase()
  for (const p of settings.blockedPhrases) if (p && lower.includes(p.toLowerCase())) reasons.push(`Contains blocked phrase "${p}"`)
  if (hasPlaceholder(text)) reasons.push("Message has an unfilled {{placeholder}}")

  return reasons
}

export function needsApproval(settings: Guardrails, source: Source) {
  return settings.requireApproval && source !== "ui"
}
