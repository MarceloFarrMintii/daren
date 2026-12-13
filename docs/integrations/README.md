# PostSprig integrations

Developer reference for driving PostSprig from code: the REST API, the MCP server and the CLI. All three call the same service layer (`src/lib/core/service.ts`), apply the same guardrails and write to the same audit log.

| Page | Covers |
| --- | --- |
| [rest-api.md](rest-api.md) | REST v1: every path, query parameter, request body, response, status code and effect |
| [openapi.json](openapi.json) | OpenAPI 3.1 description of REST v1, for Postman, Insomnia, Bruno or code generators |
| [mcp.md](mcp.md) | MCP endpoint, the 15 tools, the `weekly_affiliate_routine` prompt |
| [cli.md](cli.md) | `afilia` CLI commands, flags and how each maps to REST |
| [README.zh-CN.md](README.zh-CN.md) | 简体中文对照版 (Simplified Chinese companion) |

> **Simulated data only.** These pages describe the local open-source demo. The shop "Lumen Skin Co. (demo)", its creators, products, messages, images and sales are generated. Nothing here was verified against a production TikTok Shop API, and no request in these pages reaches TikTok. `AFILIA_MODE=live` selects an experimental adapter that is out of scope.

## Quick start (local demo)

```bash
npm ci
npm run dev                      # serves http://127.0.0.1:3000
curl -s http://127.0.0.1:3000/api/v1/overview
npm run cli -- status
claude mcp add --transport http afilia http://127.0.0.1:3000/api/mcp
```

| Surface | Base URL |
| --- | --- |
| Dashboard | `http://127.0.0.1:3000/` |
| REST v1 | `http://127.0.0.1:3000/api/v1` (index of routes at that exact path) |
| MCP (Streamable HTTP) | `http://127.0.0.1:3000/api/mcp` |
| CLI | `npm run cli -- <command>`; target set by `AFILIA_URL` (default `http://127.0.0.1:3000`) |

Use `127.0.0.1` or `localhost`. Without credentials the app answers only requests whose `Host` is `localhost`, `127.0.0.1` or `[::1]` (any port); other hosts get `403`.

## Access and local operator roles

PostSprig has no user accounts. Access is decided by two environment variables, read by `src/proxy.ts` and `src/lib/api/auth.ts`.

| Configuration | Dashboard | REST `/api/v1` and MCP `/api/mcp` |
| --- | --- | --- |
| Neither `POSTSPRIG_ADMIN_PASSWORD` nor `AFILIA_API_KEY` set (default local demo) | Open on a localhost `Host` | Open on a localhost `Host` |
| Both set, with different values | HTTP Basic auth, user `admin`, password `POSTSPRIG_ADMIN_PASSWORD` | `Authorization: Bearer <AFILIA_API_KEY>` |
| Only one set, or both equal | `503` (plain text) | `503` (plain text) |

Two roles follow from this:

| Role | Credential | Recorded as | Can do |
| --- | --- | --- | --- |
| **Operator** (a person in the dashboard) | Admin password, or localhost access in the open demo | `ui` | Everything integrations can do, plus: approve or reject queued outreach, edit guardrails (including turning approval off), add or remove do-not-contact, record sample ship/deliver/post milestones, reset the demo |
| **Integration** (agent, script, CLI) | API key, or localhost access in the open demo | `api`, `mcp` or `cli` | Read data, create campaigns, plan outreach, submit outreach (queued by default), reply in the inbox, approve or decline sample requests |

In the open local demo anyone who can reach the port has both roles. Set both secrets to separate them: give the password to the person who approves, the API key to agents.

The audit log (`GET /api/v1/activity`, dashboard **Agent & API**) records the source, not a person. REST callers may send `X-Afilia-Source: cli` or `mcp`; any other value, including `ui`, is recorded as `api`. An integration cannot act as `ui`.

## Approval boundary

Guardrail `requireApproval` is `true` by default.

