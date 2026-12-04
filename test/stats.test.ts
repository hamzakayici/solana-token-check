import { describe, expect, it } from "vitest";
import { usd } from "../src/format.js";
import { deepLink, shareUrl } from "../src/handlers.js";
import { DAILY_WRITE_BUDGET, Stats, alertEntry, hashChat, type AlertLogEntry, type StatsData } from "../src/stats.js";
import { MemoryKV, type KeyValue } from "../src/store.js";
import type { Watch } from "../src/watch.js";

class CountingKV extends MemoryKV {
  writes = 0;
  override async put(key: string, value: string) {
    this.writes++;
    await super.put(key, value);
  }
}

const NOW = new Date("2026-12-04T14:00:00Z");
const read = async <T>(kv: KeyValue, key: string) => JSON.parse((await kv.get(key))!) as T;

describe("stats", () => {
  it("counts distinct chats, groups and events, and survives a reload", async () => {
    const kv = new MemoryKV();
    const s = await Stats.load(kv, NOW);
    await s.record(111, "start", NOW);
    await s.record(111, "check", NOW);
    await s.record(111, "check", NOW);
    await s.record(-100222, "scan", NOW);
    await s.record(333, "watch", NOW);

    const again = (await Stats.load(kv, NOW)).snapshot;
    expect(again.chats).toHaveLength(3);
    expect(again.groups).toBe(1);
    expect([again.checks, again.scans, again.watches]).toEqual([2, 1, 1]);
    expect(again.days["2026-12-04"]).toMatchObject({ chats: 3, checks: 2, scans: 1, watches: 1 });
  });

  it("stores hashes, not chat ids", async () => {
    const kv = new MemoryKV();
    const s = await Stats.load(kv, NOW);
    await s.record(987654321, "check", NOW);
    const raw = (await kv.get("stats"))!;
    expect(raw).not.toContain("987654321");
    expect(raw).toContain(hashChat(987654321));
    expect(hashChat(987654321)).toMatch(/^[0-9a-f]{8}$/);
  });

  it("skips the write for a repeat /start", async () => {
    const kv = new CountingKV();
    const s = await Stats.load(kv, NOW);
    await s.record(1, "start", NOW);
    await s.record(1, "start", NOW);
    expect(kv.writes).toBe(1);
  });

  it("stops writing repeat events past the daily budget but still saves new chats", async () => {
    const kv = new CountingKV();
    const s = await Stats.load(kv, NOW);
    for (let i = 0; i < DAILY_WRITE_BUDGET + 50; i++) await s.record(1, "check", NOW);
    expect(kv.writes).toBeLessThanOrEqual(DAILY_WRITE_BUDGET);
    const before = kv.writes;
    await s.record(2, "check", NOW);
    expect(kv.writes).toBe(before + 1);
    expect((await read<StatsData>(kv, "stats")).chats).toHaveLength(2);
  });

  it("never throws when storage fails", async () => {
    const broken: KeyValue = { get: async () => null, put: async () => Promise.reject(new Error("quota")) };
    const s = await Stats.load(broken, NOW);
    await expect(s.record(1, "check", NOW)).resolves.toBeUndefined();
  });

  it("logs alerts for later proof", async () => {
    const kv = new MemoryKV();
    const s = await Stats.load(kv, NOW);
    const w: Watch = {
      chatId: 1,
      mint: "BEER111",
      symbol: "BEER",
      lang: "en",
      since: "2026-12-04T13:58:00Z",
      last: { score: 30, verdict: "high", liquidityUsd: 1500, criticalIds: [] },
    };
    await s.recordAlerts([alertEntry(w, [{ id: "liquidity_drop", fromUsd: 1500, toUsd: 277 }], 0, 277, NOW)], NOW);
    const log = await read<AlertLogEntry[]>(kv, "alerts");
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ symbol: "BEER", watchedSince: w.since, liquidityUsd: 277 });
    expect((await read<StatsData>(kv, "stats")).alerts).toBe(1);
  });
});

describe("usd", () => {
  it("never uses scientific notation for tiny prices", () => {
    expect(usd(3.84e-7)).toBe("$0.000000384");
    expect(usd(0.00000188)).toBe("$0.00000188");
    expect(usd(0.5)).toBe("$0.500");
    expect(usd(1500)).toBe("$1.5K");
  });
});

describe("share links", () => {
  it("open the bot on the token", () => {
    const mint = "5hveXjiGR8TSdcRS3iEvb4F2YyDbuC2PNMS3xi9xpump";
    expect(deepLink(mint)).toBe(`https://t.me/solana_tokencheck_bot?start=${mint}`);
    const u = new URL(shareUrl(mint, "BEER", "en"));
    expect(u.origin + u.pathname).toBe("https://t.me/share/url");
    expect(u.searchParams.get("url")).toBe(deepLink(mint));
    expect(u.searchParams.get("text")).toContain("BEER");
  });
});
