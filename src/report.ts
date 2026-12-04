import { CoinGeckoClient, CoinGeckoError, type TokenInfo } from "./coingecko.js";
import { assess, type RiskReport } from "./risk.js";
import { fetchMintAccount, type MintAccount } from "./solana.js";

export interface TokenReport {
  mint: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  mainPool: string | null;
  risk: RiskReport;
  /** Where each part of the data came from, shown in the CLI's --verbose output. */
  sources: { coingecko: boolean; onchainMint: boolean };
  generatedAt: Date;
}

export class TokenNotFoundError extends Error {}

const cache = new Map<string, { at: number; report: TokenReport }>();
const CACHE_MS = 60_000;

export async function buildReport(
  mint: string,
  opts: { client?: CoinGeckoClient; fresh?: boolean } = {},
): Promise<TokenReport> {
  const hit = cache.get(mint);
  if (!opts.fresh && hit && Date.now() - hit.at < CACHE_MS) return hit.report;

  const cg = opts.client ?? new CoinGeckoClient();

  // Token info is the core call: if CoinGecko doesn't know the token, stop here.
  let info: TokenInfo;
  try {
    info = await cg.tokenInfo(mint);
  } catch (e) {
    if (e instanceof CoinGeckoError && e.status === 404) throw new TokenNotFoundError(mint);
    throw e;
  }

  const [market, pools, mintAcc] = await Promise.all([
    cg.tokenMarket(mint).catch(() => null),
    cg.tokenPools(mint).catch(() => []),
    fetchMintAccount(mint).catch((): MintAccount | null => null),
  ]);

  const mainPool = pools[0]?.address ?? null;
  const trades = mainPool ? await cg.poolTrades(mainPool).catch(() => []) : [];

  const risk = assess({ info, market, pools, trades, mint: mintAcc });
  const report: TokenReport = {
    mint,
    name: info.name,
    symbol: info.symbol,
    imageUrl: info.image_url ?? null,
    mainPool,
    risk,
    sources: { coingecko: true, onchainMint: mintAcc !== null },
    generatedAt: new Date(),
  };
  cache.set(mint, { at: Date.now(), report });
  return report;
}
