# Hosting on Cloudflare Workers (free)

The bot can run on your computer (`npm start`, long polling) or on Cloudflare Workers
(webhook). The Workers free plan is enough: each Telegram update is one request, and a cron
trigger runs the rug watch every 3 minutes.

| Piece | On your computer | On Cloudflare |
| --- | --- | --- |
| Entry point | `src/bot.ts` | `src/worker.ts` |
| Receiving updates | long polling | webhook at `/telegram` |
| Rug watch | `setInterval` | cron `*/3 * * * *` |
| Watches and languages | `data/*.json` | Workers KV (`BOT_KV`) |

Only one copy of the bot can receive updates. Starting `npm start` removes the webhook, so
stop the local copy before setting the webhook, and don't start it again while the Worker is live.

## Steps

1. Sign in: `npx wrangler login`
2. Create the KV namespace and put its id in `wrangler.toml`:
   `npx wrangler kv namespace create BOT_KV`
3. Deploy: `npm run cf:deploy`. Note the `https://solana-token-check.<subdomain>.workers.dev` URL it prints.
4. Upload secrets from `.env`: `npm run cf:secrets`. This sends `TELEGRAM_BOT_TOKEN`,
   `COINGECKO_API_KEY` and `WEBHOOK_SECRET` (generated and saved to `.env` the first time)
   to Cloudflare without printing them.
5. Optional, once: copy watches made while running locally: `npm run cf:migrate`
6. Stop the local bot, then point Telegram at the Worker:
   `npm run cf:webhook -- https://solana-token-check.<subdomain>.workers.dev`
7. Check: open the Worker URL in a browser (it says the bot is running), send `/start` to the bot,
   and watch logs with `npm run cf:logs`.
8. See usage: `npm run cf:stats` prints how many chats used the bot, checks, `/new` scans,
   watches and every alert sent (with the liquidity before and after). Chats are stored as
   short hashes, never as Telegram ids.

## Limits on the free plan

- 10 ms CPU per request: the bot mostly waits on network calls, which don't count.
- 50 outgoing requests per run: each cron run re-checks at most 8 watched tokens and rotates
  through the rest on the next runs.
- 1,000 KV writes per day: the watch list is only written when something changes, and usage
  stats stop saving repeat events after 600 writes in a day (new chats are still counted).

To go back to running locally: `npx wrangler delete` (or just leave it) and `npm start`.
