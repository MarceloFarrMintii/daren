import { claim, inFlight, takeInvitationTurn } from "./dispatch"
import { commissionReply, sampleReply } from "./replies"
import { DemoShop, seedState, trailingSellerMessages } from "../demo/demo-shop"
import { TikTokShopClient } from "../tiktok/client"
import { LiveShop } from "../tiktok/live-shop"
import { checkOutreach, hasPlaceholder, MESSAGE_MAX_CHARS, needsApproval, PLATFORM_MAX_MESSAGES } from "./guardrails"
import { DEFAULT_TEMPLATE, renderTemplate, scoreCreator } from "./outreach"
import { load, mutate, nextId, save } from "./store"
import type {
  Campaign,
  Category,
  Conversation,
  Creator,
  CreatorFilters,
  Guardrails,
  OutreachRecord,
  PlanItem,
  SampleApplication,
  SampleStatus,
  ShopProvider,
  Source,
} from "./types"

const DAY = 86_400_000

let demo: DemoShop | null = null
export function provider(): ShopProvider {
  const s = load()
  const env = process.env
  if (env.AFILIA_MODE === "live") {
    const c = s.connection
    if (!env.POSTSPRIG_ADMIN_PASSWORD || !env.AFILIA_API_KEY || env.POSTSPRIG_ADMIN_PASSWORD === env.AFILIA_API_KEY) {
      throw new Error("Stored shop requires separate dashboard and API credentials")
    }
    const appKey = c?.appKey ?? env.TIKTOK_APP_KEY
    const appSecret = c?.appSecret ?? env.TIKTOK_APP_SECRET
    const accessToken = c?.accessToken ?? env.TIKTOK_ACCESS_TOKEN
    const shopCipher = c?.shopCipher ?? env.TIKTOK_SHOP_CIPHER
    if (appKey && appSecret && accessToken && shopCipher) {
      return new LiveShop(new TikTokShopClient({ appKey, appSecret, accessToken, shopCipher }), c?.shopName ?? env.TIKTOK_SHOP_NAME ?? "TikTok Shop")
    }
    throw new Error("The experimental adapter has no authorized shop. Use demo mode for the preview.")
  }
  return (demo ??= new DemoShop())
}

export function log(source: Source, action: string, summary: string) {
  mutate((s) => {
    s.activity.unshift({ id: nextId(s, "ac"), at: Date.now(), source, action, summary })
    s.activity = s.activity.slice(0, 300)
  })
}

/* ---------------------------------------------------------------- overview */

export async function overview() {
  const shop = provider()
  const [name, quota, sales, conversations, samples, products] = await Promise.all([
    shop.shopName(),
    shop.getQuota(),
    shop.sales(60),
    shop.listConversations(),
    shop.listSamples(),
    shop.listProducts(),
  ])
  const s = load()
  const now = Date.now()
  const last30 = sales.slice(-30)
  const prev30 = sales.slice(-60, -30)
  const gmv30 = sum(last30.map((d) => d.gmv))
  const gmvPrev = sum(prev30.map((d) => d.gmv))
  const sentWeek = s.outreach.filter((o) => o.status === "sent" && now - o.at < 7 * DAY)
  const replied = conversations.filter((c) => c.messages.some((m) => m.from === "creator"))
  // The funnel follows the creators the shop contacted; organic marketplace sample requests are not part of it.
  const contacted = new Set(conversations.map((c) => c.creatorId))
  const outreachSamples = samples.filter((x) => contacted.has(x.creatorId))
  const posted = outreachSamples.filter((x) => x.status === "CONTENT_POSTED").length

  return {
    shopName: name,
    mode: shop.mode,
    quota,
    kpis: {
      gmv30,
      gmvChange: gmvPrev ? (gmv30 - gmvPrev) / gmvPrev : 0,
      orders30: sum(last30.map((d) => d.orders)),
      contactedWeek: sentWeek.length,
      replyRate: conversations.length ? replied.length / conversations.length : 0,
      pendingSamples: samples.filter((x) => x.status === "PENDING").length,
      pendingApprovals: s.outreach.filter((o) => o.status === "pending_approval").length,
      unread: sum(conversations.map((c) => c.unread)),
    },
    sales: last30,
    funnel: [
      { stage: "Contacted", value: conversations.length },
      { stage: "Replied", value: replied.length },
      { stage: "Samples shipped", value: outreachSamples.filter((x) => ["SHIPPED", "CONTENT_POSTED"].includes(x.status)).length },
      { stage: "Posted", value: posted },
    ],
    activity: s.activity.slice(0, 8),
    agentActions24h: s.activity.filter((a) => a.source !== "ui" && a.source !== "system" && now - a.at < DAY).length,
    campaigns: s.campaigns,
    products,
  }
}

