# Contributing to PostSprig

Thanks for helping. PostSprig is a single-operator prototype: one Next.js process, a local JSON store and a simulated demo shop. Changes that keep that scope simple are the easiest to review.

## Setup

Use Node.js 22.22.2 (the version CI runs).

```bash
npm ci
npm run dev        # http://127.0.0.1:3000, demo shop, data in .data/
```

No TikTok account or credentials are needed. Do not connect a real shop to develop or test.

On npm 10, the React, import and JSX accessibility plugins bundled with `eslint-config-next` can report peer ranges ending at ESLint 9. This project uses ESLint 10 with the Next.js compatibility layer. Use the lockfile with `npm ci` and verify with `npm run lint`. The demo does not require forced dependency installation.

## Checks

CI runs these in order. Run the relevant ones before opening a pull request:

```bash
npm run lint
npm run typecheck
npm test                          # vitest: unit, API and MCP
npm run build
node tests/integration-http.mjs   # real HTTP: REST, CLI, MCP, auth, restart
npx playwright install --with-deps chromium   # once
npm run test:e2e
```

`tests/integration-http.mjs` needs a finished `npm run build`. It starts its own `next start` on a free loopback port with a temporary data directory, demo mode and generated secrets, and it blocks every non-loopback connection. It does not touch `.data/` or a server you already have running. Set `KEEP_INTEGRATION_TMP=1` to keep its temporary directory for debugging.

## Guidelines

- Tests use the demo shop only. Nothing in tests or CI may call TikTok or any other external service.
- Every sender (dashboard, REST, CLI, MCP) goes through the same service and guardrails. Do not add a path that skips them.
- Approval decisions and guardrail edits stay dashboard-only.
- The dashboard uses `POSTSPRIG_ADMIN_PASSWORD` (Basic auth as `admin`). REST and MCP use `AFILIA_API_KEY` (bearer). Keep them separate.
- The CLI, environment variables and storage paths keep their `afilia` names for compatibility.
- Keep pull requests focused, and update both `README.md` and `README.zh-CN.md` when behavior changes.

## Sensitive data

Never commit or post secrets, `.env` files, `.data/` contents, real shop data or personal data, including in issues, logs and screenshots. Report vulnerabilities as described in [SECURITY.md](SECURITY.md).

## License

PostSprig is licensed under AGPL-3.0-only. By contributing, you agree that your contribution is licensed under the same terms.
