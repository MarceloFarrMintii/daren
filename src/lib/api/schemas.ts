import { z } from "zod"
import { CATEGORIES } from "../core/types"

export const category = z.enum(CATEGORIES)

export const creatorFilters = z.object({
  query: z.string().optional().describe("Free text: handle, name, bio or category"),
  categories: z.array(category).optional(),
  minFollowers: z.number().int().nonnegative().optional(),
  maxFollowers: z.number().int().positive().optional(),
  minGmv: z.number().nonnegative().optional().describe("Minimum affiliate GMV in the last 30 days, USD"),
  minEngagement: z.number().min(0).max(1).optional().describe("Minimum engagement rate, 0–1"),
  limit: z.number().int().min(1).max(100).optional(),
})

export const createCampaign = z.object({
  name: z.string().trim().min(2).max(80),
  productId: z.string().trim().min(1).max(150),
  commissionRate: z.number().min(1).max(80).optional(),
  template: z
    .string()
    .max(2000)
    .optional()
    .describe("Message template. Placeholders: {{first_name}} {{name}} {{handle}} {{category}} {{product}} {{commission}} {{gmv}} {{followers}}"),
  filters: creatorFilters.optional(),
})

export const planOutreach = z.object({
  campaignId: z.string().optional(),
  productId: z.string().trim().min(1).max(150).optional(),
  filters: creatorFilters.optional(),
  template: z.string().max(2000).optional(),
  commissionRate: z.number().min(1).max(80).optional(),
  limit: z.number().int().min(1).max(100).optional(),
})

export const sendOutreach = z.object({
  campaignId: z.string().optional(),
  productId: z.string().trim().min(1).max(150).optional(),
  items: z
    .array(z.object({ creatorId: z.string(), message: z.string().min(1).max(2000) }))
    .min(1)
    .max(100)
    .describe("One personalized message per creator"),
})

export const decideApprovals = z.object({ ids: z.array(z.string().min(1)).min(1).max(100), approve: z.boolean() })

export const reply = z.object({ text: z.string().trim().min(1).max(2000) })

export const reviewSamples = z.object({
  ids: z.array(z.string().min(1)).min(1).max(100),
  decision: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().max(200).optional(),
})

export const sampleStatus = z.enum(["PENDING", "APPROVED", "REJECTED", "SHIPPED", "CONTENT_POSTED"])

export const guardrailsPatch = z
  .object({
    maxMessagesBeforeReply: z.number().int().min(1).max(5),
    cooldownDays: z.number().int().min(0).max(365),
    dailyCap: z.number().int().min(0).max(2000),
    minFollowers: z.number().int().min(0),
    quotaReservePct: z.number().min(0).max(100),
    requireApproval: z.boolean(),
    blockedPhrases: z.array(z.string().trim().min(1).max(128)).max(100),
  })
  .partial()
