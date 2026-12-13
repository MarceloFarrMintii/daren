# CLI

Source: `bin/afilia.mjs`. A thin client over [REST v1](rest-api.md); it has no logic of its own beyond argument checks, output formatting and the `send` shortcut. Shared concepts: [README.md](README.md).

## Run

Use `campaigns` to find an active campaign before `plan` or `send`. In the seeded demo, use `cmp_vitc`. The ended campaign `cmp_spf` is retained only for its history.

```bash
npm run dev                 # in another terminal
npm run cli -- status       # same as: node bin/afilia.mjs status
npm run cli                 # prints help
npm run cli -- help reply   # help for one command (same as: reply --help)
```

| Variable | Default | Purpose |
| --- | --- | --- |
| `AFILIA_URL` | `http://127.0.0.1:3000` | Server to call (trailing `/` removed) |
| `AFILIA_API_KEY` | unset | Sent as `Authorization: Bearer <key>` when set |

Every request carries `X-Afilia-Source: cli`, so actions appear as `cli` in the audit log. Add `--json` to any command to print the raw `data` from the API.

## Commands

| Command | REST calls | Effect |
| --- | --- | --- |
| `status` | `GET /overview` | read |
| `creators [--query q] [--category C]… [--min-followers n] [--min-gmv n] [--limit n]` | `GET /creators` | read. `--limit` default 15; `--category` repeatable |
| `campaigns` | `GET /campaigns` | read |
| `plan <campaignId> [--limit n]` | `POST /outreach/plan` | audit-only. `--limit` default 10 |
| `send <campaignId> [--limit n]` | `POST /outreach/plan`, then `POST /outreach/send` | write-external, **queued by default**. Sends the unblocked drafts **unedited** |
| `inbox [--unread]` | `GET /inbox` (`?unread=1`) | read |
| `reply <conversationId> <text…>` | `POST /inbox/{id}` | write-external, **immediate** |
| `samples [--status S]` | `GET /samples?status=S` | read. Default status `PENDING`; case-insensitive |
| `approve <sampleId…> [--reason text]` | `POST /samples/review` with `APPROVE` | write-external, **immediate** |
| `reject <sampleId…> [--reason text]` | `POST /samples/review` with `REJECT` | write-external, **immediate**. Alias `decline` |
| `report [--days n]` | `GET /report?days=n` | read. Default 30 |
| `help [command]` | none | Prints help |

Notes:

- `approve` and `reject` decide **sample requests** only, not queued outreach. Queued outreach is approved only in the dashboard. There is no CLI command to approve outreach or change guardrails.
- `approve`/`reject` print the ids they decided. In a batch that mixes pending and already-decided ids, the decided ones are skipped and listed as `skipped (already decided)`; if every id is already decided the server refuses with `Already decided: …`.
- `--reason` is stored with the decision (the sample note in the demo shop), at most 200 characters.
- `send` does not personalize. For personalized messages, run `plan --json`, edit the messages, and `POST` them to `/api/v1/outreach/send` (or use the MCP `send_outreach` tool).
- `creators` has no flags for `maxFollowers`, `minEngagement` or `productId`; use REST for those.
- `reply` joins all remaining words into the message. The server trims it and refuses an empty reply.

## Examples

```bash
npm run cli -- creators --category "Beauty & Personal Care" --min-gmv 5000 --limit 5
npm run cli -- plan cmp_vitc --limit 5
npm run cli -- send cmp_vitc --limit 3          # queued for approval by default
npm run cli -- inbox --unread
npm run cli -- reply cv_1 "Thanks! The sample ships in 2-3 days."
npm run cli -- samples --status pending
npm run cli -- approve sa_1 sa_2
npm run cli -- reject sa_3 --reason "Outside our category"
npm run cli -- --json approve sa_4              # --json can go anywhere
npm run cli -- report --days 7 --json
```

## Argument parsing

- `--json`, `--unread` and `--help` (`-h`) are switches: they never take a value, so they can go anywhere (`approve --json sa_1` approves `sa_1`).
- Other options take the next word as their value, or use `--name=value`. A value that starts with `--` must use the `=` form.
- `--` ends the options: every later word is an argument (`reply cv_1 -- --not-a-flag`).
- Quote values with spaces or `&` (`--category "Home & Kitchen"`).
- An option the command does not accept, an option given twice (except `--category`), a missing required argument or an extra argument is a usage error. Nothing is sent to the server.
- `--limit`, `--days` and `--min-followers` must be whole numbers; `--min-gmv` a number of 0 or more. The server checks the ranges (for example `--limit` 1–100).

## Exit status and errors

Errors go to stderr and start with `✗`.

| Outcome | Output | Exit |
| --- | --- | --- |
| Success, help (`afilia`, `help`, `--help`) | Formatted text or JSON | 0 |
| Unknown command | `✗ Unknown command "x". Did you mean "y"?` and help | 1 |
| Usage error (missing id, unknown option, bad number, bad `--status`, empty reply) | `✗ <problem>` and the command's usage line | 1 |
| API error | `✗ <error> (HTTP <status>)`; for `400` each validation issue as `• <field>: <message>`; for `401`, `403`, `404` a hint line | 1 |
| Plain-text proxy error (`403`, `503`) | `✗ <first line of the body> (HTTP <status>)` | 1 |
| Server unreachable | `✗ Cannot reach PostSprig at <AFILIA_URL>. Check AFILIA_URL and start the server (npm run dev).` | 1 |
| Response that is not PostSprig JSON | `✗ Unexpected response from <AFILIA_URL> (not the PostSprig API?).` | 1 |
| `send` with nothing sendable | `Nothing to send.` (or `[]` with `--json`) | 0 |

## Tests

`tests/cli.test.ts` runs the CLI in-process against the REST router on a fresh simulated demo shop (no server, no TikTok), plus two runs of the real `bin/afilia.mjs` process (help, and an unreachable `AFILIA_URL`). `tests/contract.test.ts` fails if this page's command table and the CLI's commands drift apart.
