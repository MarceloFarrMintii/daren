# PostSprig operator guide

How to run your affiliate program from the PostSprig dashboard: what each page does, what to expect when you click, and where the limits are.

[简体中文](operator.zh-CN.md) · [Project README](../README.md) · [中文 README](../README.zh-CN.md) · [Integrations (REST, MCP, CLI)](integrations/README.md)

> **Simulated shop.** This guide covers the local demo. "Lumen Skin Co. (demo)", its 180 creators, products, messages, samples and sales are generated. Nothing you do here contacts a real creator or ships a product. PostSprig is independent and is not affiliated with or endorsed by TikTok. The live integration has not been verified against a real TikTok Shop API.

## Contents

- [Start the demo](#start-the-demo)
- [Pages at a glance](#pages-at-a-glance)
- [A 15-minute walkthrough](#a-15-minute-walkthrough)
- [Approvals and guardrails](#approvals-and-guardrails)
- [Creators, filters and do-not-contact](#creators-filters-and-do-not-contact)
- [Campaigns and manual sends](#campaigns-and-manual-sends)
- [Inbox](#inbox)
- [Samples and the 7-day follow-up](#samples-and-the-7-day-follow-up)
- [Rates and CSV exports](#rates-and-csv-exports)
- [Time, storage, backup and reset](#time-storage-backup-and-reset)
- [Troubleshooting](#troubleshooting)
- [Limits](#limits)

## Start the demo

```bash
npm install
npm run dev     # http://127.0.0.1:3000
```

No TikTok account, API key or `.env` file is needed. The first page load creates the demo data. Keep the server on `127.0.0.1` or `localhost`: without credentials, other hostnames get `403`. To require sign-in, see [Access](../README.md#access).

The header shows a **Demo data** badge, an **Auto-refresh** toggle (the page refreshes every 12 seconds, but not while you are typing) and a **中文** button that switches the whole dashboard to Simplified Chinese.

## Pages at a glance

The sidebar has two groups, **Workspace** and **Automation**. Badges show unread messages, pending sample requests and drafts waiting for approval.

| Route | Sidebar name | What you do there |
| --- | --- | --- |
| `/` | **Overview** | Affiliate GMV and orders for the last 30 days, **Needs attention** (drafts, replies, sample requests), **Weekly invites** left, recent campaigns, creator replies and **Recent actions** |
| `/creators` | **Creators** | Search and filter the marketplace, select creators, **Draft invites** |
| `/creators/[id]` | (open from a creator card) | Profile metrics, **Invitation history**, **Contact preferences**, sample history |
| `/campaigns` | **Campaigns** | Campaign cards with Invited / Replied / Pending counts, **New campaign** |
| `/campaigns/[id]` | (open a campaign) | **Plan the next batch**, edit drafts, send, see **Recent invitations** |
| `/inbox` | **Inbox** | Conversations, the **Needs reply** filter, replies with **Suggest** |
| `/samples` | **Samples** | Sample pipeline by stage, milestones, follow-ups, **Export CSV** |
| `/approvals` | **Approvals** | Approve or reject invitations queued by agents, the API or the CLI |
| `/agent` | **Agent & API** | MCP endpoint and copyable commands, **Guardrails**, **Audit log** |
| `/settings` | **Shop settings** | Products, **Workspace access**, **Outreach rules**, do-not-contact list, **Reset demo data** |

## A 15-minute walkthrough

Each step says what you should see. Start from a fresh demo (see [Reset](#time-storage-backup-and-reset)).

1. **Overview.** The weekly quota card shows 188 left of 300 (112 used) and when it resets. **Needs attention** shows 0 drafts, a few conversations waiting and 6 sample requests.
2. **Try approval demo.** Click it on Overview, or on Approvals when the queue is empty. Up to three example drafts from the *Vitamin C Serum launch* campaign are queued as if an agent had sent them, and you land on **Approvals**. No agent or account is involved and no quota is used yet.
3. **Approve one, reject one.** Click **Approve & send** on the first draft: it is checked against the guardrails again, then sent (to the simulator). Quota goes up by one. Click **Reject** on the next: it leaves the queue and nothing is sent.
4. **See a guardrail stop a send.** Open **Agent & API → Guardrails**, set **Invites per 24 hours** to `0`, click **Save guardrails**, then approve the last draft. It is blocked, the queue empties and quota does not change. The **Audit log** (filter **You**) records "1 blocked by guardrails". Set the cap back afterwards.
5. **Find creators.** On **Creators**, pick a category chip, choose **50K+ followers**, tick **Available for an invite**. Select two creators, choose a campaign in the bottom bar and click **Draft invites**. Edit the drafts in **Review invitations** and click **Send 2 invites**. Dashboard sends go out immediately; they do not queue.
6. **Reply in the inbox.** Within a minute or two, simulated creators may answer. Open **Inbox → Needs reply**, pick a conversation, click **Suggest**, edit, and press **Send** (or Ctrl/⌘ + Enter).
7. **Move a sample along.** On **Samples → To review**, click **Approve** on one request. Then on **Approved** click **Mark shipped**, on **Shipped** click **Mark delivered**, then **Record post**. It ends up in **Posted**.
8. **Follow up.** Open **Samples → Follow up**. One seeded sample was delivered 9 days ago with no post. Click **Draft follow-up**, check the text and click **Send in demo**. You are taken to the conversation, and the sample shows **Followed up**.
9. **Export.** Click **Export CSV** on Samples, and on the Overview chart.

## Approvals and guardrails

**Who waits for approval.** With **Review agent invitations** on (the default), invitations sent from MCP, REST or the CLI wait in **Approvals**. Nothing reaches the creator and no quota is used until you decide.

**What does not wait:**

- Invitations you send from the dashboard (Creators, Campaigns) take effect immediately.
- Inbox replies, from you or from an agent, are sent immediately.
- Sample approvals and declines apply immediately.

The Agent & API page reminds you to ask agents to confirm with you before replying or deciding a sample, because those actions cannot be undone.

**Approving re-checks everything.** When you click **Approve & send** (or **Approve all**), the guardrails run again. A draft that no longer passes, because the daily cap was hit or the creator was added to do-not-contact in the meantime, becomes *blocked* instead of sent. Rejecting never sends.

**What only you can do.** Approving or rejecting queued invitations, editing guardrails (including turning approval off), the do-not-contact list, sample milestones and resetting the demo are dashboard-only. Agents and scripts cannot do them. See the [approval boundary](integrations/README.md#approval-boundary).

**Turning approval off.** Switch off **Review agent invitations** and save. New agent invitations can then go out without review. Drafts already in the queue still need a decision.

**Guardrail settings** (Agent & API → Guardrails). They apply to every message, whoever sends it.

| Field | Default | Meaning |
| --- | --- | --- |
| Unanswered messages | 2 (1–5) | Stop after this many unanswered seller messages to a creator |
| New invite cooldown (days) | 30 | Wait before inviting the same creator again |
| Invites per 24 hours | 60 | Daily cap across all sources. `0` pauses outreach |
| Minimum followers | 1000 | Smaller creators are blocked |
| Unused quota (%) | 10 | Share of the 300 weekly invitations kept out of reach (new outreach stops at 270) |
| Blocked phrases | whatsapp, telegram, guaranteed sales, pay you outside, venmo | Case-insensitive; checked in invitations and replies |

Messages with an unfilled `{{placeholder}}`, empty messages and messages over 2,000 characters are always refused.

## Creators, filters and do-not-contact

**Filters** on Creators: search by name, @handle or niche; **Minimum followers** (10K+ to 1M+); **Minimum GMV** ($1K+ to $20K+); category chips; **Available for an invite**. Results are sorted best fit first, 12 at a time (**Show more creators**). **Clear filters** resets them.

A creator card cannot be selected when it shows one of these tags: **Do not contact**, **Awaiting approval**, **In conversation**, **Below minimum** or **Not eligible**. You can select up to 100 creators at once. If there is no active campaign, the bar says **Create a campaign first**.

**Do not contact.** Open a creator's profile and click **Do not contact** under **Contact preferences**. From then on, new invitations, queued invitations and inbox replies to that creator are refused in every tool, and the inbox shows "Do not contact is on for this creator." Click **Allow contact** to undo. The full list is on **Shop settings → Outreach rules**.

## Campaigns and manual sends

**New campaign** asks for a product, a name (2–80 characters), a commission (1–80%) and an invitation template. The template can use `{{first_name}}`, `{{category}}`, `{{product}}`, `{{commission}}`, `{{gmv}}` and `{{followers}}`. **Create and plan** opens the campaign.

On a campaign page, **Plan the next batch** with 5, 8 or 15 creators, then **Plan batch** (later **Re-plan**). Planning only makes editable drafts; it never sends. Each draft shows the fit score and reasons; blocked drafts show why and cannot be selected. A strip shows quota used, the unanswered limit, cooldown and daily cap.

Edit any draft, untick the ones you do not want, and click **Send N invites**. Limits are checked again on send. The toast reports how many were sent and blocked. Campaigns marked *done* (like *SPF summer push*) cannot plan new batches.

## Inbox

**All** lists every conversation; **Needs reply** lists those where the creator spoke last. Opening a conversation marks it as read.

Under the reply box, "N left before a reply" counts how many more messages you can send before the creator answers. At zero, the box is replaced by "Wait for the creator to reply before sending another message." **Suggest** fills in a draft reply you can edit; it is a template, not an AI call. Blocked phrases apply to replies too.

Simulated creators may reply to a new conversation about 12–81 seconds after it starts, sometimes with a new sample request.

## Samples and the 7-day follow-up

Tabs follow each sample from request to first post:

| Tab | Contains | Your action |
| --- | --- | --- |
| **To review** | New requests | **Approve** / **Decline**, or **Approve all N** (asks first; approving does not ship anything) |
| **Approved** | Approved, not shipped | **Mark shipped** |
| **Shipped** | Shipped, waiting for delivery or a post | **Mark delivered**, then **Record post** |
| **Follow up** | Delivered 7+ days ago, no post and no follow-up recorded | **Draft follow-up** |
| **Posted** | Creator posted | — |
| **Declined** | Rejected requests | — |

Milestone buttons record simulated events only; nothing ships and no video is published. They are only available in the demo.

**Manual follow-up.** PostSprig never follows up on its own. A sample appears in **Follow up** (and in the **Ready for follow-up** card) once it has been delivered for 7 days with no post and no earlier follow-up. **Draft follow-up** opens a pre-filled message. If the creator already has a conversation, it is sent as a reply there. If not, it starts a new conversation and uses one invitation from the weekly quota. Guardrails, including blocked phrases and do-not-contact, apply; an error is shown inside the dialog. After sending, the sample leaves **Follow up** and shows **Followed up**. Each sample can be followed up once.

## Rates and CSV exports

**Posted within 21 days** (Samples) is a mature rate: `posted / mature`.

- *Mature* = samples with a recorded delivery at least 21 days ago.
- *Posted* = mature samples whose post was recorded within 21 days of delivery.
- Deliveries younger than 21 days are "still tracking" and stay out of the rate. Shipped samples without a delivery date are counted as "without a delivery date" and also stay out.
- With no mature samples the card shows "—" rather than a misleading 0%.

**Exports** (Excel-friendly UTF-8 CSV, all times in UTC):

| Where | File | Columns |
| --- | --- | --- |
| Overview chart | `affiliate-sales.csv` | `date_utc`, `gmv_usd`, `orders` (30 daily rows) |
| Samples | `samples.csv` | `sample_id`, `creator`, `product`, `status`, `applied_utc`, `decision_utc`, `shipped_utc`, `delivered_utc`, `followed_up_utc`, `posted_utc`, `follow_up_due` |

Every sample is exported, whichever tab is open. Cells that start with `=`, `+`, `-` or `@` are prefixed with `'` so spreadsheets do not run them as formulas.

## Time, storage, backup and reset

**Clock.** Daily sales buckets, CSV timestamps and the weekly quota use UTC. The demo quota (300 new conversations) resets every Monday at 00:00 UTC. "Invites per 24 hours", the cooldown and the 7- and 21-day sample windows are rolling windows from the current time. Relative times such as "5m ago" are computed from the server clock.

**Storage.** Everything lives in one JSON file written by a single server process: `.data/afilia.json`, or `$AFILIA_DATA_DIR/afilia.json` when that variable is set. On Vercel it is `/tmp/afilia`, which is wiped between instances. The file is written atomically and created with owner-only permissions. Never share it or commit it to Git.

**Backup.** Stop the server, copy `afilia.json` somewhere safe, then start it again. To restore, stop the server and put the copy back.

**Reset.** **Shop settings → Reset demo data → Reset shop** permanently removes your local campaigns, messages, decisions and settings (guardrails included) and restores the original example data. You can also stop the server and delete the file; it is re-seeded on the next request. Reset is disabled if the file holds an older shop connection.

## Troubleshooting

| What you see | Why | What to do |
| --- | --- | --- |
| `403` "This demo requires localhost or configured authentication." | Opened through a LAN IP or another hostname | Use `http://127.0.0.1:3000`, or set both secrets ([Access](../README.md#access)) |
| `503` "Configure separate POSTSPRIG_ADMIN_PASSWORD and AFILIA_API_KEY values." | Only one secret set, or both equal | Set both to different values, or neither |
| **Try approval demo** is missing | Drafts are already waiting, or approval is off | Handle the queue, or turn **Review agent invitations** back on |
| "Enable human approval in Agent & API first." | Approval is off | Turn it on and save |
| "No eligible creators. Check the shop limits or reset the demo in Shop settings." | Quota, daily cap or cooldown leave nobody to invite | Raise the limits or reset the demo |
| Approved draft became *blocked* | A guardrail changed since it was queued | Read the reason in the toast or Audit log |
| Reply box says to wait for the creator | Unanswered-message limit reached | Wait for a reply, or raise **Unanswered messages** (max 5) |
| "Do not contact is on for this creator." | Creator is on the list | **Allow contact** on the profile, if appropriate |
| "This sample is not due for follow-up." | Already followed up, posted, or under 7 days | Refresh the Samples page |
| "This step is no longer available. Refresh the sample list." | The sample moved on in another tab | Refresh |
| "Could not load this workspace" / "Invalid shop data…" | `afilia.json` is unreadable or invalid; the original was kept | Restore a backup, or reset |
| "Could not save shop data…" | Data folder not writable or disk full | Check permissions and space |
| "Page not found" after a reset | The item was removed by the reset | Go back to Overview |

## Limits

- Single operator, single server process, one local JSON file. No user accounts, no multi-shop workspaces, no database yet.
- The audit log keeps the latest 300 entries; **Agent & API** shows the last 30. Source labels (You, Agent, API, CLI, System) say which tool acted, not who.
- Sample milestones, follow-ups and **Try approval demo** only work in the simulated shop.
- Message, reply and template: up to 2,000 characters. Up to 100 creators per draft or send, and up to 100 items for **Approve all**.
- The experimental live adapter (`AFILIA_MODE=live`) is unverified and out of scope for this guide. Do not use production credentials or real shop data with it.

For agents, scripts and the API, continue with the [integrations reference](integrations/README.md).
