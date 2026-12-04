import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");

export type CoinGeckoPlan = "pro" | "demo" | "public";
export type Lang = "en" | "tr";

function plan(): CoinGeckoPlan {
  const raw = (process.env.COINGECKO_PLAN ?? "").toLowerCase();
  if (raw === "pro" || raw === "demo" || raw === "public") return raw;
  return process.env.COINGECKO_API_KEY ? "pro" : "public";
}

export const config = {
  telegramToken: process.env.TELEGRAM_BOT_TOKEN ?? "",
  coingeckoKey: process.env.COINGECKO_API_KEY ?? "",
  coingeckoPlan: plan(),
  solanaRpcUrl: process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com",
  defaultLang: (process.env.DEFAULT_LANG === "tr" ? "tr" : "en") as Lang,
};
