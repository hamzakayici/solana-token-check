# Long Tail hackathon submission

**Project name:** Solana Token Check

**Track:** Consumer Apps

**Team (X):** @hamzakayc

**GitHub:** https://github.com/hamzakayici/solana-token-check

**Try it:** https://t.me/solana_tokencheck_bot

**Demo video (1:33):** https://youtu.be/K-3HI0X4g6o

## One-liner

A Telegram bot that tells you in plain language, before you buy, whether a Solana long-tail token looks like a rug, and keeps watching it for you afterwards.

## What it does

- Paste a token address or a link (pump.fun, GeckoTerminal, DexScreener, Birdeye, Solscan, Jupiter). The bot returns a 0-100 risk score and a short explanation in English or Turkish.
- `/new` checks the newest Solana tokens as they launch.
- **Watch** re-checks a token every 3 minutes for 7 days and alerts you when liquidity is pulled, the score drops or a new critical risk appears.

## Role of the CoinGecko API

CoinGecko's onchain API is the main data source:

- `/onchain/networks/solana/tokens/{mint}/info`: mint/freeze authority, honeypot flag, holder distribution, GT score, socials
- `/onchain/networks/solana/tokens/{mint}` and `/tokens/{mint}/pools`: price, liquidity, pool age, volume, buy/sell counts
- `/onchain/networks/solana/pools/{pool}/trades`: large sells and sell pressure in the last 24h
- `/onchain/networks/solana/tokens/{mint}/top_holders`: holder concentration
- `/onchain/networks/solana/new_pools`: feed for `/new`

Every report shows "Data by CoinGecko API".

## How it uses Solana

Besides CoinGecko data, the bot reads each token's mint account directly from a Solana RPC node (`getAccountInfo`, jsonParsed). This double-checks mint and freeze authority and detects Token-2022 traps that can hurt buyers: transfer fees, permanent delegate and default-frozen accounts.

## Caught live

On 4 Dec 2026, `/new` listed BEER at 30/100 (2 minutes old, $1.5K liquidity). After tapping Watch, the bot alerted within 3 minutes that liquidity had dropped 70% ($1.5K to $444), then twice more as the score fell to 0/100. Screenshots: docs/screenshots/new-list.png and alert-beer.png in the repo.

## Example

Openai Goblin (AILEDGER) launched with $80K liquidity. 16 minutes later its liquidity was $0.0009. The bot scores any token younger than an hour at 45/100 or lower (high risk), and a watch on it alerts the user as soon as liquidity drops by half.

## Hosting

The bot runs 24/7 on Cloudflare Workers (free plan): a Telegram webhook plus a cron trigger for the rug watch, with watches stored in Workers KV. See [CLOUDFLARE.md](CLOUDFLARE.md).
