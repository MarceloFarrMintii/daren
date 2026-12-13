export type Source = "ui" | "api" | "mcp" | "cli" | "system"

export const CATEGORIES = [
  "Beauty & Personal Care",
  "Fashion",
  "Home & Kitchen",
  "Health",
  "Sports & Outdoors",
  "Food & Beverage",
  "Pet Supplies",
  "Electronics",
  "Baby & Maternity",
] as const
export type Category = (typeof CATEGORIES)[number]

export type Creator = {
  id: string
  handle: string
  name: string
  hue: number
  followers: number
  gmv30d: number
  unitsSold30d: number
  avgViews: number
  engagementRate: number
  categories: Category[]
  region: string
  contentMix: { video: number; live: number }
  bio: string
  /** Eligible for outreach this week (TikTok's Creator Outreach Eligibility). */
  eligible: boolean
}

export type CreatorFilters = {
  query?: string
  categories?: Category[]
  minFollowers?: number
  maxFollowers?: number
  minGmv?: number
  minEngagement?: number
  limit?: number
}

export type Product = {
  id: string
  title: string
  price: number
  commissionRate: number
  category: Category
  hue: number
  stock: number
}

export type MessageType = "TEXT" | "PRODUCT_CARD" | "TARGET_COLLABORATION_CARD" | "FREE_SAMPLE_CARD"

export type Message = {
  id: string
  from: "seller" | "creator"
  type: MessageType
  text?: string
  productId?: string
  commissionRate?: number
  at: number
}

export type Conversation = {
  id: string
  creatorId: string
  messages: Message[]
  unread: number
  updatedAt: number
}

export type ConversationSummary = Omit<Conversation, "messages"> & {
  lastMessage?: Message
  creator?: Creator
}

export type SampleStatus = "PENDING" | "APPROVED" | "REJECTED" | "SHIPPED" | "CONTENT_POSTED"

export type SampleApplication = {
  id: string
  creatorId: string
  productId: string
  status: SampleStatus
  appliedAt: number
  note?: string
  decidedAt?: number
  shippedAt?: number
  deliveredAt?: number
  followedUpAt?: number
  postedAt?: number
}

export type Quota = { weeklyLimit: number; used: number; resetsAt: number }

export type SalesDay = { date: string; gmv: number; orders: number }

export type OutgoingMessage = { text: string; productId?: string; commissionRate?: number }

/** Everything the app needs from a TikTok Shop. Implemented by the demo shop and the live API. */
export interface ShopProvider {
  readonly mode: "demo" | "live"
  shopName(): Promise<string>
  searchCreators(filters: CreatorFilters): Promise<Creator[]>
  getCreator(id: string): Promise<Creator | null>
  getQuota(): Promise<Quota>
  listProducts(): Promise<Product[]>
  sendMessage(creatorId: string, msg: OutgoingMessage): Promise<{ conversationId: string; messageId: string }>
  reply(conversationId: string, text: string): Promise<{ messageId: string }>
  listConversations(): Promise<Conversation[]>
  getConversation(id: string): Promise<Conversation | null>
  markRead(id: string): Promise<void>
  listSamples(status?: SampleStatus): Promise<SampleApplication[]>
  reviewSample(id: string, decision: "APPROVE" | "REJECT", reason?: string): Promise<SampleApplication>
  sales(days: number): Promise<SalesDay[]>
}

export type Guardrails = {
  /** The demo allows at most five messages before the creator replies. */
  maxMessagesBeforeReply: number
  cooldownDays: number
  dailyCap: number
  minFollowers: number
  /** Share of the weekly quota held back for all invitation sources. */
  quotaReservePct: number
  /** Agent sends (API, MCP, CLI) wait for a human approval. */
  requireApproval: boolean
  blockedPhrases: string[]
}

export type Campaign = {
  id: string
  name: string
  productId: string
  commissionRate: number
  template: string
  filters: CreatorFilters
  status: "draft" | "active" | "done"
  createdAt: number
  createdBy: Source
}

export type OutreachStatus = "sent" | "pending_approval" | "rejected" | "blocked"

export type OutreachRecord = {
  id: string
  campaignId?: string
  productId?: string
  creatorId: string
  conversationId?: string
  text: string
  status: OutreachStatus
  reasons?: string[]
  source: Source
  at: number
}

export type PlanItem = {
  creator: Creator
  score: number
  reasons: string[]
  message: string
  blocked: string[]
}

export type Activity = {
  id: string
  at: number
  source: Source
  action: string
  summary: string
}
