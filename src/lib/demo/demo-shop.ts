import { commissionReply } from "../core/replies"
import { matchesFilters } from "../core/filters"
import { DEFAULT_GUARDRAILS } from "../core/guardrails"
import { renderTemplate } from "../core/outreach"
import { load, mutate, nextId, setSeeder, type State } from "../core/store"
import type {
  Conversation,
  Creator,
  CreatorFilters,
  OutgoingMessage,
  Quota,
  SalesDay,
  SampleApplication,
  SampleStatus,
  ShopProvider,
} from "../core/types"
import { CREATOR_REPLIES, DEMO_SHOP_NAME, PRODUCTS, demoCreators, rng } from "./seed"

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const WEEKLY_LIMIT = 300

function nextMonday(now: number) {
  const d = new Date(now)
  d.setUTCHours(0, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7 || 7))
  return d.getTime()
}

/**
 * Builds the initial demo state: a shop that has been running for a few weeks. Everything cross-checks: each
 * activity entry matches the records it describes, and the funnel's shipped and posted samples come from
 * creators the shop actually invited (last month's SPF push and this week's Vitamin C launch).
 */
export function seedState(now = Date.now()): State {
  const r = rng(7)
  const creators = demoCreators()
  const beauty = creators
    .filter((c) => c.categories.includes("Beauty & Personal Care") && c.followers > 20_000)
    .sort((a, b) => b.gmv30d - a.gmv30d)
  const vitc = beauty.slice(0, 12)
  const skincare = (c: Creator) => c.categories.includes("Beauty & Personal Care") || c.categories.includes("Health")
  const taken = new Set(vitc.map((c) => c.id))
  const spf = creators
    .filter((c) => skincare(c) && c.eligible && c.followers >= 10_000 && !taken.has(c.id))
    .sort((a, b) => b.gmv30d - a.gmv30d)
    .slice(0, 4)
  spf.forEach((c) => taken.add(c.id))
  const organic = creators.filter((c) => skincare(c) && !taken.has(c.id)).slice(0, 5)

  const s: State = {
    version: 1,
    seq: 100,
    demo: { conversations: [], samples: [], quotaUsed: 112, quotaResetsAt: nextMonday(now), pendingReplies: [] },
    campaigns: [
      {
        id: "cmp_vitc",
        name: "Vitamin C Serum launch",
        productId: "pr_vitc",
        commissionRate: 20,
        template:
          "Hi {{first_name}}! I'm with Lumen Skin. Your {{category}} videos are exactly the vibe we love. We'd like to send you our {{product}} for free and offer {{commission}}% commission on every sale. Want a sample?",
        filters: { categories: ["Beauty & Personal Care"], minFollowers: 20_000, minGmv: 1_000 },
        status: "active",
        createdAt: now - 3 * DAY,
        createdBy: "mcp",
      },
      {
        id: "cmp_spf",
        name: "SPF summer push",
        productId: "pr_spf",
        commissionRate: 22,
        template: "Hey {{first_name}}! Summer is SPF season ☀️ Would you try our {{product}}? {{commission}}% commission + free sample.",
        filters: { categories: ["Beauty & Personal Care", "Health"], minFollowers: 10_000 },
        status: "done",
        createdAt: now - 40 * DAY,
        createdBy: "ui",
      },
    ],
    outreach: [],
    doNotContact: [],
    activity: [],
    guardrails: { ...DEFAULT_GUARDRAILS },
  }
  const act = (at: number, source: State["activity"][number]["source"], action: string, summary: string) =>
    s.activity.push({ id: `ac_${s.activity.length}`, at, source, action, summary })
  const sample = (
    i: number,
    c: Creator,
    productId: string,
    status: SampleStatus,
    appliedAt: number,
    decidedAt?: number,
    note?: string,
    milestones: Pick<SampleApplication, "shippedAt" | "deliveredAt" | "postedAt"> = {}
  ) => (s.demo.samples[i] = { id: `sa_${i + 1}`, creatorId: c.id, productId, status, appliedAt, decidedAt, note, ...milestones })

  // This week: twelve Vitamin C conversations in different stages. The dashboard sent four in one batch;
  // the agent queued the other eight in two runs and a human approved each one.
  const sentAt: number[] = []
  const replyAt: (number | undefined)[] = []
  vitc.forEach((c, i) => {
    const at = i < 8 ? now - (i * 5 + 2) * HOUR - Math.floor(r() * HOUR) : now - 56 * HOUR - (11 - i) * 3 * MIN - Math.floor(r() * MIN)
    sentAt.push(at)
    const first = c.name.split(" ")[0]
    const conv: Conversation = {
      id: `cv_${i + 1}`,
      creatorId: c.id,
      messages: [
        {
          id: `m_${i}_1`,
          from: "seller",
          type: "TEXT",
          text: `Hi ${first}! I'm with Lumen Skin. Your skincare videos are exactly the vibe we love. We'd like to send you our Vitamin C Glow Serum for free and offer 20% commission on every sale. Want a sample?`,
          at,
        },
        { id: `m_${i}_2`, from: "seller", type: "TARGET_COLLABORATION_CARD", productId: "pr_vitc", at: at + 1000 },
      ],
      unread: 0,
      updatedAt: at,
    }
    if (i % 3 !== 2) {
      const question = i % 4 === 3
      const pool = question ? CREATOR_REPLIES.question : CREATOR_REPLIES.interested
      const text = pool[(question ? Math.floor(i / 4) : i) % pool.length].replace("{product}", "Vitamin C serum")
      const rAt = at + (40 + i * 13) * MIN
      replyAt[i] = rAt
      conv.messages.push({ id: `m_${i}_3`, from: "creator", type: "TEXT", text, at: rAt })
      conv.unread = i < 5 ? 1 : 0
      conv.updatedAt = rAt
    }
    s.demo.conversations.push(conv)
    s.outreach.push({ id: `or_${i}`, campaignId: "cmp_vitc", creatorId: c.id, conversationId: conv.id, text: conv.messages[0].text!, status: "sent", source: i < 8 ? "mcp" : "ui", at })
    if (i < 8) act(at, "ui", "approval.approve", "Approved 1 agent message")
  })

  // The agent answered @creator's commission question in the thread (the same answer suggestReply drafts).
  const asked = s.demo.conversations[3]
  const answeredAt = now - 50 * MIN
  asked.messages.push({
    id: "m_3_4",
    from: "seller",
    type: "TEXT",
    text: commissionReply(vitc[3].name.split(" ")[0], s.campaigns[0].commissionRate),
    at: answeredAt,
  })
  asked.unread = 0
  asked.updatedAt = answeredAt

  // Last month: the SPF push. Two creators posted videos, one declined for now, one never answered.
  const spfCampaign = s.campaigns[1]
  const spfProduct = PRODUCTS.find((p) => p.id === "pr_spf")!
  const spfSentAt = now - 39 * DAY
  const spfReplies = [
    CREATOR_REPLIES.interested[2].replace("{product}", "an SPF 50 fluid"),
    CREATOR_REPLIES.interested[0].replace("{product}", "an SPF 50 fluid"),
    CREATOR_REPLIES.decline[0],
  ]
  spf.forEach((c, k) => {
    const i = 12 + k
    const at = spfSentAt + k * 4 * MIN
    const first = c.name.split(" ")[0]
    const text = renderTemplate(spfCampaign.template, c, spfProduct, spfCampaign.commissionRate, spfCampaign.filters.categories)
    const conv: Conversation = {
      id: `cv_${i + 1}`,
      creatorId: c.id,
      messages: [
        { id: `m_${i}_1`, from: "seller", type: "TEXT", text, at },
        { id: `m_${i}_2`, from: "seller", type: "TARGET_COLLABORATION_CARD", productId: "pr_spf", at: at + 1000 },
      ],
      unread: 0,
      updatedAt: at,
    }
    const say = (from: "seller" | "creator", body: string, when: number) => {
      conv.messages.push({ id: `m_${i}_${conv.messages.length + 1}`, from, type: "TEXT", text: body, at: when })
      conv.updatedAt = when
      if (from === "seller") act(when, "ui", "inbox.reply", `Replied to @${c.handle}`)
    }
    if (k < 3) say("creator", spfReplies[k], at + (3 + k * 2) * HOUR)
    if (k < 2) {
      say("seller", `Amazing, ${first}! 🎉 Request the free sample of the SPF 50 Daily Fluid from the collaboration card above and I'll approve it right away. It ships in 2–3 days.`, at + (5 + k * 2) * HOUR)
      const postedAt = now - (31 - k * 2) * DAY
      const id = `sa_${10 + k}`
      act(now - 37 * DAY, "ui", "sample.ship", `Marked sample as shipped · ${id}`)
      act(now - 35 * DAY, "ui", "sample.deliver", `Recorded sample delivery · ${id}`)
      act(postedAt, "ui", "sample.post", `Recorded creator post · ${id}`)
      sample(9 + k, c, "pr_spf", "CONTENT_POSTED", at + (6 + k * 2) * HOUR, now - 38 * DAY, "I'll post within 7 days of delivery", {
        shippedAt: now - 37 * DAY,
        deliveredAt: now - 35 * DAY,
        postedAt,
      })
      say("creator", "Posted my video with the SPF fluid! 🎥 Thanks for the sample", postedAt + 20 * MIN)
    }
    if (k === 2) say("seller", `Totally understand, ${first} — thanks for the honest reply! I'll check back next quarter. 💛`, at + 9 * HOUR)
    s.demo.conversations.push(conv)
    s.outreach.push({ id: `or_${i}`, campaignId: "cmp_spf", creatorId: c.id, conversationId: conv.id, text, status: "sent", source: "ui", at })
  })

  // Sample requests: from invited creators who said yes, plus organic ones from the marketplace.
  const after = (i: number, min: number) => replyAt[i]! + min * MIN
  sample(0, vitc[0], "pr_vitc", "PENDING", after(0, 6), undefined, "Requested after your invitation")
  sample(1, vitc[4], "pr_vitc", "PENDING", after(4, 9), undefined, "Requested after your invitation")
  sample(2, vitc[6], "pr_vitc", "PENDING", after(6, 4), undefined, "Requested after your invitation")
  sample(3, organic[0], "pr_lip", "PENDING", now - 22 * HOUR, undefined, "I'll post within 7 days of delivery")
  sample(4, organic[1], "pr_barrier", "PENDING", now - 29 * HOUR)
  sample(5, organic[2], "pr_spf", "PENDING", now - 36 * HOUR, undefined, "I'll post within 7 days of delivery")
  sample(6, vitc[9], "pr_vitc", "APPROVED", after(9, 30), now - 20 * HOUR, "Requested after your invitation")
  sample(7, vitc[10], "pr_vitc", "SHIPPED", after(10, 10), now - 40 * HOUR, "Requested after your invitation", { shippedAt: now - 18 * HOUR })
  sample(8, organic[3], "pr_lip", "SHIPPED", now - 15 * DAY, now - 14 * DAY, undefined, { shippedAt: now - 13 * DAY, deliveredAt: now - 9 * DAY })
  sample(11, organic[4], "pr_barrier", "REJECTED", now - 45 * HOUR, now - 40 * HOUR + MIN)
  act(now - 18 * HOUR, "ui", "sample.ship", "Marked sample as shipped · sa_8")
  act(now - 13 * DAY, "ui", "sample.ship", "Marked sample as shipped · sa_9")
  act(now - 9 * DAY, "ui", "sample.deliver", "Recorded sample delivery · sa_9")

  act(now - 40 * DAY, "ui", "campaign.create", "Created campaign “SPF summer push”")
  act(spfSentAt + 12 * MIN, "ui", "outreach.send", "Outreach: 4 sent, 0 awaiting approval, 0 blocked")
  act(now - 38 * DAY, "ui", "sample.review", "Approved 2 sample requests")
  act(now - 3 * DAY, "mcp", "campaign.create", "Created campaign “Vitamin C Serum launch”")
  act(now - 3 * DAY + 2 * MIN, "mcp", "outreach.plan", "Planned outreach for 12 creators in “Vitamin C Serum launch”")
  act(now - 56 * HOUR, "ui", "outreach.send", "Outreach: 4 sent, 0 awaiting approval, 0 blocked")
  act(now - 14 * DAY, "ui", "sample.review", "Approved 1 sample request")
  act(now - 40 * HOUR, "ui", "sample.review", "Approved 1 sample request")
  act(now - 40 * HOUR + MIN, "ui", "sample.review", "Declined 1 sample request")
  act(Math.min(...sentAt.slice(4, 8)) - 30 * MIN, "mcp", "outreach.send", "Outreach: 0 sent, 4 awaiting approval, 0 blocked")
  act(now - 20 * HOUR, "mcp", "sample.review", "Approved 1 sample request")
  act(Math.min(...sentAt.slice(0, 4)) - 30 * MIN, "mcp", "outreach.send", "Outreach: 0 sent, 4 awaiting approval, 0 blocked")
  act(answeredAt, "mcp", "inbox.reply", `Replied to @${vitc[3].handle}`)
  s.activity.sort((a, b) => b.at - a.at)
  s.outreach.sort((a, b) => b.at - a.at)
  return s
}

