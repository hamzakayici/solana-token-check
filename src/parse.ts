// Finds a Solana token (mint) address in whatever the user pastes:
// a bare address, or a link from pump.fun, GeckoTerminal, CoinGecko, DexScreener,
// Birdeye, Solscan, Jupiter, Raydium and similar sites.

const BASE58 = /[1-9A-HJ-NP-Za-km-z]{32,44}/g;

// Well-known mints that appear in URLs as the *other* side of a pair.
const QUOTE_MINTS = new Set([
  "So11111111111111111111111111111111111111112", // wrapped SOL
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BJLeYdt", // USDT
]);

export function isLikelySolanaAddress(s: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
}

export function extractMint(input: string): string | null {
  const text = input.trim();
  const candidates = text.match(BASE58) ?? [];
  if (candidates.length === 0) return null;
  // Prefer an address that is not a common quote token (e.g. jup.ag/swap/SOL-<mint>).
  const nonQuote = candidates.find((c) => !QUOTE_MINTS.has(c));
  return nonQuote ?? candidates[0] ?? null;
}

export function isQuoteMint(mint: string): boolean {
  return QUOTE_MINTS.has(mint);
}
