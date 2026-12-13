/**
 * ShopProvider backed by the real TikTok Shop Affiliate Seller API.
 *
 * Experimental. Verify paths, versions, permissions, pagination and response mappings
 * with an authorized test shop before any production use.
 */
import type {
  Conversation,
  Creator,
  CreatorFilters,
  Message,
  OutgoingMessage,
  Product,
  Quota,
  SalesDay,
  SampleApplication,
  SampleStatus,
  ShopProvider,
} from "../core/types"
import { TikTokShopClient } from "./client"

/* eslint-disable @typescript-eslint/no-explicit-any */
const num = (...v: any[]) => {
  for (const x of v) {
    const n = typeof x === "object" && x !== null ? Number(x.amount ?? x.value) : Number(x)
    if (Number.isFinite(n)) return n
  }
  return 0
}

export const PATHS = {
  shops: "/authorization/202309/shops",
  searchCreators: "/affiliate_seller/202608/marketplace_creators/search",
  creator: (id: string) => `/affiliate_seller/202505/marketplace_creators/${id}`,
  quota: "/affiliate_seller/202607/creator_outreach/quota",
  createConversation: "/affiliate_seller/202508/conversations",
  sendMessage: (id: string) => `/affiliate_seller/202412/conversations/${id}/messages`,
  conversations: "/affiliate_seller/202412/conversations",
  messages: (id: string) => `/affiliate_seller/202412/conversation/${id}/messages`,
  markRead: "/affiliate_seller/202412/conversatons/read", // sic: the official path is misspelled
  targetCollaborations: "/affiliate_seller/202405/target_collaborations",
  sampleSearch: "/affiliate_seller/202409/sample_applications/search",
  sampleReview: (id: string) => `/affiliate_seller/202409/sample_applications/${id}/review`,
  orders: "/affiliate_seller/202410/orders/search",
  products: "/product/202309/products/search",
}

function toCreator(x: any): Creator {
  const followers = num(x.follower_count, x.followers_count, x.follower_num)
  const video = num(x.video_gmv_ratio, x.content_gmv_ratio?.video) || 0.7
  return {
    id: String(x.creator_user_id ?? x.creator_id ?? x.user_id ?? x.open_id),
    handle: String(x.username ?? x.handle ?? x.nickname ?? "creator"),
    name: String(x.nickname ?? x.display_name ?? x.username ?? "Creator"),
    hue: Math.abs(hashCode(String(x.creator_user_id ?? x.username))) % 360,
    followers,
    gmv30d: num(x.gmv, x.gmv_30d, x.ec_gmv),
    unitsSold30d: num(x.units_sold, x.sold_count),
    avgViews: num(x.avg_video_views, x.video_avg_view_count),
    engagementRate: num(x.engagement_rate, x.video_engagement_rate) / (num(x.engagement_rate) > 1 ? 100 : 1),
    categories: (x.category_names ?? x.top_categories ?? []).map((c: any) => (typeof c === "string" ? c : c.name)),
    region: String(x.region ?? x.country ?? ""),
    contentMix: { video, live: +(1 - video).toFixed(2) },
    bio: String(x.bio ?? x.selection_region ?? ""),
    eligible: x.outreach_eligible ?? x.is_eligible ?? true,
  }
}

function toMessage(x: any): Message {
  let text: string | undefined
  try {
    text = typeof x.content === "string" ? (JSON.parse(x.content).content ?? x.content) : x.content?.content
  } catch {
    text = x.content
  }
  return {
    id: String(x.message_id ?? x.id),
    from: x.sender?.role === "CREATOR" || x.sender_role === "CREATOR" ? "creator" : "seller",
    type: x.msg_type ?? x.type ?? "TEXT",
    text,
    at: num(x.create_time) * (num(x.create_time) < 1e12 ? 1000 : 1),
  }
}

const SAMPLE_STATUS: Record<string, SampleStatus> = {
  PENDING_REVIEW: "PENDING",
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  SHIPPED: "SHIPPED",
  IN_TRANSIT: "SHIPPED",
  CONTENT_POSTED: "CONTENT_POSTED",
  COMPLETED: "CONTENT_POSTED",
}

export class LiveShop implements ShopProvider {
  readonly mode = "live" as const
  constructor(private client: TikTokShopClient, private name: string) {}

  async shopName() {
    return this.name
  }

  async searchCreators(f: CreatorFilters) {
    const data = await this.client.request<any>({
      method: "POST",
      path: PATHS.searchCreators,
      query: { page_size: Math.min(f.limit ?? 20, 20) },
      body: {
        keyword: f.query,
        follower_count_range: f.minFollowers || f.maxFollowers ? { min: f.minFollowers, max: f.maxFollowers } : undefined,
        gmv_range: f.minGmv ? { min: String(f.minGmv) } : undefined,
        category_names: f.categories,
      },
    })
    return ((data?.creators ?? data?.marketplace_creators ?? []) as any[]).map(toCreator)
  }

  async getCreator(id: string) {
    const data = await this.client.request<any>({ method: "GET", path: PATHS.creator(id) })
    return data ? toCreator({ creator_user_id: id, ...(data.creator ?? data) }) : null
  }

  async getQuota(): Promise<Quota> {
    const d = await this.client.request<any>({ method: "GET", path: PATHS.quota })
    const limit = num(d?.weekly_quota, d?.total_quota, d?.quota)
    const remaining = num(d?.remaining_quota, d?.remaining)
    return { weeklyLimit: limit, used: Math.max(0, limit - remaining), resetsAt: num(d?.reset_time) * 1000 || Date.now() + 7 * 86_400_000 }
  }