| Action | Through REST / MCP / CLI | Approval queue? |
| --- | --- | --- |
| Outreach messages: `POST /outreach/send`, `send_outreach`, `afilia send` | Yes | **Yes** while `requireApproval` is on. Items that pass the guardrails are stored as `pending_approval`; nothing reaches the creator and no quota is used until an operator approves |
| Inbox replies: `POST /inbox/{id}`, `reply_to_creator`, `afilia reply` | Yes | **No.** Sent immediately |
| Sample decisions: `POST /samples/review`, `review_sample_requests`, `afilia approve` / `afilia reject` | Yes | **No.** Applied immediately |
| Approve or reject queued outreach | **No** (`POST /api/v1/approvals` → `405`, no MCP tool, no CLI command) | Dashboard **Approvals** only |
| Change guardrails, including `requireApproval` | **No** (`PATCH /api/v1/guardrails` → `405`, no MCP tool) | Dashboard **Agent & API** only |
| Do-not-contact list, demo reset, sample milestones | **No** | Dashboard only |

When the operator approves, the guardrails run again; a message that no longer passes becomes `blocked`. Dashboard sends (`ui`) take effect immediately. In a single process, the final checks on sends and approvals run one at a time so concurrent operations cannot share the last invitation slot.

Because replies and sample decisions are immediate and cannot be undone, the MCP server instructions and the `weekly_affiliate_routine` prompt tell agents to show the exact reply or decision and get explicit operator confirmation before either, and both tools carry `destructiveHint: true` so clients that honour hints ask first. `plan_outreach` / `POST /outreach/plan` only writes an audit entry.

## Effects

| Effect | Meaning | Examples |
| --- | --- | --- |
| read | No intended change | `GET /overview`, `search_creators` |
| audit-only | Writes one audit-log entry, nothing else | `POST /outreach/plan`, `plan_outreach` |
| write-local | Changes PostSprig data only | `POST /campaigns`; `GET /inbox/{id}` and `read_conversation` (mark read) |
| write-external | Reaches a creator or the shop | `POST /outreach/send` (when not queued), `POST /inbox/{id}`, `POST /samples/review` |

Demo side effects on any request: the first request creates and seeds `.data/afilia.json` (or `$AFILIA_DATA_DIR/afilia.json`); reads that touch quota, conversations or samples deliver simulated creator replies that are due and reset the weekly quota after Monday 00:00 UTC. A new conversation may get a simulated reply 12–81 seconds after it is sent, sometimes with a new `PENDING` sample request.

## Limits

| Item | Limit |
| --- | --- |
| Message, reply, template | 1–2000 characters (template 0–2000) |
| Campaign `name` | 2–80 characters, trimmed |
| `productId` | 1–150 characters, must exist |
| `commissionRate` | 1–80 (percent) |
| Creator search `limit` | 1–100. Default 60 (REST), 20 (MCP), 15 (CLI) |
| Plan `limit` | 1–100. Default 20 (REST, MCP), 10 (CLI) |
| Outreach `items` per send | 1–100 |
| Sample `ids` per review | 1–100; `reason` ≤ 200 characters |
| Report `days` | 1–90, default 30 |
| Activity `limit` | 1–300, default 50; the log keeps the latest 300 entries |
| Weekly outreach quota (demo) | 300 new conversations, resets Monday 00:00 UTC; the seed starts at 112 used |

Default guardrails, enforced on the server for every source:

