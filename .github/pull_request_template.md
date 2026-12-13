## What and why

<!-- One or two sentences. Link the issue if there is one. -->

## How it was tested

- [ ] `npm run lint`, `npm run typecheck`, `npm test`
- [ ] `npm run build` then `node tests/integration-http.mjs` (if API, CLI, MCP, auth or storage changed)
- [ ] `npm run test:e2e` (if the dashboard changed)

## Checklist

- [ ] No secrets, `.env` files, `.data/` contents, real shop data or personal data in the diff, screenshots or logs
- [ ] Tests and docs use the demo shop only; nothing calls TikTok or another external service
- [ ] Guardrails still apply to every sender (dashboard, REST, CLI, MCP)
- [ ] I agree my contribution is licensed under AGPL-3.0-only
