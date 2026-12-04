# Solana Token Check

A Telegram bot that tells you, in plain language, what could go wrong with a Solana token **before you buy it**.

Paste a token address or a link from pump.fun, GeckoTerminal, DexScreener, Birdeye, Solscan or Jupiter. The bot replies in a few seconds with a risk verdict, a score out of 100 and the reasons behind it, in English or Turkish.

Built for the [Long Tail hackathon](https://superteam.fun/earn/hackathon/long-tail) (Consumer Apps track) by CoinGecko API and Superteam.

<p align="center"><img src="docs/screenshots/report-bonk.png" alt="Risk report for BONK in Telegram" width="420"></p>

**Try it:** [@solana_tokencheck_bot](https://t.me/solana_tokencheck_bot) · **Demo video (1:33):** [youtu.be/K-3HI0X4g6o](https://youtu.be/K-3HI0X4g6o)

## Features

- **Instant risk report.** Paste an address or link, get a verdict, a score and plain-language reasons.
- **🆕 /new.** Checks the newest Solana tokens straight from CoinGecko's new pools feed and ranks them by risk, so you see the traps before they trend.
- **👁 Rug watch.** Tap *Watch* under any report. The bot re-checks the token every few minutes for 7 days and messages you the moment liquidity is pulled, the verdict gets worse or a new critical power (mint, freeze, permanent delegate) appears.
- **👥 Groups.** Add the bot to a Telegram group: when someone posts a token address or link, it replies with a short risk check (each token once per 10 minutes). `/check <address>` works too.
- **📣 Share.** Every report has a Share button. The link opens the bot and checks that token straight away.
- **English and Turkish.** Picks the language from your Telegram settings, `/lang` switches it.

## Caught live

On 4 December 2026 the bot's `/new` list showed BEER as 🔴 30/100: two minutes old, $1.5K liquidity.
We tapped **Watch**. Three minutes later the bot sent the first alert: liquidity down 70% ($1.5K to $444).
Two more followed as the score fell to 0/100.

<p align="center">
<img src="docs/screenshots/new-list.png" alt="/new list of the newest Solana tokens" width="360">
<img src="docs/screenshots/alert-beer.png" alt="Rug watch alerts for BEER as its liquidity was pulled" width="360">
</p>

## The problem

New Solana tokens launch every minute. Most buyers check a chart and a Telegram group, then buy. The facts that decide whether they can ever sell again (who can mint more, who can freeze wallets, how thin the liquidity is, whether a few wallets own everything) are spread across explorers and dashboards written for experts. This bot puts those facts in one message that someone new to crypto can read.

## What it checks

| Check | Why it matters | Source |
| --- | --- | --- |
| Mint authority | The creator can print new tokens and dilute holders | CoinGecko token info, confirmed onchain |
| Freeze authority | The creator can freeze your wallet's tokens | CoinGecko token info, confirmed onchain |
| Token-2022 extensions | Transfer fees, permanent delegate, default-frozen accounts, transfer hooks | Solana RPC (mint account) |
| Honeypot flag | Buying works but selling may not | CoinGecko token info |
| Liquidity | Thin liquidity means big slippage and easy rug pulls | CoinGecko token + pools |
| Pool age | Most rugs happen in the first days | CoinGecko pools |
| Holder concentration | A few wallets can crash the price | CoinGecko token info (holders) |
| Developer holding | The deployer still holds a large share | CoinGecko token info |
| Price crash and sell pressure | Recent dumps, sells far outnumbering buys | CoinGecko pools |
| Large sells in 24h | Whales exiting | CoinGecko pool trades |
| Volume vs liquidity | Very high ratios suggest bot or wash trading | CoinGecko token |
| Trust score and socials | GeckoTerminal score, verification, website and socials | CoinGecko token info |

Each finding has a severity. The score starts at 100 and loses points per finding. Any critical finding (mint or freeze authority, honeypot, permanent delegate) caps the score at 25. The verdict never says "safe": the best result is "no major red flags", with a disclaimer.

## How CoinGecko API is used

CoinGecko's onchain endpoints are the core of the product. Every report calls:

- `GET /onchain/networks/solana/tokens/{address}/info` for authorities, honeypot flag, holder count and distribution, developer holding, GT score and socials
- `GET /onchain/networks/solana/tokens/{address}` for price, liquidity and 24h volume
- `GET /onchain/networks/solana/tokens/{address}/pools` for pool age, price change and buy/sell counts
- `GET /onchain/networks/solana/pools/{pool}/trades` for large sells in the last 24 hours

The `/new` command and rug watch add:

- `GET /onchain/networks/solana/new_pools` to find the newest tokens, which are then run through the full check above
- The same token endpoints, called again every few minutes for watched tokens, to spot liquidity being pulled

All data shown in the bot is attributed as "Data by CoinGecko API".

## How Solana is used

- Everything the bot analyses is Solana onchain data (network id `solana`).
- The bot also reads the token's **mint account directly from a Solana RPC node** (`getAccountInfo`, `jsonParsed`). This confirms the mint and freeze authority independently of the API and detects Token-2022 extensions that no market API reports in plain terms: transfer fees, permanent delegate, default-frozen accounts and transfer hooks.

## Run it

Requirements: Node.js 20.12 or newer.

```bash
git clone <this repo>
cd solana-token-check
npm install
cp .env.example .env    # then fill in TELEGRAM_BOT_TOKEN and COINGECKO_API_KEY
npm run bot
```

Check a token from the terminal without Telegram:

```bash
npm run check -- DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263
npm run check -- https://pump.fun/coin/<mint> --tr
npm run check -- <mint> --json
```

Run the tests:

```bash
npm test
npm run typecheck
```

### Host it free on Cloudflare Workers

The live bot runs on Cloudflare Workers (free plan): Telegram sends updates to a webhook,
and a cron trigger re-checks watched tokens every 3 minutes. Watches and language choices
are kept in Workers KV. Full steps are in [docs/CLOUDFLARE.md](docs/CLOUDFLARE.md); in short:

```bash
npx wrangler login
npx wrangler kv namespace create BOT_KV   # put the id in wrangler.toml
npm run cf:deploy
npm run cf:secrets                         # uploads keys from .env, never printed
npm run cf:webhook -- https://solana-token-check.<subdomain>.workers.dev
```

### Environment variables

| Name | Required | Description |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | For the bot | Token from [@BotFather](https://t.me/BotFather) |
| `COINGECKO_API_KEY` | Yes | CoinGecko API key |
| `COINGECKO_PLAN` | No | `pro` (paid and hackathon keys, default), `demo` (free Demo key) or `public` (no key, rate limited, for trying it out) |
| `SOLANA_RPC_URL` | No | Defaults to the public mainnet RPC |
| `DEFAULT_LANG` | No | `en` or `tr` |
| `WATCH_INTERVAL_MIN` | No | How often watched tokens are re-checked, in minutes (default 3) |

## Project layout

```
src/
  handlers.ts   Telegram commands, buttons and messages (grammY), shared by both hosts
  bot.ts        Run on your computer or a server (long polling, data in data/)
  worker.ts     Run on Cloudflare Workers (webhook + cron, data in KV)
  store.ts      Small key-value interface used for watches and language choices
  stats.ts      Anonymous usage counts and a log of sent rug alerts (npm run cf:stats)
  cli.ts        Terminal version
  coingecko.ts  CoinGecko onchain API client
  solana.ts     Mint account reader and Token-2022 extension parser
  risk.ts       Pure risk engine: data in, findings and score out
  format.ts     English and Turkish messages
  report.ts     Fetches everything and runs the engine, with a 60s cache
  scan.ts       /new: newest pools from CoinGecko, checked one by one
  watch.ts      Rug watch: snapshots, change detection, saved watch list
scripts/        Cloudflare helpers: upload secrets, copy local data, set the webhook
test/           Unit tests for the engine, parser, mint reader and client
```

## Built during the hackathon

All code in this repository was written from 4 December 2026 onwards.

## Disclaimer

This is an automated check, not financial advice. A clean report does not mean a token is safe.

## License

MIT
