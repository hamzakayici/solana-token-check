import { CoinGeckoClient } from "./coingecko.js";
import { isQuoteMint } from "./parse.js";
import { buildReport, type TokenReport } from "./report.js";

/**
 * Checks the newest Solana tokens: takes CoinGecko's /new_pools feed, keeps one pool per
 * token, skips SOL/USDC/USDT, and runs the full risk check on the first `limit` tokens.
 */
export async function scanNewTokens(
  opts: { client?: CoinGeckoClient; limit?: number; build?: (mint: string) => Promise<TokenReport> } = {},
): Promise<TokenReport[]> {
  const cg = opts.client ?? new CoinGeckoClient();
  const limit = opts.limit ?? 5;
  const build = opts.build ?? ((mint: string) => buildReport(mint, { client: cg }));

  const pools = await cg.newPools();
  const mints: string[] = [];
  for (const p of pools) {
    if (!p.baseMint || isQuoteMint(p.baseMint) || mints.includes(p.baseMint)) continue;
    mints.push(p.baseMint);
    if (mints.length >= limit) break;
  }

  const reports: TokenReport[] = [];
  for (const mint of mints) {
    // One at a time keeps us well inside the API rate limit.
    const r = await build(mint).catch(() => null);
    if (r) reports.push(r);
  }
  return reports;
}
