import { config, type CoinGeckoPlan } from "./config.js";

// Thin client for CoinGecko's onchain (GeckoTerminal) endpoints on the Solana network.
// Docs: https://docs.coingecko.com/reference/endpoint-overview  (network id: "solana")

const BASES: Record<CoinGeckoPlan, string> = {
  pro: "https://pro-api.coingecko.com/api/v3/onchain",
  demo: "https://api.coingecko.com/api/v3/onchain",
  // Keyless, heavily rate limited. Only meant for trying the bot before a key arrives.
  public: "https://api.geckoterminal.com/api/v2",
};

export class CoinGeckoError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// ---- Response shapes (only the fields we use) ----

export interface TokenInfo {
  address: string;
  name: string;
  symbol: string;
  image_url?: string | null;
  coingecko_coin_id?: string | null;
  websites?: string[];
  twitter_handle?: string | null;
  telegram_handle?: string | null;
  discord_url?: string | null;
  gt_score?: number | null;
  gt_verified?: boolean;
  holders?: {
    count?: number | null;
    distribution_percentage?: { top_10?: string; "11_20"?: string; "21_40"?: string; rest?: string } | null;
  } | null;
  mint_authority?: string | null; // "yes" | "no"
  freeze_authority?: string | null; // "yes" | "no"
  is_honeypot?: string | boolean | null; // "yes" | "no" | "unknown"
  developer_address?: string | null;
  developer_holding_percentage?: string | null;
}

export interface TokenMarket {
  price_usd?: string | null;
  fdv_usd?: string | null;
  market_cap_usd?: string | null;
  total_reserve_in_usd?: string | null;
  volume_usd?: { h24?: string | null };
}

type Window = "m5" | "m15" | "m30" | "h1" | "h6" | "h24";

export interface Pool {
  address: string;
  name: string;
  pool_created_at?: string | null;
  reserve_in_usd?: string | null;
  price_change_percentage?: Partial<Record<Window, string>>;
  transactions?: Partial<Record<Window, { buys: number; sells: number; buyers?: number; sellers?: number }>>;
  volume_usd?: Partial<Record<Window, string>>;
  dex?: string;
}

export interface Trade {
  block_timestamp: string;
  kind: "buy" | "sell";
  volume_in_usd: string;
  tx_from_address?: string;
  is_anomalous?: boolean;
}

export interface NewPool {
  address: string;
  name: string;
  pool_created_at?: string | null;
  reserve_in_usd?: string | null;
  /** Mint of the pool's base token (the new token, not SOL/USDC). */
  baseMint: string | null;
}

export interface TopHolder {
  address: string;
  label?: string | null;
  percentage?: string | null;
}

// ---- Client ----

export class CoinGeckoClient {
  private base: string;
  private headers: Record<string, string> = { accept: "application/json" };

  constructor(
    plan: CoinGeckoPlan = config.coingeckoPlan,
    apiKey: string = config.coingeckoKey,
    private fetchImpl: typeof fetch = (input, init) => fetch(input, init),
  ) {
    this.base = BASES[plan];
    if (plan === "pro") this.headers["x-cg-pro-api-key"] = apiKey;
    if (plan === "demo") this.headers["x-cg-demo-api-key"] = apiKey;
  }

  private async get<T>(path: string): Promise<T> {
    const res = await this.fetchImpl(this.base + path, { headers: this.headers });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new CoinGeckoError(res.status, `CoinGecko ${res.status} on ${path}: ${body.slice(0, 200)}`);
    }
    return (await res.json()) as T;
  }

  /** Security and community data: mint/freeze authority, honeypot flag, holders, GT score, socials. */
  async tokenInfo(mint: string): Promise<TokenInfo> {
    const r = await this.get<{ data: { attributes: TokenInfo } }>(`/networks/solana/tokens/${mint}/info`);
    return r.data.attributes;
  }

  /** Price, FDV and total liquidity across all pools. */
  async tokenMarket(mint: string): Promise<TokenMarket> {
    const r = await this.get<{ data: { attributes: TokenMarket } }>(`/networks/solana/tokens/${mint}`);
    return r.data.attributes;
  }

  /** Top pools for the token, sorted by liquidity by the API. */
  async tokenPools(mint: string): Promise<Pool[]> {
    const r = await this.get<{
      data: { attributes: Pool; relationships?: { dex?: { data?: { id?: string } } } }[];
    }>(`/networks/solana/tokens/${mint}/pools`);
    return r.data.map((d) => ({ ...d.attributes, dex: d.relationships?.dex?.data?.id }));
  }

  /** Last 24h trades in a pool (up to 300). */
  async poolTrades(pool: string): Promise<Trade[]> {
    const r = await this.get<{ data: { attributes: Trade }[] }>(`/networks/solana/pools/${pool}/trades`);
    return r.data.map((d) => d.attributes);
  }

  /** Pools created most recently on Solana (newest first). */
  async newPools(): Promise<NewPool[]> {
    const r = await this.get<{
      data: { attributes: Omit<NewPool, "baseMint">; relationships?: { base_token?: { data?: { id?: string } } } }[];
    }>(`/networks/solana/new_pools`);
    return r.data.map((d) => {
      const id = d.relationships?.base_token?.data?.id ?? "";
      return {
        address: d.attributes.address,
        name: d.attributes.name,
        pool_created_at: d.attributes.pool_created_at,
        reserve_in_usd: d.attributes.reserve_in_usd,
        baseMint: id.startsWith("solana_") ? id.slice("solana_".length) : null,
      };
    });
  }

  /** Top holders (paid plans only). Returns null when the plan doesn't include it. */
  async topHolders(mint: string, count = 10): Promise<TopHolder[] | null> {
    try {
      const r = await this.get<{ data: { attributes: { holders: TopHolder[] } } }>(
        `/networks/solana/tokens/${mint}/top_holders?holders=${count}`,
      );
      return r.data.attributes.holders ?? null;
    } catch (e) {
      if (e instanceof CoinGeckoError && [401, 403, 404, 429].includes(e.status)) return null;
      throw e;
    }
  }
}
