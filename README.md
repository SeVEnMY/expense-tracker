# expense-tracker

Personal expense tracker: links your bank accounts via Plaid, auto-syncs
transactions, and shows spend by category.

## Stack

- `server/` — Express + TypeScript + Prisma (SQLite) + Plaid Node SDK
- `client/` — Vite + React + TypeScript + `react-plaid-link`

## Setup

1. Create a free [Plaid](https://dashboard.plaid.com/signup) account and grab
   your Sandbox `client_id` and `secret` from
   https://dashboard.plaid.com/team/keys.

2. Server:

   ```bash
   cd server
   cp .env.example .env   # fill in PLAID_CLIENT_ID / PLAID_SECRET
   npm install
   npx prisma migrate dev --name init
   npm run dev             # http://localhost:4000
   ```

3. Client (in a second terminal):

   ```bash
   cd client
   npm install
   npm run dev              # http://localhost:5173
   ```

4. Open http://localhost:5173, click **Link a bank account**, and in Plaid's
   Sandbox flow use username `user_good` / password `pass_good` for any
   institution. Click **Sync transactions** to pull Plaid's sample data.

## How it works

- **Link**: the client asks the server for a `link_token`
  (`POST /api/create_link_token`), then opens Plaid Link. On success it sends
  the resulting `public_token` to the server, which exchanges it for a
  permanent `access_token` (`POST /api/exchange_public_token`) and stores the
  linked accounts.
- **Sync**: `POST /api/transactions/sync` calls Plaid's cursor-based
  `/transactions/sync` for every linked item, upserting added/modified
  transactions and deleting removed ones. Re-running it only fetches what
  changed since the last cursor. The webhook below calls the same sync logic
  automatically; the button is just a manual trigger for the same thing.
- **Auto-sync via webhook**: `POST /api/plaid/webhook` receives Plaid's
  `SYNC_UPDATES_AVAILABLE` (and related) events, verifies the request's JWT
  signature against Plaid's published key, and syncs just that item in the
  background. See [Auto-sync with webhooks](#auto-sync-with-webhooks) to set
  it up.
- **Categorization**: each transaction keeps Plaid's own guess
  (`personal_finance_category.primary/detailed`) plus an optional
  `userCategory` override (`PATCH /api/transactions/:id/category`) — the UI
  and summary prefer the user override when present.
- **Summary**: `GET /api/transactions/summary` groups the current month's
  spend by category for the breakdown chart.

## Auto-sync with webhooks

Plaid needs a public HTTPS URL to POST webhooks to — `localhost` doesn't
work, so for local dev you need a tunnel:

1. Run a tunnel to your server, e.g. [ngrok](https://ngrok.com):
   ```bash
   ngrok http 4000
   ```
2. Set `PLAID_WEBHOOK_URL` in `server/.env` to the tunnel URL plus the
   webhook path, e.g. `https://abc123.ngrok-free.app/api/plaid/webhook`.
3. Restart the server, then link a new account (the webhook URL is attached
   to the item at Link time — accounts linked before this env var was set
   won't have it).
4. Trigger a test event without waiting for real bank activity:
   ```bash
   curl -X POST http://localhost:4000/api/dev/fire-webhook
   ```
   This calls Plaid's sandbox `fire_webhook` endpoint for the first linked
   item, which sends a real, signed `SYNC_UPDATES_AVAILABLE` webhook to your
   tunnel — a good way to confirm signature verification and the sync path
   both work end to end.

## Next steps

- Add auth if you ever expose this beyond localhost — right now it assumes a
  single trusted user and stores Plaid access tokens in plaintext in SQLite.
- Swap SQLite/Prisma for Postgres if you outgrow a single local file.
