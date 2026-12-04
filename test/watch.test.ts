import { describe, expect, it } from "vitest";
import { CoinGeckoClient } from "../src/coingecko.js";
import { formatAlert, formatNewList, toPlainText } from "../src/format.js";
import type { TokenReport } from "../src/report.js";
import { assess } from "../src/risk.js";
import { scanNewTokens } from "../src/scan.js";
import { MemoryKV } from "../src/store.js";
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
    const store = await WatchStore.load(null);
    expect(await store.add(watch(snapshotOf(report("1360000"))))).toBe("added");
    expect(await store.add(watch(snapshotOf(report("1360000"))))).toBe("exists");
    expect(await store.add(watch(snapshotOf(report("1360000")), 2))).toBe("added");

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

    expect(await store.remove(1, bonkInfo.address)).toBe(true);
    expect(store.forChat(1)).toEqual([]);
  });

  it("expires old watches", async () => {
    const store = await WatchStore.load(null);
    await store.add({ ...watch(snap()), since: "2026-11-01T00:00:00Z" });
    expect(await store.expire(NOW)).toHaveLength(1);
    expect(store.all()).toEqual([]);
  });
});

describe("WatchStore persistence", () => {
  it("survives a restart through the key-value store and writes only on change", async () => {
    const kv = new MemoryKV();
    let writes = 0;
    const counting = { get: (k: string) => kv.get(k), put: async (k: string, v: string) => { writes++; await kv.put(k, v); } };
    const a = await WatchStore.load(counting);
    await a.add(watch(snapshotOf(report("1360000"))));
    expect(writes).toBe(1);

    // Same state on every pass: no alert, no write.
    await runWatchCycle(a, async () => report("1360000"), async () => {});
    expect(writes).toBe(1);

    const b = await WatchStore.load(counting);
    expect(b.forChat(1)).toHaveLength(1);
  });

  it("checks at most maxTokens per pass and rotates through the rest", async () => {
    const store = await WatchStore.load(null);
    for (const m of ["A", "B", "C"]) await store.add({ ...watch(snap()), mint: m });
    const seen: string[] = [];
    const build = async (m: string) => {
      seen.push(m);
      return report("80000", m);
    };
    await runWatchCycle(store, build, async () => {}, { maxTokens: 2, offset: 0 });
    await runWatchCycle(store, build, async () => {}, { maxTokens: 2, offset: 2 });
    expect(seen).toEqual(["A", "B", "C", "A"]);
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
