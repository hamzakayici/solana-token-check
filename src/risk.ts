import type { Pool, TokenInfo, TokenMarket, Trade } from "./coingecko.js";
import type { MintAccount } from "./solana.js";

// Pure risk engine: takes the raw data and returns findings + a 0-100 score.
// No network calls here, so every rule is unit-testable.

export type Severity = "critical" | "high" | "medium" | "low" | "good";

export type FindingId =
  | "mint_authority"
  | "freeze_authority"
  | "honeypot"
  | "permanent_delegate"
  | "transfer_fee"
  | "default_frozen"
  | "transfer_hook"
  | "low_liquidity"
  | "new_pool"
  | "top10_concentration"
  | "few_holders"
  | "dev_holding"
  | "sell_pressure"
  | "price_crash"
  | "whale_sells"
  | "wash_volume"
  | "low_gt_score"
  | "no_socials"
  | "authorities_revoked"
  | "deep_liquidity"
  | "established"
  | "verified";

export interface Finding {
  id: FindingId;
  severity: Severity;
  /** Numbers the message templates need, e.g. { usd: 4200 }. */
  params: Record<string, number | string>;
}

export interface RiskInput {
  info: TokenInfo | null;
  market: TokenMarket | null;
  pools: Pool[];
  /** Trades from the largest pool, last 24h. */
  trades: Trade[];
  mint: MintAccount | null;
  now?: Date;
}

export type Verdict = "high" | "caution" | "lower";

export interface RiskReport {
  score: number;
  verdict: Verdict;
  findings: Finding[];
  facts: {
    liquidityUsd: number | null;
    oldestPoolAgeHours: number | null;
    holders: number | null;
    top10Pct: number | null;
    priceUsd: number | null;
    priceChange24h: number | null;
    volume24hUsd: number | null;
    poolCount: number;
  };
}