| Guardrail | Default | Effect |
| --- | --- | --- |
| `maxMessagesBeforeReply` | 2 (demo maximum 5) | Outreach is blocked once this many seller messages are unanswered. Inbox replies may go one further, never past 5 |
| `cooldownDays` | 30 | A creator with no open conversation who was sent outreach within this window is blocked |
| `dailyCap` | 60 | Sent outreach in the last 24 hours, all sources |
| `minFollowers` | 1000 | Smaller creators are blocked |
| `quotaReservePct` | 10 | New outreach stops at `floor(300 × 0.9) = 270` used |
| `requireApproval` | `true` | See [Approval boundary](#approval-boundary) |
| `blockedPhrases` | `whatsapp`, `telegram`, `guaranteed sales`, `pay you outside`, `venmo` | Case-insensitive substring match on outreach and replies |

Messages with an unfilled `{{placeholder}}` are always refused.

## Demo identifiers

If you pass a campaign ID to planning or sending, choose an `active` campaign. An unknown, draft or ended campaign returns HTTP `422`. The dashboard checks campaign status again when approving a pending invitation.

Stable after every seed or reset: campaigns `cmp_vitc` (active) and `cmp_spf` (done); products `pr_vitc`, `pr_barrier`, `pr_spf`, `pr_lip`, `pr_retinal`, `pr_guasha`; conversations `cv_1`–`cv_16`; sample requests `sa_1`–`sa_12` (`sa_1`–`sa_6` start `PENDING`). Creator ids look like `cr_…`; get them from `GET /api/v1/creators`. Creator endpoints also accept a handle.

New ids are generated as `<prefix>_<random>`: `cmp_`, `or_` (outreach record), `cv_`, `m_`, `sa_`, `ac_`.

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `403` text "This demo requires localhost or configured authentication." | Open demo reached through a LAN IP or another hostname | Use `http://127.0.0.1:3000`, or set both secrets |
| `503` text "Configure separate POSTSPRIG_ADMIN_PASSWORD and AFILIA_API_KEY values." | Only one secret set, or both equal | Set both, with different values, or neither |
| `401` `{"error":"Missing or invalid API key"}` | `AFILIA_API_KEY` is set and the header is missing or wrong | Send `Authorization: Bearer <key>`; for the CLI export `AFILIA_API_KEY` |
| `503` `{"error":"API credentials required"}` | `AFILIA_MODE=live` without `AFILIA_API_KEY` | Unset `AFILIA_MODE` for the demo |
| `422` "Stored shop requires separate dashboard and API credentials" or "The experimental adapter has no authorized shop…" | `AFILIA_MODE=live` | Unset `AFILIA_MODE` |
| CLI: "✗ Cannot reach PostSprig at <url>. Check AFILIA_URL and start the server (npm run dev)." | Nothing listening at `AFILIA_URL` | Run `npm run dev`; check `AFILIA_URL` |
| CLI: `✗ This demo requires localhost… (HTTP 403)` or `✗ Configure separate… (HTTP 503)` | The proxy answered with plain text (the `403` / `503` rows above) | See those rows |
| CLI: `✗ Unknown option …` or `✗ Missing <…>` | Usage error; nothing was sent | Run `npm run cli -- help <command>` ([cli.md](cli.md#argument-parsing)) |
| `400` "Expected a JSON request body" | Missing or malformed body on a POST | Send valid JSON |
| `400` "Invalid request" with `issues` | Query or body failed validation (unknown category, limit out of range, …) | Read `issues[].path` and `issues[].message` |
| `405` on `POST /approvals` or `PATCH /guardrails` | Not available to integrations by design | Use the dashboard |
| Every sent item is `pending_approval` | `requireApproval` is on (default) | Expected; an operator approves in **Approvals** |
| Item `blocked` with `reasons` | A guardrail refused it | Fix the cause; do not resend unchanged. See [rest-api.md](rest-api.md#blocked-reasons) |
| Plan returns fewer items than `limit` | Already contacted, ineligible, under `minFollowers`, on do-not-contact, or already queued creators are skipped | Widen `filters` or use another product |
| `422` "Invalid shop data. The original file was preserved…" | `.data/afilia.json` is unreadable or invalid | Restore a backup, or reset (below) |
| `422` "Could not save shop data…" | Data directory not writable or disk full | Check permissions of `.data/` or `AFILIA_DATA_DIR` |
| Want a clean demo | — | Dashboard **Shop settings → Reset demo data**. Alternatively stop the server and remove `.data/afilia.json`; it is re-seeded on the next request (all demo changes are lost) |

## Keeping these docs accurate

The sources of truth are `src/lib/api/router.ts`, `src/lib/api/schemas.ts`, `src/lib/api/auth.ts`, `src/proxy.ts`, `src/lib/core/service.ts`, `src/lib/core/guardrails.ts`, `src/lib/mcp/server.ts` and `bin/afilia.mjs`. When a route, schema or tool changes, update [openapi.json](openapi.json) and the matching page, then re-check:

```bash
npx @redocly/cli lint docs/integrations/openapi.json
```

`GET /api/v1` lists the live route table; compare it with the `paths` in `openapi.json`.

`npm test` runs `tests/contract.test.ts`, which fails when these pages drift from the code: REST routes vs `openapi.json` paths and the effect column of [rest-api.md](rest-api.md); request bodies in `openapi.json` vs `schemas.ts`; the registered MCP tools (names, order, count, annotations, input schemas) vs [mcp.md](mcp.md) and the Chinese companion; CLI commands vs [cli.md](cli.md). Fix the docs (or the code) in the same change.