/* ---------------------------------------------------------------- creators */

export type RankedCreator = Creator & { score: number; reasons: string[]; contacted: boolean }

export async function searchCreators(filters: CreatorFilters & { productId?: string }): Promise<RankedCreator[]> {
  const shop = provider()
  const [found, products, conversations] = await Promise.all([
    shop.searchCreators({ ...filters, limit: filters.limit ?? 60 }),
    shop.listProducts(),
    shop.listConversations(),
  ])
  const product = products.find((p) => p.id === filters.productId)
  const talked = new Set(conversations.map((c) => c.creatorId))
  return found
    .map((c) => ({ ...c, ...scoreCreator(c, { categories: filters.categories, product }, found), contacted: talked.has(c.id) }))
    .sort((a, b) => b.score - a.score)
}

export async function creatorDetail(id: string) {
  const shop = provider()
  const creator = await shop.getCreator(id)
  if (!creator) return null
  const conversations = await shop.listConversations()
  const conv = conversations.find((c) => c.creatorId === creator.id)
  const samples = (await shop.listSamples()).filter((x) => x.creatorId === creator.id)
  const s = load()
  return {
    creator,
    conversation: conv ? await shop.getConversation(conv.id) : null,
    samples,
    outreach: s.outreach.filter((o) => o.creatorId === creator.id),
    doNotContact: s.doNotContact.includes(creator.id),
  }
}

export function setDoNotContact(creatorId: string, on: boolean, source: Source) {
  mutate((s) => {
    s.doNotContact = s.doNotContact.filter((x) => x !== creatorId)
    if (on) s.doNotContact.push(creatorId)
  })
  log(source, "creator.dnc", `${on ? "Added" : "Removed"} ${creatorId} ${on ? "to" : "from"} do-not-contact`)
}

/* ---------------------------------------------------------------- campaigns */

export async function listCampaigns() {
  const s = load()
  const products = await provider().listProducts()
  const conversations = await provider().listConversations()
  return s.campaigns.map((c) => {
    const records = s.outreach.filter((o) => o.campaignId === c.id)
    const sentIds = new Set(records.filter((r) => r.status === "sent").map((r) => r.creatorId))
    const replied = conversations.filter((cv) => sentIds.has(cv.creatorId) && cv.messages.some((m) => m.from === "creator")).length
    return {
      ...c,
      product: products.find((p) => p.id === c.productId),
      stats: {
        sent: sentIds.size,
        pending: records.filter((r) => r.status === "pending_approval").length,
        replied,
      },
    }
  })
}

export async function createCampaign(
  input: { name: string; productId: string; commissionRate?: number; template?: string; filters?: CreatorFilters },
  source: Source
): Promise<Campaign> {
  const product = (await provider().listProducts()).find((p) => p.id === input.productId)
  if (!product) throw new Error(`Unknown product ${input.productId}`)
  const campaign = mutate((s) => {
    const c: Campaign = {
      id: nextId(s, "cmp"),
      name: input.name,
      productId: product.id,
      commissionRate: input.commissionRate ?? product.commissionRate,
      template: input.template ?? DEFAULT_TEMPLATE,
      filters: input.filters ?? { categories: [product.category] },
      status: "active",
      createdAt: Date.now(),
      createdBy: source,
    }
    s.campaigns.unshift(c)
    return c
  })
  log(source, "campaign.create", `Created campaign “${campaign.name}”`)
  return campaign
}

/* ---------------------------------------------------------------- outreach */