const PENALTY: Record<Severity, number> = { critical: 45, high: 25, medium: 10, low: 4, good: 0 };

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export function assess(input: RiskInput): RiskReport {
  const { info, market, pools, trades, mint } = input;
  const now = input.now ?? new Date();
  const f: Finding[] = [];

  // ---------- Contract-level powers (CoinGecko info, confirmed onchain when available) ----------
  const mintAuth = mint ? mint.mintAuthority !== null : info?.mint_authority === "yes";
  const freezeAuth = mint ? mint.freezeAuthority !== null : info?.freeze_authority === "yes";
  if (mintAuth) f.push({ id: "mint_authority", severity: "critical", params: {} });
  if (freezeAuth) f.push({ id: "freeze_authority", severity: "critical", params: {} });
  if (!mintAuth && !freezeAuth && (mint || info?.mint_authority === "no")) {
    f.push({ id: "authorities_revoked", severity: "good", params: {} });
  }

  const honeypot = info?.is_honeypot;
  if (honeypot === "yes" || honeypot === true) f.push({ id: "honeypot", severity: "critical", params: {} });

  if (mint?.permanentDelegate) f.push({ id: "permanent_delegate", severity: "critical", params: {} });
  if (mint?.defaultAccountStateFrozen) f.push({ id: "default_frozen", severity: "high", params: {} });
  if (mint?.transferFeeBps && mint.transferFeeBps > 0) {
    const pct = mint.transferFeeBps / 100;
    f.push({ id: "transfer_fee", severity: pct >= 5 ? "high" : "medium", params: { pct } });
  }
  if (mint?.extensions.includes("transferHook")) f.push({ id: "transfer_hook", severity: "medium", params: {} });

  // ---------- Liquidity and age ----------
  const liquidity =
    num(market?.total_reserve_in_usd) ??
    (pools.length ? pools.reduce((s, p) => s + (num(p.reserve_in_usd) ?? 0), 0) : null);
  if (liquidity !== null) {
    if (liquidity < 10_000) f.push({ id: "low_liquidity", severity: "high", params: { usd: liquidity } });
    else if (liquidity < 50_000) f.push({ id: "low_liquidity", severity: "medium", params: { usd: liquidity } });
    else if (liquidity >= 1_000_000) f.push({ id: "deep_liquidity", severity: "good", params: { usd: liquidity } });
  }

  const created = pools
    .map((p) => (p.pool_created_at ? Date.parse(p.pool_created_at) : NaN))
    .filter((t) => Number.isFinite(t));
  const oldestAgeH = created.length ? (now.getTime() - Math.min(...created)) / 3_600_000 : null;
  if (oldestAgeH !== null) {
    if (oldestAgeH < 24) f.push({ id: "new_pool", severity: "high", params: { hours: oldestAgeH } });
    else if (oldestAgeH < 24 * 7) f.push({ id: "new_pool", severity: "medium", params: { hours: oldestAgeH } });
    else if (oldestAgeH > 24 * 180) f.push({ id: "established", severity: "good", params: { days: oldestAgeH / 24 } });
  }

  // ---------- Holders ----------
  const top10 = num(info?.holders?.distribution_percentage?.top_10);
  if (top10 !== null) {
    if (top10 >= 50) f.push({ id: "top10_concentration", severity: "high", params: { pct: top10 } });
    else if (top10 >= 30) f.push({ id: "top10_concentration", severity: "medium", params: { pct: top10 } });
  }
  const holders = num(info?.holders?.count);
  if (holders !== null) {
    if (holders < 100) f.push({ id: "few_holders", severity: "high", params: { count: holders } });
    else if (holders < 1000) f.push({ id: "few_holders", severity: "medium", params: { count: holders } });
  }
  const dev = num(info?.developer_holding_percentage);
  if (dev !== null) {
    if (dev >= 10) f.push({ id: "dev_holding", severity: "high", params: { pct: dev } });
    else if (dev >= 5) f.push({ id: "dev_holding", severity: "medium", params: { pct: dev } });
  }

  // ---------- Recent trading in the main pool ----------
  const main = pools[0];
  const priceChange24h = num(main?.price_change_percentage?.h24);
  const priceChange6h = num(main?.price_change_percentage?.h6);
  if (priceChange24h !== null && priceChange24h <= -50) {
    f.push({ id: "price_crash", severity: "high", params: { pct: priceChange24h, window: "24h" } });
  } else if (priceChange6h !== null && priceChange6h <= -30) {
    f.push({ id: "price_crash", severity: "medium", params: { pct: priceChange6h, window: "6h" } });
  }

  const tx6 = main?.transactions?.h6;
  if (tx6 && tx6.sells >= 20 && tx6.sells >= tx6.buys * 2) {
    f.push({ id: "sell_pressure", severity: "medium", params: { sells: tx6.sells, buys: tx6.buys } });
  }

  if (liquidity && liquidity > 0 && trades.length) {
    const bigSellUsd = Math.max(liquidity * 0.02, 500);
    const dayAgo = now.getTime() - 24 * 3_600_000;
    const big = trades.filter(
      (t) =>
        t.kind === "sell" &&
        !t.is_anomalous &&
        Date.parse(t.block_timestamp) >= dayAgo &&
        (num(t.volume_in_usd) ?? 0) >= bigSellUsd,
    );
    if (big.length >= 3) {
      const total = big.reduce((s, t) => s + (num(t.volume_in_usd) ?? 0), 0);
      f.push({
        id: "whale_sells",
        severity: total >= liquidity * 0.2 ? "high" : "medium",
        params: { count: big.length, usd: total },
      });
    }
  }

  const vol24 = num(market?.volume_usd?.h24);
  if (vol24 !== null && liquidity && liquidity > 0 && vol24 / liquidity > 20) {
    f.push({ id: "wash_volume", severity: "medium", params: { ratio: vol24 / liquidity } });
  }

  // ---------- Reputation ----------
  const gt = num(info?.gt_score);
  if (gt !== null && gt < 30) f.push({ id: "low_gt_score", severity: "medium", params: { score: gt } });
  if (info?.gt_verified) f.push({ id: "verified", severity: "good", params: {} });
  const hasSocials =
    (info?.websites?.length ?? 0) > 0 || !!info?.twitter_handle || !!info?.telegram_handle || !!info?.discord_url;
  // No website or socials matters much more for a brand-new token than for an old one.
  const young = oldestAgeH !== null && oldestAgeH < 24 * 7;
  if (info && !hasSocials) f.push({ id: "no_socials", severity: young ? "medium" : "low", params: {} });

  // ---------- Score ----------
  let score = 100;
  for (const x of f) score -= PENALTY[x.severity];
  score = Math.max(0, Math.min(100, Math.round(score)));
  const hasCritical = f.some((x) => x.severity === "critical");
  if (hasCritical) score = Math.min(score, 25);
  // Most rugs happen in the first hours, so very young tokens can never look safe.
  if (oldestAgeH !== null && oldestAgeH < 1) score = Math.min(score, 45);
  else if (oldestAgeH !== null && oldestAgeH < 24) score = Math.min(score, 60);

  const verdict: Verdict = hasCritical || score < 50 ? "high" : score < 75 ? "caution" : "lower";

  const order: Severity[] = ["critical", "high", "medium", "low", "good"];
  f.sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity));

  return {
    score,
    verdict,
    findings: f,
    facts: {
      liquidityUsd: liquidity,
      oldestPoolAgeHours: oldestAgeH,
      holders,
      top10Pct: top10,
      priceUsd: num(market?.price_usd),
      priceChange24h,
      volume24hUsd: vol24,
      poolCount: pools.length,
    },
  };
}
