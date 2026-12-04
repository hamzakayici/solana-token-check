// Points Telegram at the Cloudflare Worker and registers the command menu.
// Run: npm run cf:webhook -- https://solana-token-check.<your-subdomain>.workers.dev
// Stop any polling copy of the bot (npm start) first: only one copy can receive updates.
import { existsSync } from "node:fs";
import { Api } from "grammy";
import { COMMANDS } from "../src/handlers.js";

if (existsSync(".env")) process.loadEnvFile(".env");
const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.WEBHOOK_SECRET;
const base = (process.argv[2] || process.env.WORKER_URL || "").replace(/\/+$/, "");

if (!token || !secret) {
  console.error("TELEGRAM_BOT_TOKEN and WEBHOOK_SECRET must be in .env (run npm run cf:secrets first).");
  process.exit(1);
}
if (!base.startsWith("https://")) {
  console.error("Pass the Worker URL, e.g. npm run cf:webhook -- https://solana-token-check.example.workers.dev");
  process.exit(1);
}

const api = new Api(token);
await api.setWebhook(`${base}/telegram`, {
  secret_token: secret,
  drop_pending_updates: false,
  allowed_updates: ["message", "callback_query", "my_chat_member"],
});
await api.setMyCommands(COMMANDS);
const info = await api.getWebhookInfo();
console.log(`Webhook set: ${info.url}`);
console.log(`Pending updates: ${info.pending_update_count}${info.last_error_message ? `, last error: ${info.last_error_message}` : ""}`);
