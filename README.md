# OUT Smart — Quiz by NEXT IAS

Official team registration portal, Student/Captain dashboard, and Admin shortlist console for **OUT Smart — Quiz by NEXT IAS** (All-India UG Inter-College Quiz Competition).

## Project Structure

- **`outsmart-worker/`** — Production Cloudflare Workers application powered by Cloudflare D1 (SQLite) and KV, using `cf` CLI and `vite-plus` (`vp`).
  - `cloudflare.config.ts` — Workers bindings (`DB`, `KV`, env vars, secrets).
  - `migrations/` — D1 SQLite schema (`teams`, `members`, `colleges`, `otp_codes`, `sessions`).
  - `scripts/sync-ui.mjs` — Syncs UI templates from `../outsmart-registration` into `src/generated-ui.ts`.
  - `test/index.test.ts` — Automated integration tests (`vp test run`).
- **`outsmart-registration/`** — Shared HTML/CSS/JS frontend templates (`Index.html`, `Styles.html`, `Scripts.html`), Google Apps Script backend (`Code.gs`), and local Node preview server (`local-preview.js`).

## Local Development & Deployment (`outsmart-worker`)

```bash
cd outsmart-worker
npm install
cp .dev.vars.example .dev.vars
npm run sync-ui
./node_modules/.bin/vp test run
./node_modules/.bin/cf deploy --secrets-file .dev.vars
```
