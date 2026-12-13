# PostSprig

**The open-source, agent-native affiliate manager for TikTok Shop.**

Find creators, invite them, answer them and ship samples from a dashboard, a REST API, a CLI or any MCP agent (Claude, Cursor, OpenClaw…). Guardrails run on the server, so an agent can work your affiliate program without spamming creators or burning your weekly quota.

Local demo with simulated data. Live shop support is experimental. Not affiliated with or endorsed by TikTok.

```
Dashboard ─┐
REST API ──┼──► PostSprig core ──► guardrails ──► TikTok Shop Affiliate Seller API
MCP ───────┤      (plan, send, inbox,          (quota, cooldown,     (or the built-in demo shop)
CLI ───────┘       samples, audit log)          5-message limit…)
```

## Access

Use the unconfigured demo on loopback only. Before configuring TikTok or enabling API authentication, set both POSTSPRIG_ADMIN_PASSWORD and AFILIA_API_KEY to different random secrets. Sign in to the dashboard as admin with the first secret. REST and MCP use the second as a bearer token. Use HTTPS outside localhost. Keep both settings when a connection is stored. Approval decisions and guardrail edits are dashboard-only. This is a single-operator prototype.

The CLI, environment variables and storage paths keep their original afilia identifiers for compatibility.

## Run it locally (2 minutes, no TikTok account)

```bash
npm install
npm run dev            # http://localhost:3000
```

It starts on a **demo shop** with 180 simulated creators, a weekly outreach quota, creators that reply in real time, and sample requests. Data lives in `.data/afilia.json`. Reset it from *TikTok Shop → Reset demo data*.

## Connect an agent

```bash
claude mcp add --transport http afilia http://localhost:3000/api/mcp
```

Then ask: *"Run my weekly affiliate routine"* (prompt `weekly_affiliate_routine`) or *"Plan and send 10 invites for the Vitamin C campaign."*

| Tool | What it does |
| --- | --- |
| `shop_overview` | KPIs, quota, funnel, pending approvals, unread |
| `search_creators` / `get_creator` | Marketplace search ranked by fit (0–100) with reasons |
| `list_products`, `list_campaigns`, `create_campaign` | Campaign setup |
| `plan_outreach` | Ranks fresh creators, drafts a message each, runs guardrails. Sends nothing |
| `send_outreach` | One personalized message per creator plus a collaboration card |
| `list_inbox`, `read_conversation`, `reply_to_creator` | Creator chat |
| `list_sample_requests`, `review_sample_requests` | Free-sample approvals |
| `get_report`, `get_guardrails` | Results, and the rules agents must follow (read-only) |

By default, messages from agents, the API and the CLI wait in **Approvals** until a human approves them. Turn that off in *Agent & API → Guardrails* once you trust your agent.

A ready-made skill for agents is in [`skills/afilia/SKILL.md`](skills/afilia/SKILL.md).

## REST API and CLI

`GET /api/v1` lists every endpoint. Examples:

```bash
curl "localhost:3000/api/v1/creators?category=Fashion&minFollowers=50000"
curl -X POST localhost:3000/api/v1/outreach/plan -H 'content-type: application/json' -d '{"campaignId":"cmp_vitc","limit":10}'

AFILIA_URL=http://localhost:3000 npm run cli -- status
npm run cli -- send cmp_vitc --limit 10
npm run cli -- inbox --unread
```

Set `AFILIA_API_KEY` to require `Authorization: Bearer <key>` on the API and MCP server. **Always set it when deployed.**

## Guardrails

Checked for every message, whoever sends it:

- TikTok's weekly creator-outreach quota, with a share reserved for humans
- At most N unanswered messages per creator (TikTok's hard limit is 5)
- Cooldown before re-inviting a creator, daily cap, minimum followers
- Do-not-contact list and TikTok's outreach eligibility
- Blocked phrases (keeps conversations on TikTok: no WhatsApp, off-platform payment…)
- Unfilled `{{placeholders}}` and 2,000-character limit

Every action lands in an audit log tagged *You / Agent / API / CLI*.

## Going live with a real shop

1. Create an app in TikTok Shop Partner Center (`partner.tiktokshop.com`, or the US Partner Center for US shops). A seller can create a **custom app** for their own shop, and it is approved instantly. Enable the Affiliate Seller scopes.
2. Test with a sandbox seller (*Development Kits → Sandbox → Seller test accounts*).
3. Copy `.env.example` to `.env.local`, fill `TIKTOK_APP_KEY`, `TIKTOK_APP_SECRET` and `TIKTOK_SERVICE_ID`, and set the redirect URL to `<your-url>/api/auth/tiktok/callback`.
4. Open *TikTok Shop → Connect shop*.

The signed API client (`src/lib/tiktok`) implements TikTok's HMAC-SHA256 request signing, token exchange and retries. Endpoint paths follow the Affiliate Seller API docs (Dec 2026). Response field mapping in `live-shop.ts` is defensive and **must be verified against a sandbox shop** before production use.

## Deploy to Vercel

```bash
vercel deploy
```

Set `AFILIA_API_KEY` (and the TikTok variables when you go live). The JSON store writes to `/tmp` on Vercel, which works for a demo but resets between instances. Use a real database (Postgres or Redis) for production. That is the next item on the roadmap.

## Development

```bash
npm test          # unit, API and MCP integration tests (vitest)
npm run typecheck
npm run demo:agent  # runs an agent loop over real HTTP MCP against a running server
```

Stack: Next.js 16, shadcn/ui on Vercel's UI SDK (Luma style), Geist, Recharts, `mcp-handler` + MCP SDK v2, zod.

```
src/lib/tiktok     signed TikTok Shop client, OAuth, live ShopProvider
src/lib/demo       deterministic demo shop (same interface)
src/lib/core       service, guardrails, scoring/templating, store
src/lib/api        REST router + schemas
src/lib/mcp        MCP tools and prompt
src/app            dashboard, /api/v1, /api/mcp, OAuth callback
bin/afilia.mjs     CLI
```

## Roadmap

- Postgres store and multi-shop workspaces
- Webhooks for new messages and sample requests (TikTok affiliate webhooks)
- Rules engine for auto-approving samples
- Creator-side tools (affiliates finding products and requesting samples)
- Hosted cloud with managed TikTok app approval

## License

AGPL-3.0. Self-host freely; if you offer it as a service, share your changes.
