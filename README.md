<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/postsprig-on-dark.svg">
    <img src="docs/media/postsprig-on-light.svg" width="268" alt="PostSprig">
  </picture>
</h1>

<p align="center">
  <strong>An open-source workspace for TikTok Shop creator outreach and sample tracking.</strong>
</p>
<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a> · <a href="docs/operator.md">Operator guide</a> · <a href="docs/integrations/README.md">Developer guide</a> · <a href="docs/integrations/openapi.json">OpenAPI</a> · <a href="LICENSE">AGPL-3.0-only</a>
</p>

Plan creator invitations, review the exact words an agent proposes, and track which samples lead to posts. Run it on your machine with **180 simulated creators**. The dashboard, REST API, MCP server and CLI share the same rules and activity log.

> **Local demo for one operator.** All creators, images, products, messages and sales are simulated. No TikTok account or AI subscription is required. The live adapter has not been verified against TikTok Shop. Not affiliated with or endorsed by TikTok.

[![The English dashboard of a simulated skincare shop, showing sales, invitations, the inbox and sample requests](docs/media/overview-en.webp)](docs/operator.md)

## Run it locally

Use Git, Node.js **22.22.0 or later** and npm. Clone [PostSprig on GitHub](https://github.com/MarceloFarrMintii/postsprig) and start the demo. If you already cloned it, run the last two commands from the project folder.

```sh
git clone https://github.com/MarceloFarrMintii/postsprig.git
cd postsprig
npm ci
npm run dev
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). The demo starts with no `.env` file. Use **中文** in the header to switch languages. Sample conversations and catalog data stay in English.

If port 3000 is in use, run `npm run dev -- --port 3211` instead. Open [127.0.0.1:3211](http://127.0.0.1:3211) and use that port in every example. In the terminal for the CLI and MCP walkthrough, run `export AFILIA_URL=http://127.0.0.1:3211` on macOS or Linux, or `$env:AFILIA_URL="http://127.0.0.1:3211"` in PowerShell.

1. Choose **Try approval demo**. It queues up to three template drafts for the Vitamin C campaign. No model is called.
2. In **Approvals**, read the first invitation. Choose **Approve & send** on one and **Reject** on another. Only the approved invitation reaches the simulator.
3. In **Agent & API → Guardrails**, set **Invites per 24 hours** to `0` and save. Approve the last draft. Check **Audit log** to see why the server blocked it. Restore the cap to `60`.
4. In **Samples → Follow up**, open a draft. Try `Can we chat on WhatsApp?` in the simulated shop. The server flags a blocked phrase. Close the dialog and use **Record post** to log the sample outcome manually.

<details>
<summary>Watch the walkthrough (animated GIF) or open a still image</summary>

![A simulated approval, a rejection, a blocked message, invitation limits and a manually recorded sample post](docs/media/demo-en.gif)

[Creator search](docs/media/creators-en.webp) · [Approvals](docs/media/approvals-en.webp) · [Inbox](docs/media/inbox-en.webp) · [Samples](docs/media/samples-en.webp)
</details>

**Want to use this workflow again?** Click **★ Star** at the top of [the GitHub repository](https://github.com/MarceloFarrMintii/postsprig) to save PostSprig for later.

## What needs approval?

| Action | Default behaviour |
| --- | --- |
| Plan invitations | Produces drafts and an audit entry. No send and no quota use. |
| Submit outreach through MCP, REST or CLI | Eligible invitations wait for an operator. Only one pending draft per creator. Rules run again on approval. |
| Send directly from the dashboard | Takes effect immediately in the simulator if the checks pass. |
| Reply in the inbox or accept or decline a sample request | Takes effect immediately, including through an integration. |
| Change rules, decide queued invitations, edit do-not-contact or record sample milestones | Dashboard only. |

When you specify a campaign, it must be active. Ended campaigns stay visible for reference. The server checks the campaign again before sending a queued invitation.

New conversations use weekly quota. With the default 10% reserve, outreach stops at 270 of 300 weekly slots. The reserve stays unused by all interfaces. Blocked phrases and do-not-contact apply to invitations and replies. The [operator guide](docs/operator.md) covers the other limits and CSV exports.

A delivered sample becomes eligible for **one manual follow-up after seven days** without a post. The 21-day posting rate includes only deliveries with a full 21 days of observation. It stays undefined until at least one delivery qualifies.

## Connect a tool

Keep the server running and use a second terminal. These examples target the default local demo.

```sh
npm run cli -- status
npm run cli -- plan cmp_vitc --limit 3
curl -fsS http://127.0.0.1:3000/api/v1/overview
```

To run a scripted MCP client, keep **Review agent invitations** enabled and run `npm run demo:agent`. It connects over HTTP, plans up to three drafts, submits them for review and can mark a waiting conversation as read. Open [Approvals](http://127.0.0.1:3000/approvals) to inspect the results. The script checks demo mode and the review setting. It uses templates.

| Interface | Where to start |
| --- | --- |
| MCP · 15 tools and one prompt | [Streamable HTTP setup](docs/integrations/mcp.md) at `http://127.0.0.1:3000/api/mcp` · [agent instructions](skills/afilia/SKILL.md) |
| REST · 20 operations including the index | [Endpoint reference](docs/integrations/rest-api.md) · [OpenAPI 3.1](docs/integrations/openapi.json) · `GET /api/v1` |
| CLI | [Commands and flags](docs/integrations/cli.md) · `npm run cli -- help` |

Ask a connected agent to *plan three Vitamin C invitations, show the exact text and stop before submitting*. For replies and sample decisions, request explicit confirmation in your agent client. The application has no approval queue for those actions.

## Access

Keep the demo bound to loopback. Anyone with access to an unauthenticated local instance can act as the operator. To separate a dashboard user from an integration, set **both** secrets in `.env.local` to different random values and restart the app.

| Surface | Credential |
| --- | --- |
| Dashboard | HTTP Basic, user `admin` and `POSTSPRIG_ADMIN_PASSWORD` |
| REST and MCP | `Authorization: Bearer` with `AFILIA_API_KEY` |

See [.env.example](.env.example) and the [security policy](SECURITY.md). One missing secret or two identical values result in HTTP 503. The activity log labels the calling tool. It cannot verify a person's identity.

Use one server process and persistent local storage. Demo data lives in `.data/afilia.json` unless `AFILIA_DATA_DIR` is set. **Shop settings → Reset demo data** discards local changes. Back up the file first if needed. The CLI name `afilia`, `AFILIA_*` settings and storage names remain for compatibility.

The experimental adapter under [src/lib/tiktok](src/lib/tiktok/) is outside this demo. Keep `AFILIA_MODE=demo`. Do not use production credentials or expose this instance as a public service.

## Development

```sh
npx playwright install chromium
npm run verify
```

The verification suite runs ESLint, type checks, Vitest, a production build, HTTP integration checks and browser tests. Tests use isolated demo stores. For a second browser after the build, install WebKit with `npx playwright install webkit` and run `POSTSPRIG_BROWSER=webkit npm run test:e2e` on macOS or Linux.

[Contributing](CONTRIBUTING.md) · [Core rules](src/lib/core/guardrails.ts) · [Demo data](src/lib/demo/) · [License](LICENSE)
