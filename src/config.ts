export type CoinGeckoPlan = "pro" | "demo" | "public";
export type Lang = "en" | "tr";

type Env = Record<string, string | undefined>;

function plan(env: Env): CoinGeckoPlan {
  const raw = (env.COINGECKO_PLAN ?? "").toLowerCase();
  if (raw === "pro" || raw === "demo" || raw === "public") return raw;
  return env.COINGECKO_API_KEY ? "pro" : "public";
}

function fromEnv(env: Env) {
  return {
    telegramToken: env.TELEGRAM_BOT_TOKEN ?? "",
    coingeckoKey: env.COINGECKO_API_KEY ?? "",
    coingeckoPlan: plan(env),
    solanaRpcUrl: env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com",
    defaultLang: (env.DEFAULT_LANG === "tr" ? "tr" : "en") as Lang,
    botUsername: env.BOT_USERNAME || "solana_tokencheck_bot",
  };
}

// Node: read from process.env (src/env.ts loads .env first).
// Cloudflare Workers: the worker calls applyEnv(env) with its bindings on every request.
export const config = fromEnv((globalThis as { process?: { env?: Env } }).process?.env ?? {});

export function applyEnv(env: Env) {
  Object.assign(config, fromEnv(env));
}
