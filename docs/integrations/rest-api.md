# REST API v1

Source: `src/lib/api/router.ts` (routes), `src/lib/api/schemas.ts` (validation), `src/app/api/v1/[[...path]]/route.ts` (Next.js handler). Machine-readable description: [openapi.json](openapi.json). Shared concepts (access, roles, approval boundary, limits, troubleshooting): [README.md](README.md).

## Conventions

- **Base URL:** `http://127.0.0.1:3000/api/v1`. Request the index as `/api/v1` without a trailing slash.
- **Auth:** none on the open local demo; `Authorization: Bearer <AFILIA_API_KEY>` when the key is set. See [Access](README.md#access-and-local-operator-roles).
- **Bodies:** JSON. Unknown body fields are ignored. String fields marked *trimmed* lose surrounding whitespace before length checks.
- **Success:** status `200` with `{"data": …}`. The only exception is `GET /api/v1`, which returns the index object unwrapped.
- **Timestamps:** Unix epoch milliseconds (integers).
- **Money:** USD numbers. `engagementRate` is a fraction (0–1). `commissionRate` is a percent.
- **Audit source:** optional header `X-Afilia-Source: cli | mcp`. Anything else is recorded as `api`.

### Errors

| Status | Body | When |
| --- | --- | --- |
| `400` | `{"error":"Invalid request","issues":[…]}` | Query or body fails validation. `issues` are Zod issues (`path`, `message`, `code`, …) |
| `400` | `{"error":"Expected a JSON request body"}` | POST without a parseable JSON body |
| `401` | `{"error":"Missing or invalid API key"}` + `WWW-Authenticate: Bearer` | Key set, header missing or wrong |
| `403` | plain text | Open demo reached through a non-localhost `Host` |
| `404` | `{"error":"Not found"}` | Unknown path, unknown creator in `GET /creators/{id}`, unknown conversation in `GET /inbox/{id}` |
| `405` | `{"error":"Method not allowed"}` | Path exists with another method (for example `POST /approvals`, `PATCH /guardrails`) |
| `422` | `{"error":"<message>"}` | The service refused: unknown campaign, product, conversation or sample; reply guardrail; storage error |
| `503` | JSON or plain text | Credentials misconfigured. See [Troubleshooting](README.md#troubleshooting) |

## Endpoints

| Method | Path | Effect | Summary |
| --- | --- | --- | --- |
| GET | `/api/v1` | read | Route table and mode |
| GET | `/api/v1/overview` | read | KPIs, quota, sales, funnel, recent activity |
| GET | `/api/v1/creators` | read | Search and rank creators |
| GET | `/api/v1/creators/{id}` | read | Creator detail |
| GET | `/api/v1/products` | read | Products |
| GET | `/api/v1/campaigns` | read | Campaigns with stats |
| POST | `/api/v1/campaigns` | write-local | Create a campaign |
| POST | `/api/v1/outreach/plan` | audit-only | Rank creators and draft messages. Sends nothing |
| POST | `/api/v1/outreach/send` | write-external, queued by default | Send or queue invitations |
| GET | `/api/v1/approvals` | read | Messages waiting for an operator |
| GET | `/api/v1/inbox` | read | Conversations |
| GET | `/api/v1/inbox/{id}` | write-local (marks read) | Full conversation |
| POST | `/api/v1/inbox/{id}` | write-external, immediate | Reply |
| GET | `/api/v1/inbox/{id}/suggest` | read | Draft a reply |
| GET | `/api/v1/samples` | read | Sample requests |
| POST | `/api/v1/samples/review` | write-external, immediate | Approve or decline sample requests |
| GET | `/api/v1/quota` | read | Weekly outreach quota |
| GET | `/api/v1/report` | read | Sales and outreach report |
| GET | `/api/v1/guardrails` | read | Current guardrails |
| GET | `/api/v1/activity` | read | Audit log |

Not available over REST: approving or rejecting queued outreach, changing guardrails, do-not-contact, sample milestones, demo reset. Those are dashboard-only ([Approval boundary](README.md#approval-boundary)).

---

### GET /api/v1

Returns `{ name: "PostSprig API", version: "v1", mode: "demo" | "live", endpoints: [{ method, path, summary }] }`.

### GET /api/v1/overview

`data`: `shopName`, `mode`, `quota` ([Quota](#quota)), `kpis` (`gmv30`, `gmvChange` as a fraction of the previous 30 days, `orders30`, `contactedWeek`, `replyRate`, `pendingSamples`, `pendingApprovals`, `unread`), `sales` (30 × `{date, gmv, orders}`), `funnel` (`[{stage, value}]` for Contacted, Replied, Samples shipped, Posted), `activity` (latest 8 [Activity](#activity) entries), `agentActions24h`, `campaigns` ([Campaign](#campaign)[]), `products` ([Product](#product)[]).

### GET /api/v1/creators

| Query | Type | Notes |
| --- | --- | --- |
| `query` | string | Matches handle, name, bio or category |
| `category` | enum, repeatable | One of the [categories](#categories). URL-encode `&` as `%26` |
| `minFollowers` | integer ≥ 0 | |
| `maxFollowers` | integer > 0 | |
| `minGmv` | number ≥ 0 | 30-day GMV, USD |
| `minEngagement` | number 0–1 | |
| `productId` | string | Ranks for this product's category |
| `limit` | integer 1–100 | Default 60 |

`data`: array of [RankedCreator](#creator), highest `score` first.

```bash
curl -s 'http://127.0.0.1:3000/api/v1/creators?category=Beauty%20%26%20Personal%20Care&minFollowers=50000&limit=5'
```

### GET /api/v1/creators/{id}

`id`: creator id or handle (`@` optional; encode it as `%40`). `data`: `{ creator, conversation | null, samples, outreach, doNotContact }`. Unknown → `404`.

### GET /api/v1/products

`data`: [Product](#product)[].

### GET /api/v1/campaigns

`data`: [Campaign](#campaign)[] with `product` (when it exists) and `stats: { sent, pending, replied }`. `sent` counts distinct creators; `pending` counts messages awaiting approval.

### POST /api/v1/campaigns

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | string 2–80, trimmed | yes | |
| `productId` | string 1–150, trimmed | yes | Must exist, else `422 Unknown product <id>` |
| `commissionRate` | number 1–80 | no | Defaults to the product's rate |
| `template` | string ≤ 2000 | no | Defaults to the built-in template. [Placeholders](#template-placeholders) |
| `filters` | [CreatorFilters](#creatorfilters) | no | Defaults to `{ categories: [<product category>] }` |

`data`: the new [Campaign](#campaign) with `status: "active"`. Logs `campaign.create`.

```bash
curl -s -X POST http://127.0.0.1:3000/api/v1/campaigns \
  -H 'content-type: application/json' \
  -d '{"name":"Lip mask spring","productId":"pr_lip","commissionRate":25,"filters":{"categories":["Beauty & Personal Care"],"minFollowers":10000}}'
```

### POST /api/v1/outreach/plan

Body (all optional):

| Field | Type | Notes |
| --- | --- | --- |
| `campaignId` | string | Unknown or inactive → `422`. Supplies product, filters, template, commission |
| `productId` | string 1–150, trimmed | Must exist and match the campaign if provided. A mismatch returns `422` |
| `filters` | [CreatorFilters](#creatorfilters) | Merged over the campaign's filters |
| `template` | string ≤ 2000 | Overrides the campaign's template |
| `commissionRate` | number 1–80 | Overrides campaign, then product rate |
| `limit` | integer 1–100 | Default 20 |

Candidates are skipped when already in a conversation, not eligible this week, under `minFollowers`, on do-not-contact, or already queued for approval. Queued messages count against the daily cap and quota in the plan.

`data`: `{ campaign?, product?, items: [{ creator: RankedCreator, score, reasons, message, blocked: string[] }], quota, guardrails }`. An empty `blocked` means the draft can be sent. Writes one `outreach.plan` audit entry; sends nothing.

### POST /api/v1/outreach/send

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `campaignId` | string | no | Unknown or inactive → `422`. Links records to the campaign and supplies the product |
| `productId` | string 1–150, trimmed | no | Product for the collaboration card. Must exist and match any specified campaign |
| `items` | array of `{ creatorId, message }`, 1–100 | yes | `creatorId`: id or handle. `message`: 1–2000 characters, sent as written |

Each item is checked against the guardrails, then:

- `requireApproval` on (default): stored as `pending_approval`. Nothing is sent, no quota is used.
- `requireApproval` off: sent. A new conversation uses one quota unit; a collaboration card follows the text when a product is known.

`data`: one result per item: `{ creatorId, status: "sent" | "pending_approval" | "blocked", reasons?, conversationId?, recordId }`. `recordId` is `""` when nothing was stored (unknown creator, duplicate creator in the batch, concurrent send). Per-item problems never fail the request. **Not idempotent**: retrying a queued item returns `blocked` ("A message to this creator is already awaiting approval").

```bash
curl -s -X POST http://127.0.0.1:3000/api/v1/outreach/send \
  -H 'content-type: application/json' \
  -d '{"campaignId":"cmp_vitc","items":[{"creatorId":"<creator id from plan>","message":"Hi Ana! Your GRWM videos fit our Vitamin C Glow Serum. Free sample + 20% commission?"}]}'
```

#### Blocked reasons

Strings returned in `reasons` / `blocked` (numbers vary):

| Reason | Meaning |
| --- | --- |
| `Unknown creator` | No creator with that id or handle |
| `Campaign <id> is not active`, `Unknown campaign <id>`, `The product must match this campaign` | A campaign changed while an invitation was waiting. The invitation is blocked before sending |
| `Creator appears more than once in this batch` | Duplicate in `items` |
| `Another message to this creator is being sent right now` | Concurrent request in the same server process |
| `Creator is on the do-not-contact list` | Operator blocked this creator |
| `A message to this creator is already awaiting approval` | Already queued |
| `TikTok marks this creator as not eligible for outreach this week` | Ineligible and no open conversation |
| `Below the 1,000 follower minimum` | `minFollowers` |
| `Already N unanswered messages (limit M)` | `maxMessagesBeforeReply` |
| `Contacted Nd ago (cooldown 30d)` | `cooldownDays` |
| `Daily cap of 60 reached` | `dailyCap` |
| `Weekly outreach quota used (U/300, 10% reserved)` | Quota minus reserve |
| `Message is empty` / `Message is longer than 2000 characters` | Length |
| `Contains blocked phrase "…"` | `blockedPhrases` |
| `Message has an unfilled {{placeholder}}` | Template variable left in the text |
| Any other text | The shop refused at send time (for example quota exhausted) |

### GET /api/v1/approvals

`data`: [OutreachRecord](#outreachrecord)[] with `status: "pending_approval"`, each with `creator` (or `null`) and `campaign` (when linked). Read-only; `POST` returns `405`.

### GET /api/v1/inbox

| Query | Notes |
| --- | --- |
| `unread` | `1` returns only conversations with unread messages. Other values are ignored |

`data`: `[{ id, creatorId, unread, updatedAt, lastMessage?, awaitingUs, creator | null }]`. `lastMessage` is the last text message (or the last message if there is no text). `awaitingUs` is `true` when the creator sent the last text message.

### GET /api/v1/inbox/{id}

`data`: [Conversation](#conversation) plus `creator` (or `null`) and `remainingBeforeReply` (seller messages still allowed before the creator must answer). **Marks the conversation read.** Unknown → `404`.

### POST /api/v1/inbox/{id}

Body: `{ "text": string 1–2000, trimmed }`. Sends immediately; **no approval queue**. `data`: `{ messageId }`. Logs `inbox.reply`.

Refused with `422` when: the conversation is unknown; the text has an unfilled `{{placeholder}}` or a blocked phrase; the creator is on do-not-contact; the thread already has `min(maxMessagesBeforeReply + 1, 5)` unanswered seller messages ("Wait for the creator to reply…"); another reply to the same conversation is in flight.

### GET /api/v1/inbox/{id}/suggest

`data`: `{ text }`, a rule-based draft. Sends nothing; does not mark read. Unknown conversation → `422`.

### GET /api/v1/samples

| Query | Notes |
| --- | --- |
| `status` | `PENDING`, `APPROVED`, `REJECTED`, `SHIPPED`, `CONTENT_POSTED`. Omit for all. Invalid → `400` |

`data`: [SampleApplication](#sampleapplication)[] each with `creator` (or `null`) and `product`.

### POST /api/v1/samples/review

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `ids` | string[] 1–100 | yes | Duplicates are ignored |
| `decision` | `APPROVE` \| `REJECT` | yes | |
| `reason` | string ≤ 200 | no | The demo stores it as the sample `note` |

Applies immediately; **no approval queue**. Records the decision only; shipping is a separate dashboard step. Already decided ids in a mixed batch are skipped. `data`: the updated [SampleApplication](#sampleapplication)[]. Logs `sample.review`.

`422` when every id is already decided (`Already decided: sa_1 is APPROVED`), or when the demo detects an unknown id (`Unknown sample application <id>`). The simulator checks all ids before applying any decision. An upstream failure during an experimental live batch can still leave partial changes.

### GET /api/v1/quota

`data`: `{ weeklyLimit, used, resetsAt }`. Only new conversations use quota.

### GET /api/v1/report

| Query | Notes |
| --- | --- |
| `days` | Integer 1–90, default 30 |

`data`: `{ days, gmv, orders, sales, outreach: { total, byAgent, byHuman }, conversations, replied }`. `byAgent` counts sources `mcp`, `api`, `cli`; `byHuman` counts `ui`. All figures cover the same window.

### GET /api/v1/guardrails

`data`: [Guardrails](#guardrails). Read-only; `PATCH` returns `405`.

### GET /api/v1/activity

| Query | Notes |
| --- | --- |
| `limit` | Integer 1–300, default 50 |
| `source` | `ui`, `api`, `mcp`, `cli`, `system` |

`data`: [Activity](#activity)[], newest first.

---

## Objects

Full schemas are in [openapi.json](openapi.json) under `components.schemas`.

#### Categories

`Beauty & Personal Care`, `Fashion`, `Home & Kitchen`, `Health`, `Sports & Outdoors`, `Food & Beverage`, `Pet Supplies`, `Electronics`, `Baby & Maternity`.

#### CreatorFilters

`{ query?, categories?: Category[], minFollowers?: int ≥ 0, maxFollowers?: int > 0, minGmv?: ≥ 0, minEngagement?: 0–1, limit?: 1–100 }`.

#### Creator

`{ id, handle (no @), name, hue, followers, gmv30d, unitsSold30d, avgViews, engagementRate, categories, region, contentMix: { video, live }, bio, eligible }`. **RankedCreator** adds `score` (0–100), `reasons` (string[]), `contacted` (already in a conversation).

#### Product

`{ id, title, price, commissionRate, category, hue, stock }`.

#### Campaign

`{ id, name, productId, commissionRate, template, filters, status: "draft" | "active" | "done", createdAt, createdBy: Source }`.

#### Conversation

`{ id, creatorId, messages: Message[], unread, updatedAt }`. **Message**: `{ id, from: "seller" | "creator", type: "TEXT" | "PRODUCT_CARD" | "TARGET_COLLABORATION_CARD" | "FREE_SAMPLE_CARD", text?, productId?, commissionRate?, at }`.

#### SampleApplication

`{ id, creatorId, productId, status, appliedAt, note?, decidedAt?, shippedAt?, deliveredAt?, followedUpAt?, postedAt? }`.

#### OutreachRecord

`{ id, campaignId?, creatorId, conversationId?, text, status: "sent" | "pending_approval" | "rejected" | "blocked", reasons?, source, at }`.

#### Quota

`{ weeklyLimit, used, resetsAt }`.

#### Guardrails

`{ maxMessagesBeforeReply, cooldownDays, dailyCap, minFollowers, quotaReservePct, requireApproval, blockedPhrases }`. Defaults in [README.md](README.md#limits).

#### Activity

`{ id, at, source, action, summary }`. Actions written by integrations: `campaign.create`, `outreach.plan`, `outreach.send`, `inbox.reply`, `sample.review`. Dashboard-only actions include `approval.approve`, `approval.reject`, `settings.guardrails`, `creator.dnc`, `sample.ship`, `sample.deliver`, `sample.post`, `demo.reset`.

#### Template placeholders

`{{first_name}}`, `{{name}}`, `{{handle}}`, `{{category}}`, `{{product}}`, `{{commission}}`, `{{gmv}}`, `{{followers}}`. Unknown placeholders, or `{{commission}}` with no known rate, stay in the text and the guardrails block it.

## Importing the OpenAPI file

`openapi.json` is OpenAPI 3.1.0 with server `http://127.0.0.1:3000`. Import it as a file in Postman, Insomnia or Bruno. Security is optional (`{}` or `bearerAuth`), matching the open demo and the keyed setup. Each operation carries `x-postsprig-effect` (`read`, `audit-only`, `write-local`, `write-external`).