/** Historical campaigns stay visible, but cannot be used to start new outreach. */
function activeCampaign(campaigns: Campaign[], id: string, productId?: string): Campaign {
  const campaign = campaigns.find((c) => c.id === id)
  if (!campaign) throw new Error(`Unknown campaign ${id}`)
  if (campaign.status !== "active") throw new Error(`Campaign ${id} is not active`)
  if (productId !== undefined && productId !== campaign.productId) throw new Error("The product must match this campaign")
  return campaign
}

const pendingFor = (s: { outreach: OutreachRecord[] }, creatorId: string, exceptId?: string) =>
  s.outreach.some((o) => o.creatorId === creatorId && o.status === "pending_approval" && o.id !== exceptId)

/** Unanswered messages a reply may bring the thread to: one more than first outreach, never past the simulator's limit. */
const replyLimit = (g: Guardrails) => Math.min(g.maxMessagesBeforeReply + 1, PLATFORM_MAX_MESSAGES)

async function guardrailContext(creator: Creator, text: string, conversations: Conversation[], batchCount: number, exceptRecordId?: string) {
  const shop = provider()
  const summary = conversations.find((c) => c.creatorId === creator.id)
  const conv = summary ? ((await shop.getConversation(summary.id)) ?? summary) : null
  const quota = await shop.getQuota()
  const s = load()
  return {
    creator,
    text,
    now: Date.now(),
    settings: s.guardrails,
    quota,
    history: s.outreach,
    campaigns: s.campaigns,
    doNotContact: s.doNotContact,
    unansweredInThread: conv ? trailingSellerMessages(conv) : 0,
    existingRelationship: !!conv,
    batchCount,
    pendingApproval: pendingFor(s, creator.id, exceptRecordId),
  }
}

export async function planOutreach(
  input: { campaignId?: string; productId?: string; filters?: CreatorFilters; template?: string; commissionRate?: number; limit?: number },
  source: Source
) {
  const shop = provider()
  const s = load()
  const campaign = input.campaignId === undefined ? undefined : activeCampaign(s.campaigns, input.campaignId, input.productId)
  const productId = input.productId ?? campaign?.productId
  const products = await shop.listProducts()
  const product = products.find((p) => p.id === productId)
  if (productId && !product) throw new Error("Unknown product")
  const filters: CreatorFilters = { ...(campaign?.filters ?? {}), ...(input.filters ?? {}) }
  const template = input.template ?? campaign?.template ?? DEFAULT_TEMPLATE
  const commission = input.commissionRate ?? campaign?.commissionRate ?? product?.commissionRate
  const limit = input.limit ?? 20

  const ranked = await searchCreators({ ...filters, productId, limit: 120 })
  const conversations = await shop.listConversations()
  // Skip creators that can never pass (not eligible, too small, do-not-contact) so the batch is sendable.
  // Creators already waiting in the approval queue are skipped too, so re-planning never proposes them twice.
  const fresh = ranked.filter(
    (c) => !c.contacted && c.eligible && c.followers >= s.guardrails.minFollowers && !s.doNotContact.includes(c.id) && !pendingFor(s, c.id)
  )
  // Queued messages will use quota and the daily cap once approved, so the plan counts them up front.
  const queued = new Set(s.outreach.filter((o) => o.status === "pending_approval").map((o) => o.creatorId)).size
  const items: PlanItem[] = []
  for (const c of fresh.slice(0, limit)) {
    const message = renderTemplate(template, c, product, commission, filters.categories as Category[] | undefined)
    const blocked = checkOutreach(await guardrailContext(c, message, conversations, queued + items.filter((i) => !i.blocked.length).length))
    items.push({ creator: c, score: c.score, reasons: c.reasons, message, blocked })
  }
  log(source, "outreach.plan", `Planned outreach for ${items.length} creators${campaign ? ` in “${campaign.name}”` : ""}`)
  return { campaign, product, items, quota: await shop.getQuota(), guardrails: s.guardrails }
}

