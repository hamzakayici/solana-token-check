import { describe, expect, it } from "vitest";
import { assess } from "../src/risk.js";
import { NOW, bonkInfo, bonkMarket, bonkPools, rugInfo, rugMarket, rugPools, rugTrades } from "./fixtures.js";
import type { MintAccount } from "../src/solana.js";

const ids = (r: ReturnType<typeof assess>) => r.findings.map((f) => f.id);

describe("assess", () => {
  it("rates an established token with revoked authorities as lower risk", () => {
    const r = assess({ info: bonkInfo, market: bonkMarket, pools: bonkPools, trades: [], mint: null, now: NOW });
    expect(r.verdict).toBe("lower");
    expect(ids(r)).toContain("authorities_revoked");
    expect(ids(r)).toContain("deep_liquidity");
    expect(ids(r)).toContain("top10_concentration"); // 40.7% -> medium
    expect(r.score).toBeGreaterThanOrEqual(75);
  });

  it("flags a rug-pull-shaped token as high risk with the right reasons", () => {
    const r = assess({ info: rugInfo, market: rugMarket, pools: rugPools, trades: rugTrades, mint: null, now: NOW });
    expect(r.verdict).toBe("high");
    expect(r.score).toBeLessThanOrEqual(25);
    for (const id of ["mint_authority", "low_liquidity", "new_pool", "top10_concentration", "few_holders", "dev_holding", "price_crash", "sell_pressure", "whale_sells", "wash_volume", "low_gt_score", "no_socials"]) {
      expect(ids(r)).toContain(id);
    }
    expect(r.findings[0]!.severity).toBe("critical");
  });

  it("trusts the onchain mint account over the API flags", () => {
    const mint: MintAccount = {
      program: "spl-token-2022",
      mintAuthority: null,
      freezeAuthority: "Frz111111111111111111111111111111111111111",
      supply: "1",
      decimals: 6,
      extensions: ["transferFeeConfig", "permanentDelegate"],
      transferFeeBps: 1000,
      permanentDelegate: "Dlg111111111111111111111111111111111111111",
      defaultAccountStateFrozen: false,
    };
    const r = assess({ info: bonkInfo, market: bonkMarket, pools: bonkPools, trades: [], mint, now: NOW });
    expect(ids(r)).toContain("freeze_authority");
    expect(ids(r)).not.toContain("mint_authority");
    expect(ids(r)).toContain("permanent_delegate");
    expect(r.findings.find((f) => f.id === "transfer_fee")).toMatchObject({ severity: "high", params: { pct: 10 } });
    expect(r.verdict).toBe("high");
  });

  it("works with missing data", () => {
    const r = assess({ info: null, market: null, pools: [], trades: [], mint: null, now: NOW });
    expect(r.score).toBe(100);
    expect(r.findings).toEqual([]);
  });

  it("never lets a minutes-old token look safe, even with good liquidity", () => {
    const young = (minutes: number) =>
      bonkPools.map((p) => ({ ...p, pool_created_at: new Date(NOW.getTime() - minutes * 60_000).toISOString() }));
    const oneMinute = assess({ info: bonkInfo, market: bonkMarket, pools: young(1), trades: [], mint: null, now: NOW });
    expect(oneMinute.verdict).toBe("high");
    expect(oneMinute.score).toBeLessThanOrEqual(45);
    const fewHours = assess({ info: bonkInfo, market: bonkMarket, pools: young(180), trades: [], mint: null, now: NOW });
    expect(fewHours.verdict).toBe("caution");
    expect(fewHours.score).toBeLessThanOrEqual(60);
  });
});
