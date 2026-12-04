import type { Pool, TokenInfo, TokenMarket, Trade } from "../src/coingecko.js";

export const NOW = new Date("2026-12-04T12:20:00Z");

// Trimmed from a real CoinGecko onchain response for BONK (4 Dec 2026).
export const bonkInfo: TokenInfo = {
  address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  name: "Bonk",
  symbol: "Bonk",
  websites: ["https://www.bonkcoin.com"],
  twitter_handle: "bonk_inu",
  gt_score: 59.81,
  gt_verified: true,
  holders: {
    count: 1015129,
    distribution_percentage: { top_10: "40.6784", "11_20": "9.9002", "21_40": "11.7011", rest: "37.7203" },
  },
  mint_authority: "no",
  freeze_authority: "no",
  is_honeypot: "unknown",
  developer_holding_percentage: "0.0",
};

export const bonkMarket: TokenMarket = {
  price_usd: "0.000002004489433",
  total_reserve_in_usd: "1333677.7",
  volume_usd: { h24: "696332.85" },
};

export const bonkPools: Pool[] = [
  {
    address: "31p1hptjhFo6ZD8oBqkfutNXQKGGPyi7YcEAfsyKW777",
    name: "Bonk / USDC",
    pool_created_at: "2023-01-02T01:08:20Z",
    reserve_in_usd: "187605.3",
    price_change_percentage: { h6: "-0.1", h24: "-0.03" },
    transactions: { h6: { buys: 218, sells: 203 }, h24: { buys: 1349, sells: 1250 } },
  },
];

// A made-up rug-pull-shaped token for tests.
export const rugInfo: TokenInfo = {
  address: "RuGzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz",
  name: "Moon Doge",
  symbol: "MDOGE",
  websites: [],
  gt_score: 12,
  holders: { count: 64, distribution_percentage: { top_10: "82.5" } },
  mint_authority: "yes",
  freeze_authority: "no",
  is_honeypot: "unknown",
  developer_holding_percentage: "18",
};

export const rugMarket: TokenMarket = { price_usd: "0.00001", total_reserve_in_usd: "4200", volume_usd: { h24: "150000" } };

export const rugPools: Pool[] = [
  {
    address: "PooLzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz",
    name: "MDOGE / SOL",
    pool_created_at: "2026-12-04T09:20:00Z",
    reserve_in_usd: "4200",
    price_change_percentage: { h6: "-70", h24: "-75" },
    transactions: { h6: { buys: 30, sells: 140 } },
  },
];

export const rugTrades: Trade[] = [1, 2, 3, 4].map((i) => ({
  block_timestamp: `2026-12-04T1${i}:00:00Z`,
  kind: "sell" as const,
  volume_in_usd: "900",
}));
