// Node version: long polling. Run with `npm run bot` (or `npm start`).
import "./env.js";
import { config } from "./config.js";
import { COMMANDS, LangPrefs, createBot, watchTick } from "./handlers.js";
import { FileKV } from "./store-file.js";
import { Stats } from "./stats.js";
import { WatchStore } from "./watch.js";

if (!config.telegramToken) {
  console.error("TELEGRAM_BOT_TOKEN is missing. Copy .env.example to .env and fill it in.");
  process.exit(1);
}
if (config.coingeckoPlan !== "public" && !config.coingeckoKey) {
  console.error("COINGECKO_API_KEY is missing. Add it to .env, or set COINGECKO_PLAN=public to try without a key.");
  process.exit(1);
}

const WATCH_INTERVAL_MIN = Math.max(1, Number(process.env.WATCH_INTERVAL_MIN) || 3);
const kv = new FileKV("data");
const watches = await WatchStore.load(kv);
const langs = await LangPrefs.load(kv);
const stats = await Stats.load(kv);
const bot = createBot({ token: config.telegramToken, watches, langs, stats, watchIntervalMin: WATCH_INTERVAL_MIN });

await bot.api.setMyCommands(COMMANDS);

let ticking = false;
setInterval(() => {
  if (ticking) return;
  ticking = true;
  watchTick(bot.api, watches, { stats })
    .catch((e) => console.error("watch:", e))
    .finally(() => (ticking = false));
}, WATCH_INTERVAL_MIN * 60_000);

console.log(`Bot is running (CoinGecko plan: ${config.coingeckoPlan}). Press Ctrl+C to stop.`);
bot.start();