  async listProducts(): Promise<Product[]> {
    const d = await this.client.request<any>({ method: "POST", path: PATHS.products, query: { page_size: 50 }, body: { status: "ACTIVATE" } })
    return ((d?.products ?? []) as any[]).map((p) => ({
      id: String(p.id),
      title: String(p.title),
      price: num(p.skus?.[0]?.price?.sale_price, p.skus?.[0]?.price?.tax_exclusive_price),
      commissionRate: 0,
      category: "Beauty & Personal Care",
      hue: Math.abs(hashCode(String(p.id))) % 360,
      stock: num(p.skus?.[0]?.inventory?.[0]?.quantity),
    }))
  }

  async sendMessage(creatorId: string, msg: OutgoingMessage) {
    const conv = await this.client.request<any>({ method: "POST", path: PATHS.createConversation, body: { creator_id: creatorId } })
    const conversationId = String(conv?.conversation_id ?? conv?.conversation?.id)
    const sent = await this.client.request<any>({
      method: "POST",
      path: PATHS.sendMessage(conversationId),
      body: { msg_type: "TEXT", content: JSON.stringify({ content: msg.text }) },
    })
    if (msg.productId) {
      await this.client.request<any>({
        method: "POST",
        path: PATHS.sendMessage(conversationId),
        body: { msg_type: "PRODUCT_CARD", content: JSON.stringify({ product_id: msg.productId }) },
      })
    }
    return { conversationId, messageId: String(sent?.message_id ?? "") }
  }

  async reply(conversationId: string, text: string) {
    const sent = await this.client.request<any>({
      method: "POST",
      path: PATHS.sendMessage(conversationId),
      body: { msg_type: "TEXT", content: JSON.stringify({ content: text }) },
    })
    return { messageId: String(sent?.message_id ?? "") }
  }

  async listConversations(): Promise<Conversation[]> {
    const d = await this.client.request<any>({ method: "GET", path: PATHS.conversations, query: { page_size: 20 } })
    return ((d?.conversations ?? []) as any[]).map((c) => ({
      id: String(c.conversation_id ?? c.id),
      creatorId: String(c.creator_id ?? c.participants?.find((p: any) => p.role === "CREATOR")?.user_id ?? ""),
      messages: c.latest_message ? [toMessage(c.latest_message)] : [],
      unread: num(c.unread_count),
      updatedAt: num(c.latest_message?.create_time, c.update_time) * 1000,
    }))
  }

  async getConversation(id: string) {
    const d = await this.client.request<any>({ method: "GET", path: PATHS.messages(id), query: { page_size: 50 } })
    const messages = ((d?.messages ?? []) as any[]).map(toMessage).sort((a, b) => a.at - b.at)
    return { id, creatorId: String(d?.creator_id ?? ""), messages, unread: 0, updatedAt: messages.at(-1)?.at ?? 0 }
  }

  async markRead(id: string) {
    await this.client.request({ method: "POST", path: PATHS.markRead, body: { conversation_ids: [id] } })
  }

  async listSamples(status?: SampleStatus): Promise<SampleApplication[]> {
    const d = await this.client.request<any>({
      method: "POST",
      path: PATHS.sampleSearch,
      query: { page_size: 50 },
      body: status === "PENDING" ? { status: "PENDING_REVIEW" } : {},
    })
    return ((d?.sample_applications ?? d?.applications ?? []) as any[]).map((a) => ({
      id: String(a.application_id ?? a.id),
      creatorId: String(a.creator_id ?? a.creator?.creator_user_id ?? ""),
      productId: String(a.product_id ?? a.product?.id ?? ""),
      status: SAMPLE_STATUS[a.status] ?? "PENDING",
      appliedAt: num(a.create_time) * 1000,
    }))
  }

  async reviewSample(id: string, decision: "APPROVE" | "REJECT", reason?: string) {
    await this.client.request({
      method: "POST",
      path: PATHS.sampleReview(id),
      body: { review_result: decision, reject_reason: decision === "REJECT" ? (reason ?? "OTHER") : undefined },
    })
    return { id, creatorId: "", productId: "", status: decision === "APPROVE" ? "APPROVED" : "REJECTED", appliedAt: 0 } as SampleApplication
  }

  async sales(days: number): Promise<SalesDay[]> {
    const today = new Date()
    today.setUTCHours(0, 0, 0, 0)
    const since = (today.getTime() - (days - 1) * 86_400_000) / 1000
    const d = await this.client.request<any>({ method: "POST", path: PATHS.orders, query: { page_size: 100 }, body: { create_time_ge: since } })
    const byDay = new Map<string, SalesDay>()
    for (const o of (d?.orders ?? []) as any[]) {
      const date = new Date(num(o.create_time) * 1000).toISOString().slice(0, 10)
      const day = byDay.get(date) ?? { date, gmv: 0, orders: 0 }
      day.gmv += num(o.payment?.total_amount, o.gmv, o.order_amount)
      day.orders += 1
      byDay.set(date, day)
    }
    return Array.from({ length: days }, (_, i) => {
      const date = new Date((since + i * 86400) * 1000).toISOString().slice(0, 10)
      return byDay.get(date) ?? { date, gmv: 0, orders: 0 }
    })
  }
}

function hashCode(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return h
}
