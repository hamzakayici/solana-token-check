// Cloudflare Workers version: Telegram webhook + a cron trigger for rug watch.
// Deploy with `npm run cf:deploy`; see docs/CLOUDFLARE.md.
import { webhookCallback, type Bot } from "grammy";
import { applyEnv, config } from "./config.js";
import { LangPrefs, createBot, watchTick } from "./handlers.js";
import type { KeyValue } from "./store.js";
import { Stats } from "./stats.js";
import { WatchStore } from "./watch.js";

interface Env {
  BOT_KV: KeyValue;
  TELEGRAM_BOT_TOKEN: string;
  COINGECKO_API_KEY: string;
  /** Random string Telegram sends back in a header, so only Telegram can call the webhook. */
  WEBHOOK_SECRET: string;
  COINGECKO_PLAN?: string;
  SOLANA_RPC_URL?: string;
  DEFAULT_LANG?: string;
  [key: string]: unknown;
}

const WATCH_INTERVAL_MIN = 3; // matches the cron in wrangler.toml
// Free Workers allow 50 outgoing requests per run; one token check uses about 5.
const MAX_TOKENS_PER_TICK = 8;

// Bot info from getMe, kept for the life of the isolate so each update skips that call.
let botInfo: Bot["botInfo"] | undefined;

async function makeBot(env: Env) {
  applyEnv(env as unknown as Record<string, string | undefined>);
  const [watches, langs, stats] = await Promise.all([
    WatchStore.load(env.BOT_KV),
    LangPrefs.load(env.BOT_KV),
    Stats.load(env.BOT_KV),
  ]);
  const bot = createBot({ token: config.telegramToken, watches, langs, stats, watchIntervalMin: WATCH_INTERVAL_MIN, botInfo });
  if (!botInfo) {
    await bot.init();
    botInfo = bot.botInfo;
  }
  return { bot, watches, stats };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/") {
      return new Response("Solana Token Check bot is running. Data by CoinGecko API.\nhttps://t.me/solana_tokencheck_bot\n");
    }
    if (request.method !== "POST" || url.pathname !== "/telegram") return new Response("Not found", { status: 404 });
    const { bot } = await makeBot(env);
    return webhookCallback(bot, "cloudflare-mod", "return", 55_000, env.WEBHOOK_SECRET)(request);
  },

  async scheduled(controller: { scheduledTime: number }, env: Env): Promise<void> {
    const { bot, watches, stats } = await makeBot(env);
    const tick = Math.floor(controller.scheduledTime / (WATCH_INTERVAL_MIN * 60_000));
    await watchTick(bot.api, watches, { maxTokens: MAX_TOKENS_PER_TICK, offset: tick * MAX_TOKENS_PER_TICK, stats });
  },
};