/** Drafts for creators the user picked by hand (Creators page). */
export async function draftFor(input: { campaignId: string; creatorIds: string[] }) {
  const shop = provider()
  const s = load()
  const campaign = activeCampaign(s.campaigns, input.campaignId)
  const product = (await shop.listProducts()).find((p) => p.id === campaign.productId)
  const conversations = await shop.listConversations()
  const pool = await shop.searchCreators({ limit: 200 })
  const items: PlanItem[] = []
  for (const id of input.creatorIds) {
    const c = await shop.getCreator(id)
    if (!c || items.some((i) => i.creator.id === c.id)) continue
    const message = renderTemplate(campaign.template, c, product, campaign.commissionRate, campaign.filters.categories)
    const { score, reasons } = scoreCreator(c, { categories: campaign.filters.categories, product }, pool)
    const blocked = checkOutreach(await guardrailContext(c, message, conversations, items.filter((i) => !i.blocked.length).length))
    items.push({ creator: c, score, reasons, message, blocked })
  }
  return { campaign, product, items }
}

export type SendResult = { creatorId: string; status: OutreachRecord["status"]; reasons?: string[]; conversationId?: string; recordId: string }

export async function sendOutreach(
  input: { campaignId?: string; productId?: string; items: { creatorId: string; message: string }[] },
  source: Source
): Promise<SendResult[]> {
  const shop = provider()
  const s = load()
  const campaign = input.campaignId === undefined ? undefined : activeCampaign(s.campaigns, input.campaignId, input.productId)
  const productId = input.productId ?? campaign?.productId
  if (productId && !(await shop.listProducts()).some(p => p.id === productId)) throw new Error("Unknown product")
  const initiallyQueued = needsApproval(s.guardrails, source)
  const conversations = [...(await shop.listConversations())]
  const results: SendResult[] = []
  const seen = new Set<string>()

  for (const item of input.items) {
    const creator = await shop.getCreator(item.creatorId)
    if (!creator) {
      results.push({ creatorId: item.creatorId, status: "blocked", reasons: ["Unknown creator"], recordId: "" })
      continue
    }
    if (seen.has(creator.id)) {
      results.push({ creatorId: creator.id, status: "blocked", reasons: ["Creator appears more than once in this batch"], recordId: "" })
      continue
    }
    seen.add(creator.id)
    const key = `creator:${creator.id}`
    if (!claim(key)) {
      results.push({ creatorId: creator.id, status: "blocked", reasons: ["Another message to this creator is being sent right now"], recordId: "" })
      continue
    }
    const release = await takeInvitationTurn()
    try {
      const context = await guardrailContext(creator, item.message, conversations, 0)
      const reasons = checkOutreach(context)
      // A long batch may have waited for another invitation to finish.
      if (campaign) {
        try {
          activeCampaign(context.campaigns, campaign.id, productId)
        } catch (e) {
          reasons.push((e as Error).message)
        }
      }
      // Enabling review while this request is preparing must catch the batch.
      // Disabling it must never auto-send a draft submitted for review.
      const queue = initiallyQueued || needsApproval(context.settings, source)
      const record: OutreachRecord = {
        id: "",
        campaignId: campaign?.id,
        productId,
        creatorId: creator.id,
        text: item.message,
        status: reasons.length ? "blocked" : queue ? "pending_approval" : "sent",
        reasons: reasons.length ? reasons : undefined,
        source,
        at: Date.now(),
      }
      if (record.status === "sent") {
        try {
          const sent = await shop.sendMessage(creator.id, { text: item.message, productId, commissionRate: campaign?.commissionRate })
          record.conversationId = sent.conversationId
          remember(conversations, creator.id, sent.conversationId)
        } catch (e) {
          record.status = "blocked"
          record.reasons = [(e as Error).message]
        }
      }
      mutate((st) => {
        record.id = nextId(st, "or")
        st.outreach.unshift(record)
      })
      results.push({ creatorId: creator.id, status: record.status, reasons: record.reasons, conversationId: record.conversationId, recordId: record.id })
    } finally {
      release()
      inFlight.delete(key)
    }
  }

  const n = (st: string) => results.filter((r) => r.status === st).length
  log(source, "outreach.send", `Outreach: ${n("sent")} sent, ${n("pending_approval")} awaiting approval, ${n("blocked")} blocked`)
  return results
}

