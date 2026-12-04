import { describe, expect, it } from "vitest";
import { extractMint } from "../src/parse.js";

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";

describe("extractMint", () => {
  it.each([
    [BONK],
    [`  ${BONK}  `],
    [`https://pump.fun/coin/${BONK}`],
    [`https://www.geckoterminal.com/solana/tokens/${BONK}`],
    [`https://solscan.io/token/${BONK}`],
    [`https://jup.ag/swap/So11111111111111111111111111111111111111112-${BONK}`],
    [`is this safe? ${BONK}`],
  ])("finds the mint in %s", (input) => {
    expect(extractMint(input)).toBe(BONK);
  });

  it("returns null when there is no address", () => {
    expect(extractMint("hello")).toBeNull();
  });
});
