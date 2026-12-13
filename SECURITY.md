# Security policy

## Scope

PostSprig is an early, single-operator prototype. The supported setup is **one `next start` process** with a local JSON store (`AFILIA_DATA_DIR`), running the built-in demo shop. Live TikTok Shop support is experimental and is not covered by any security guarantee. Only the latest commit on `main` receives fixes.

Access model, as implemented in `src/proxy.ts` and `src/lib/api/auth.ts`:

- With no credentials configured, the app serves only `localhost`, `127.0.0.1` and `[::1]` Host headers.
- Once configured, the dashboard requires HTTP Basic auth as `admin` with `POSTSPRIG_ADMIN_PASSWORD`, and the REST API (`/api/v1`) and MCP server (`/api/mcp`) on the same server require `Authorization: Bearer <AFILIA_API_KEY>`.
- The two secrets must be set together and must be different. Otherwise the server answers `503`.
- Use HTTPS for anything beyond loopback. Basic auth and bearer keys are sent in every request.

Multi-instance deployments, shared or serverless storage, multiple operators and untrusted network exposure are out of scope.

## Reporting a vulnerability

Report privately. Do not open a public issue, pull request or discussion with vulnerability details.

- If this repository's **Security** tab shows **Report a vulnerability**, use it (GitHub private vulnerability reporting).
- If it does not, open a public issue that only asks the maintainers for a private reporting channel, with no technical details.

Include the affected commit, the steps to reproduce against the demo shop, and the impact you observed.

## Never share sensitive data

In reports, issues, pull requests, logs and screenshots, never include:

- `AFILIA_API_KEY`, `POSTSPRIG_ADMIN_PASSWORD`, TikTok app keys and secrets, access tokens or shop ciphers
- `.env` / `.env.local` files or the contents of `AFILIA_DATA_DIR` (`.data/*.json`, which can hold stored shop credentials)
- Real shop, order, creator or customer data

Reproduce with `AFILIA_MODE=demo` and throwaway secrets. If a secret was exposed, rotate it first, then report.