export async function listApprovals() {
  const s = load()
  const shop = provider()
  const pending = s.outreach.filter((o) => o.status === "pending_approval")
  return Promise.all(
    pending.map(async (o) => ({ ...o, creator: await shop.getCreator(o.creatorId), campaign: s.campaigns.find((c) => c.id === o.campaignId) }))
  )
}

export async function decideApprovals(ids: string[], approve: boolean, source: Source) {
  const shop = provider()
  const conversations = [...(await shop.listConversations())]
  const out: SendResult[] = []
  for (const id of new Set(ids)) {
    // Load, check and claim with no await in between, so a repeated or concurrent decision finds the record taken.
    const s = load()
    const rec = s.outreach.find((o) => o.id === id && o.status === "pending_approval")
    if (!rec) continue
    const key = `creator:${rec.creatorId}`
    if (!claim(key)) continue
    const release = await takeInvitationTurn()
    try {
      let status: OutreachRecord["status"] = "rejected"
      let reasons: string[] | undefined
      let conversationId: string | undefined
      if (approve) {
        const creator = await shop.getCreator(rec.creatorId)
        const contactedSince = s.outreach.some((o) => o.creatorId === rec.creatorId && o.status === "sent" && o.at >= rec.at)
        reasons = !creator
          ? ["Unknown creator"]
          : contactedSince
            ? ["Creator was already contacted after this message was queued"]
            : checkOutreach(await guardrailContext(creator, rec.text, conversations, 0, rec.id))
        if (!reasons.length) {
          try {
            const campaign = rec.campaignId === undefined ? undefined : activeCampaign(load().campaigns, rec.campaignId, rec.productId)
            const productId = rec.productId ?? campaign?.productId
            conversationId = (await shop.sendMessage(rec.creatorId, { text: rec.text, productId, commissionRate: campaign?.commissionRate })).conversationId
            remember(conversations, rec.creatorId, conversationId)
            status = "sent"
            reasons = undefined
          } catch (e) {
            status = "blocked"
            reasons = [(e as Error).message]
          }
        } else status = "blocked"
      }
      mutate((st) => {
        const r = st.outreach.find((o) => o.id === id)!
        Object.assign(r, { status, reasons, conversationId, at: status === "sent" ? Date.now() : r.at })
      })
      out.push({ creatorId: rec.creatorId, status, reasons, conversationId, recordId: id })
    } finally {
      release()
      inFlight.delete(key)
    }
  }
  if (!out.length) throw new Error("Nothing to decide: these messages were already approved or rejected")
  const n = out.length
  const blocked = out.filter((r) => r.status === "blocked").length
  log(
    source,
    approve ? "approval.approve" : "approval.reject",
    `${approve ? "Approved" : "Rejected"} ${n} agent message${n === 1 ? "" : "s"}${blocked ? ` (${n - blocked} sent, ${blocked} blocked by guardrails)` : ""}`
  )
  return out
}

/** Keeps a batch's view of conversations current after it opens a new one. */
function remember(conversations: Conversation[], creatorId: string, conversationId: string) {
  if (!conversations.some((c) => c.creatorId === creatorId))
    conversations.push({ id: conversationId, creatorId, messages: [], unread: 0, updatedAt: Date.now() })
}

/* ---------------------------------------------------------------- inbox */

export async function inbox(opts: { unreadOnly?: boolean } = {}) {
  const shop = provider()
  const list = await shop.listConversations()
  const filtered = opts.unreadOnly ? list.filter((c) => c.unread > 0) : list
  return Promise.all(
    filtered.map(async (c) => ({
      id: c.id,
      creatorId: c.creatorId,
      unread: c.unread,
      updatedAt: c.updatedAt,
      lastMessage: c.messages.filter((m) => m.type === "TEXT").at(-1) ?? c.messages.at(-1),
      awaitingUs: c.messages.filter((m) => m.type === "TEXT").at(-1)?.from === "creator",
      creator: await shop.getCreator(c.creatorId),
    }))
  )
}