setSeeder(() => seedState())

/** In-memory TikTok Shop that behaves like the real one: quota, eligibility, replies, samples. */
export class DemoShop implements ShopProvider {
  readonly mode = "demo" as const

  /** Delivers simulated creator replies whose time has come. */
  private advance() {
    const now = Date.now()
    const s = load()
    if (!s.demo.pendingReplies.some((p) => p.at <= now) && s.demo.quotaResetsAt > now) return
    mutate((st) => {
      if (st.demo.quotaResetsAt <= now) {
        st.demo.quotaUsed = 0
        st.demo.quotaResetsAt = nextMonday(now)
      }
      const due = st.demo.pendingReplies.filter((p) => p.at <= now)
      st.demo.pendingReplies = st.demo.pendingReplies.filter((p) => p.at > now)
      for (const p of due) {
        const conv = st.demo.conversations.find((c) => c.id === p.conversationId)
        if (!conv) continue
        // Keep the thread chronological even when it is read long after the reply was due.
        const pos = conv.messages.findIndex((m) => m.at > p.at)
        const msg = { id: nextId(st, "m"), from: "creator" as const, type: "TEXT" as const, text: p.text, at: p.at }
        conv.messages.splice(pos === -1 ? conv.messages.length : pos, 0, msg)
        conv.unread += 1
        conv.updatedAt = Math.max(conv.updatedAt, p.at)
        if (p.sample) {
          st.demo.samples.unshift({ id: nextId(st, "sa"), creatorId: conv.creatorId, productId: p.sample, status: "PENDING", appliedAt: p.at, note: "Requested after your invitation" })
        }
      }
    })
  }

