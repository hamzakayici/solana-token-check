// Uploads the bot's secrets from your local .env to Cloudflare, without printing them.
// Run: npm run cf:secrets
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";

if (!existsSync(".env")) {
  console.error("No .env file here. Copy .env.example to .env and fill in your keys first.");
  process.exit(1);
}
process.loadEnvFile(".env");

const missing = ["TELEGRAM_BOT_TOKEN", "COINGECKO_API_KEY"].filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing in .env: ${missing.join(", ")}`);
  process.exit(1);
}

// The webhook secret only needs to match between Cloudflare and Telegram, so make one once and keep it in .env.
if (!process.env.WEBHOOK_SECRET) {
  process.env.WEBHOOK_SECRET = randomBytes(24).toString("hex");
  appendFileSync(".env", `\nWEBHOOK_SECRET=${process.env.WEBHOOK_SECRET}\n`);
  console.log("Generated WEBHOOK_SECRET and saved it to .env.");
}

const secrets = {
  TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
  COINGECKO_API_KEY: process.env.COINGECKO_API_KEY,
  WEBHOOK_SECRET: process.env.WEBHOOK_SECRET,
};

const res = spawnSync("npx", ["wrangler", "secret", "bulk"], {
  input: JSON.stringify(secrets),
  stdio: ["pipe", "inherit", "inherit"],
});
process.exit(res.status ?? 1);