export async function conversation(id: string, opts: { markRead?: boolean } = {}) {
  const shop = provider()
  const conv = await shop.getConversation(id)
  if (!conv) return null
  if (opts.markRead && conv.unread) await shop.markRead(id)
  const remainingBeforeReply = Math.max(0, replyLimit(load().guardrails) - trailingSellerMessages(conv))
  return { ...conv, creator: await shop.getCreator(conv.creatorId), remainingBeforeReply }
}

export async function replyTo(conversationId: string, text: string, source: Source) {
  const shop = provider()
  const conv = await shop.getConversation(conversationId)
  if (!conv) throw new Error(`Unknown conversation ${conversationId}`)
  const s = load()
  if (!text.trim()) throw new Error("Reply is empty")
  if (text.length > MESSAGE_MAX_CHARS) throw new Error(`Reply is longer than ${MESSAGE_MAX_CHARS} characters`)
  if (hasPlaceholder(text)) throw new Error("Reply has an unfilled {{placeholder}}")
  const lower = text.toLowerCase()
  const hit = s.guardrails.blockedPhrases.find((p) => p && lower.includes(p.toLowerCase()))
  if (hit) throw new Error(`Reply contains blocked phrase "${hit}"`)
  if (s.doNotContact.includes(conv.creatorId)) throw new Error("Creator is on the do-not-contact list")
  const max = replyLimit(s.guardrails)
  if (trailingSellerMessages(conv) >= max) throw new Error(`Wait for the creator to reply (limit ${max} unanswered messages)`)
  const key = `creator:${conv.creatorId}`
  if (!claim(key)) throw new Error("Another reply to this conversation is being sent")
  try {
    const res = await shop.reply(conversationId, text)
    const creator = await shop.getCreator(conv.creatorId)
    log(source, "inbox.reply", `Replied to @${creator?.handle ?? conv.creatorId}`)
    return res
  } finally {
    inFlight.delete(key)
  }
}

/** Heuristic draft; an agent connected over MCP usually writes its own. */
export async function suggestReply(conversationId: string) {
  const c = await conversation(conversationId)
  if (!c) throw new Error(`Unknown conversation ${conversationId}`)
  const shop = provider()
  const s = load()
  const first = c.creator?.name.split(" ")[0] ?? "there"
  // Quote the campaign this creator was actually invited to, not whichever campaign happens to be first.
  const invitedTo = s.outreach.find((o) => o.creatorId === c.creatorId && o.status === "sent" && o.campaignId)
  const campaign = s.campaigns.find((x) => x.id === invitedTo?.campaignId)
  const card = [...c.messages].reverse().find(m => m.productId)
  const cardProductId = card?.productId
  const product = (await shop.listProducts()).find((p) => p.id === (campaign?.productId ?? cardProductId))
  const rate = card?.commissionRate ?? campaign?.commissionRate ?? product?.commissionRate
  const item = product ? `the ${product.title}` : "our product"
  const texts = c.messages.filter((m) => m.type === "TEXT")
  if (texts.at(-1)?.from === "seller") return `Hi ${first}, just checking in on ${item}. Happy to answer any questions! 💛`
  const last = [...texts].reverse().find((m) => m.from === "creator")?.text?.toLowerCase() ?? ""
  if (/booked|next quarter|maybe|only work|not interested|no thanks|opt out/.test(last))
    return "Thanks for letting me know, "+first+". I appreciate the honest reply."
  if (/commission|\brate\b|bonus/.test(last)) return commissionReply(first,rate)
  if (/sample|send|try|ship|deliver/.test(last)) {
    const sample = (await shop.listSamples()).find(x => x.creatorId === c.creatorId && (!product || x.productId === product.id))
    return sampleReply(first,item,sample)
  }
  return "Thanks, "+first+"! What else would you like to know about "+item+"?"
}

/* ---------------------------------------------------------------- samples */

export async function samples(status?: SampleStatus) {
  const shop = provider()
  const [list, products] = await Promise.all([shop.listSamples(status), shop.listProducts()])
  return Promise.all(list.map(async (x) => ({ ...x, creator: await shop.getCreator(x.creatorId), product: products.find((p) => p.id === x.productId) })))
}