  async shopName() {
    return DEMO_SHOP_NAME
  }

  async searchCreators(filters: CreatorFilters) {
    return demoCreators()
      .filter((c) => matchesFilters(c, filters))
      .sort((a, b) => b.gmv30d - a.gmv30d)
      .slice(0, filters.limit ?? 50)
  }

  async getCreator(id: string) {
    return demoCreators().find((c) => c.id === id || c.handle === id.replace(/^@/, "")) ?? null
  }

  async getQuota(): Promise<Quota> {
    this.advance()
    const s = load()
    return { weeklyLimit: WEEKLY_LIMIT, used: s.demo.quotaUsed, resetsAt: s.demo.quotaResetsAt }
  }

  async listProducts() {
    return PRODUCTS
  }

  async sendMessage(creatorId: string, msg: OutgoingMessage) {
    const creator = await this.getCreator(creatorId)
    if (!creator) throw new Error(`Unknown creator ${creatorId}`)
    return mutate((s) => {
      const now = Date.now()
      let conv = s.demo.conversations.find((c) => c.creatorId === creator.id)
      const isNew = !conv
      if (!conv) {
        if (s.demo.quotaUsed >= WEEKLY_LIMIT) throw new Error("Weekly creator outreach quota exhausted")
        conv = { id: nextId(s, "cv"), creatorId: creator.id, messages: [], unread: 0, updatedAt: now }
        s.demo.conversations.unshift(conv)
        s.demo.quotaUsed += 1
      }
      const unanswered = trailingSellerMessages(conv)
      if (unanswered >= 5) throw new Error("The simulator allows at most 5 messages before the creator replies")
      const messageId = nextId(s, "m")
      conv.messages.push({ id: messageId, from: "seller", type: "TEXT", text: msg.text, at: now })
      if (msg.productId) conv.messages.push({ id: nextId(s, "m"), from: "seller", type: "TARGET_COLLABORATION_CARD", productId: msg.productId, commissionRate: msg.commissionRate, at: now + 1 })
      conv.updatedAt = now

      if (isNew) {
        const r = rng(hash(creator.id + now))
        const p = Math.min(0.8, 0.3 + creator.engagementRate * 4)
        if (r() < p) {
          const product = PRODUCTS.find((x) => x.id === msg.productId)?.title ?? "your product"
          const roll = r()
          const pool = roll < 0.7 ? CREATOR_REPLIES.interested : roll < 0.88 ? CREATOR_REPLIES.question : CREATOR_REPLIES.decline
          const text = pool[Math.floor(r() * pool.length)].replace("{product}", product)
          s.demo.pendingReplies.push({
            conversationId: conv.id,
            at: now + (12 + Math.floor(r() * 70)) * 1000,
            text,
            sample: pool === CREATOR_REPLIES.interested && r() < 0.6 ? msg.productId : undefined,
          })
        }
      }
      return { conversationId: conv.id, messageId }
    })
  }

