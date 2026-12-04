import { describe, expect, it } from "vitest";
import { CoinGeckoClient } from "../src/coingecko.js";
import { formatAlert, formatNewList, toPlainText } from "../src/format.js";
import type { TokenReport } from "../src/report.js";
import { assess } from "../src/risk.js";
import { scanNewTokens } from "../src/scan.js";
import { WatchStore, diffSnapshots, runWatchCycle, snapshotOf, type Snapshot, type Watch } from "../src/watch.js";
import { NOW, bonkInfo, bonkMarket, bonkPools } from "./fixtures.js";

const snap = (o: Partial<Snapshot> = {}): Snapshot => ({
  score: 71,
  verdict: "caution",
  liquidityUsd: 80_000,
  criticalIds: [],
  ...o,
});

function report(liquidityUsd: string, mint = bonkInfo.address): TokenReport {
  const market = { ...bonkMarket, total_reserve_in_usd: liquidityUsd };
  return {
    mint,
    name: "Bonk",
    symbol: "bonk",
    imageUrl: null,
    mainPool: bonkPools[0]!.address,
    risk: assess({ info: bonkInfo, market, pools: bonkPools, trades: [], mint: null, now: NOW }),
    sources: { coingecko: true, onchainMint: false },
    generatedAt: NOW,
  };
}

const watch = (last: Snapshot, chatId = 1): Watch => ({
  chatId,
  mint: bonkInfo.address,
  symbol: "BONK",
  lang: "en",
  since: NOW.toISOString(),
  last,
});

describe("diffSnapshots", () => {
  it("is quiet when nothing got worse", () => {
    expect(diffSnapshots(snap(), snap({ liquidityUsd: 60_000, score: 65 }))).toEqual([]);
  });

  it("catches a pulled pool, like a real rug pull", () => {
    const r = diffSnapshots(snap(), snap({ liquidityUsd: 0.0009, score: 30, verdict: "high" }));
    expect(r.map((x) => x.id)).toEqual(["liquidity_drop", "verdict_worse"]);
  });

  it("flags new critical powers and big score drops", () => {
    const r = diffSnapshots(snap({ score: 90, verdict: "lower" }), snap({ score: 75, verdict: "lower", criticalIds: ["mint_authority"] }));
    expect(r.map((x) => x.id)).toEqual(["new_critical", "score_drop"]);
  });
});

describe("WatchStore and runWatchCycle", () => {
  it("limits duplicates and alerts once per change", async () => {
    const store = new WatchStore(null);
    expect(store.add(watch(snapshotOf(report("1360000"))))).toBe("added");
    expect(store.add(watch(snapshotOf(report("1360000"))))).toBe("exists");
    expect(store.add(watch(snapshotOf(report("1360000")), 2))).toBe("added");

    let builds = 0;
    const sent: string[] = [];
    const build = async () => {
      builds++;
      return report("5000");
    };
    const notify = async (w: Watch, r: TokenReport, reasons: Parameters<typeof formatAlert>[2]) => {
      sent.push(toPlainText(formatAlert(w, r, reasons, w.lang)));
    };

    const first = await runWatchCycle(store, build, notify);
    expect(builds).toBe(1); // one fetch per token, shared by both chats
    expect(first.alerts).toBe(2);
    expect(sent[0]).toContain("RUG WATCH ALERT");
    expect(sent[0]).toContain("Liquidity fell from $1.36M to $5.0K");

    const second = await runWatchCycle(store, build, notify);
    expect(second.alerts).toBe(0); // same state, no repeat alert

    expect(store.remove(1, bonkInfo.address)).toBe(true);
    expect(store.forChat(1)).toEqual([]);
  });

  it("expires old watches", () => {
    const store = new WatchStore(null);
    store.add({ ...watch(snap()), since: "2026-11-01T00:00:00Z" });
    expect(store.expire(NOW)).toHaveLength(1);
    expect(store.all()).toEqual([]);
  });
});

describe("scanNewTokens", () => {
  it("reads base mints from /new_pools, skips quote tokens and duplicates", async () => {
    const urls: string[] = [];
    const pool = (addr: string, base: string) => ({
      attributes: { address: addr, name: "X / SOL", pool_created_at: NOW.toISOString(), reserve_in_usd: "1500" },
      relationships: { base_token: { data: { id: `solana_${base}` } } },
    });
    const fetchImpl = (async (url: string) => {
      urls.push(url);
      return new Response(
        JSON.stringify({
          data: [
            pool("P1", "So11111111111111111111111111111111111111112"),
            pool("P2", bonkInfo.address),
            pool("P3", bonkInfo.address),
          ],
        }),
      );
    }) as unknown as typeof fetch;
    const client = new CoinGeckoClient("pro", "KEY", fetchImpl);
    const built: string[] = [];
    const reports = await scanNewTokens({
      client,
      build: async (m) => {
        built.push(m);
        return report("1500", m);
      },
    });
    expect(urls[0]).toBe("https://pro-api.coingecko.com/api/v3/onchain/networks/solana/new_pools");
    expect(built).toEqual([bonkInfo.address]);
    const text = toPlainText(formatNewList(reports, "tr"));
    expect(text).toContain("En yeni Solana tokenları");
    expect(text).toContain("BONK");
  });
});