/**
 * Decides each pending request once. Requests already decided are skipped; a batch where every request was
 * already decided (a repeated click or retried call) is refused. Validate all demo ids before changing any of them.
 */
export async function reviewSamples(ids: string[], decision: "APPROVE" | "REJECT", reason: string | undefined, source: Source) {
  const shop = provider()
  const unique = [...new Set(ids)]
  const known = new Map((await shop.listSamples()).map((x) => [x.id, x]))
  const missing = unique.find(id => !known.has(id))
  if (shop.mode === "demo" && missing !== undefined) throw new Error("Unknown sample application " + missing)
  const decided = unique.filter((id) => known.has(id) && known.get(id)!.status !== "PENDING")
  const todo = unique.filter((id) => !decided.includes(id))
  if (!todo.length) throw new Error(`Already decided: ${decided.map((id) => `${id} is ${known.get(id)!.status}`).join(", ")}`)
  const out: SampleApplication[] = []
  let failure: Error | undefined
  for (const id of todo) {
    const key = `sample:${id}`
    if (!claim(key)) continue
    try {
      out.push(await shop.reviewSample(id, decision, reason))
    } catch (e) {
      failure = e as Error
      break
    } finally {
      inFlight.delete(key)
    }
  }
  const n = out.length
  if (n) log(source, "sample.review", `${decision === "APPROVE" ? "Approved" : "Declined"} ${n} sample request${n === 1 ? "" : "s"}`)
  if (failure) throw n ? new Error(`Reviewed ${n} of ${todo.length}, then: ${failure.message}`) : failure
  if (!n) throw new Error("These sample requests are already being reviewed")
  return out
}

/* ---------------------------------------------------------------- settings & misc */

export function getGuardrails() {
  return load().guardrails
}

export function updateGuardrails(patch: Partial<Guardrails>, source: Source) {
  const g = mutate((s) => {
    s.guardrails = { ...s.guardrails, ...patch }
    s.guardrails.maxMessagesBeforeReply = Math.max(1, Math.min(PLATFORM_MAX_MESSAGES, s.guardrails.maxMessagesBeforeReply))
    return s.guardrails
  })
  log(source, "settings.guardrails", `Updated guardrails (${Object.keys(patch).join(", ")})`)
  return g
}

export function activity(limit = 50, source?: Source) {
  return load()
    .activity.filter((a) => !source || a.source === source)
    .slice(0, limit)
}

export async function report(days = 30) {
  const shop = provider()
  const sales = await shop.sales(days)
  const s = load()
  const since = sales[0] ? Date.parse(sales[0].date + "T00:00:00Z") : Date.now() - days * DAY
  // Everything in the report covers the same window as the sales.
  const conversations = (await shop.listConversations()).filter((c) => (c.messages[0]?.at ?? c.updatedAt) >= since)
  const sent = s.outreach.filter((o) => o.status === "sent" && o.at >= since)
  const bySource = (src: Source) => sent.filter((o) => o.source === src).length
  return {
    days,
    gmv: sum(sales.map((d) => d.gmv)),
    orders: sum(sales.map((d) => d.orders)),
    sales,
    outreach: { total: sent.length, byAgent: bySource("mcp") + bySource("api") + bySource("cli") + bySource("system"), byHuman: bySource("ui") },
    conversations: conversations.length,
    replied: conversations.filter((c) => c.messages.some((m) => m.from === "creator")).length,
  }
}

export function resetDemo() {
  if (provider().mode !== "demo" || load().connection) throw new Error("Cannot reset a connected shop")
  if (inFlight.size) throw new Error("A shop action is in progress. Wait for it to finish before resetting.")
  save(seedState())
  log("ui", "demo.reset", "Reset the demo shop")
}

export function connectionInfo() {
  const s = load()
  const env = process.env
  return {
    mode: provider().mode,
    shopName: s.connection?.shopName,
    region: s.connection?.region,
    envConfigured: !!(env.TIKTOK_APP_KEY && env.TIKTOK_APP_SECRET),
    serviceId: env.TIKTOK_SERVICE_ID,
  }
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