  async reply(conversationId: string, text: string) {
    return mutate((s) => {
      const conv = s.demo.conversations.find((c) => c.id === conversationId)
      if (!conv) throw new Error(`Unknown conversation ${conversationId}`)
      if (trailingSellerMessages(conv) >= 5) throw new Error("The simulator allows at most 5 messages before the creator replies")
      const messageId = nextId(s, "m")
      conv.messages.push({ id: messageId, from: "seller", type: "TEXT", text, at: Date.now() })
      conv.updatedAt = Date.now()
      conv.unread = 0
      return { messageId }
    })
  }

  async listConversations() {
    this.advance()
    return [...load().demo.conversations].sort((a, b) => b.updatedAt - a.updatedAt)
  }

  async getConversation(id: string) {
    this.advance()
    return load().demo.conversations.find((c) => c.id === id) ?? null
  }

  async markRead(id: string) {
    mutate((s) => {
      const c = s.demo.conversations.find((x) => x.id === id)
      if (c) c.unread = 0
    })
  }

  async listSamples(status?: SampleStatus) {
    this.advance()
    const all = load().demo.samples
    return status ? all.filter((x) => x.status === status) : all
  }

  async reviewSample(id: string, decision: "APPROVE" | "REJECT", reason?: string) {
    return mutate((s) => {
      const sample = s.demo.samples.find((x) => x.id === id)
      if (!sample) throw new Error(`Unknown sample application ${id}`)
      if (sample.status !== "PENDING") throw new Error(`Sample ${id} is already ${sample.status}`)
      sample.status = decision === "APPROVE" ? "APPROVED" : "REJECTED"
      sample.decidedAt = Date.now()
      if (reason) sample.note = reason
      return { ...sample } as SampleApplication
    })
  }

  async sales(days: number): Promise<SalesDay[]> {
    const out: SalesDay[] = []
    const today = new Date()
    today.setUTCHours(0, 0, 0, 0)
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today.getTime() - i * DAY)
      const r = rng(hash(d.toISOString().slice(0, 10)))
      const trend = 2 - i / 90 // a given date has the same value in every report window
      const weekly = [0.82, 0.9, 0.95, 1, 1.08, 1.25, 1.18][d.getUTCDay()]
      const gmv = Math.round(1800 * trend * weekly * (0.8 + r() * 0.4))
      out.push({ date: d.toISOString().slice(0, 10), gmv, orders: Math.round(gmv / 27) })
    }
    return out
  }
}

export function trailingSellerMessages(conv: Conversation) {
  let n = 0
  for (let i = conv.messages.length - 1; i >= 0; i--) {
    const m = conv.messages[i]
    if (m.from === "creator") break
    if (m.type === "TEXT") n++
  }
  return n
}

function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
