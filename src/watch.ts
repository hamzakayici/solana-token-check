import type { Lang } from "./config.js";
import { loadJson, type KeyValue } from "./store.js";
import type { Verdict } from "./risk.js";
import type { TokenReport } from "./report.js";

// "Rug watch": after a user checks a token they can ask the bot to keep an eye on it.
// The bot re-checks every few minutes and alerts the chat when the risk picture
// changes for the worse (liquidity pulled, score drops, a new critical power appears).

export interface Snapshot {
  score: number;
  verdict: Verdict;
  liquidityUsd: number | null;
  criticalIds: string[];
}

export type AlertReason =
  | { id: "liquidity_drop"; fromUsd: number; toUsd: number }
  | { id: "score_drop"; from: number; to: number }
  | { id: "verdict_worse"; from: Verdict; to: Verdict }
  | { id: "new_critical"; findingId: string };

export interface Watch {
  chatId: number;
  mint: string;
  symbol: string;
  lang: Lang;
  since: string; // ISO time
  last: Snapshot;
}

export const LIQUIDITY_DROP_RATIO = 0.5; // alert when liquidity falls by half or more
export const SCORE_DROP_POINTS = 15;
export const MAX_WATCHES_PER_CHAT = 10;
export const WATCH_DAYS = 7;

const VERDICT_RANK: Record<Verdict, number> = { lower: 0, caution: 1, high: 2 };

export function snapshotOf(r: TokenReport): Snapshot {
  return {
    score: r.risk.score,
    verdict: r.risk.verdict,
    liquidityUsd: r.risk.facts.liquidityUsd,
    criticalIds: r.risk.findings.filter((f) => f.severity === "critical").map((f) => f.id),
  };
}

/** What got worse between two checks of the same token. Empty when nothing alert-worthy changed. */
export function diffSnapshots(prev: Snapshot, next: Snapshot): AlertReason[] {
  const out: AlertReason[] = [];
  if (prev.liquidityUsd && prev.liquidityUsd > 0 && next.liquidityUsd !== null) {
    if (next.liquidityUsd <= prev.liquidityUsd * (1 - LIQUIDITY_DROP_RATIO)) {
      out.push({ id: "liquidity_drop", fromUsd: prev.liquidityUsd, toUsd: next.liquidityUsd });
    }
  }
  for (const id of next.criticalIds) {
    if (!prev.criticalIds.includes(id)) out.push({ id: "new_critical", findingId: id });
  }
  if (VERDICT_RANK[next.verdict] > VERDICT_RANK[prev.verdict]) {
    out.push({ id: "verdict_worse", from: prev.verdict, to: next.verdict });
  } else if (next.score <= prev.score - SCORE_DROP_POINTS) {
    out.push({ id: "score_drop", from: prev.score, to: next.score });
  }
  return out;
}

/** List of watches, saved under one key so it survives restarts (JSON file on Node, KV on Cloudflare). */
export class WatchStore {
  private constructor(
    private items: Watch[],
    private kv: KeyValue | null,
    private key: string,
  ) {}

  static async load(kv: KeyValue | null, key = "watches"): Promise<WatchStore> {
    const items = kv ? await loadJson<Watch[]>(kv, key, []) : [];
    return new WatchStore(Array.isArray(items) ? items : [], kv, key);
  }

  private async save() {
    if (this.kv) await this.kv.put(this.key, JSON.stringify(this.items));
  }

  all(): Watch[] {
    return [...this.items];
  }

  forChat(chatId: number): Watch[] {
    return this.items.filter((w) => w.chatId === chatId);
  }

  /** Returns "added", "exists" or "full". */
  async add(w: Watch): Promise<"added" | "exists" | "full"> {
    if (this.items.some((x) => x.chatId === w.chatId && x.mint === w.mint)) return "exists";
    if (this.forChat(w.chatId).length >= MAX_WATCHES_PER_CHAT) return "full";
    this.items.push(w);
    await this.save();
    return "added";
  }

  async remove(chatId: number, mint: string): Promise<boolean> {
    const before = this.items.length;
    this.items = this.items.filter((x) => !(x.chatId === chatId && x.mint === mint));
    const removed = this.items.length !== before;
    if (removed) await this.save();
    return removed;
  }

  /** Moves the baseline snapshots forward for the given watches in one write. */
  async updateMany(changes: { chatId: number; mint: string; last: Snapshot }[]) {
    if (!changes.length) return;
    for (const c of changes) {
      const w = this.items.find((x) => x.chatId === c.chatId && x.mint === c.mint);
      if (w) w.last = c.last;
    }
    await this.save();
  }

  /** Drops watches older than WATCH_DAYS and returns them. */
  async expire(now = new Date()): Promise<Watch[]> {
    const cutoff = now.getTime() - WATCH_DAYS * 86_400_000;
    const old = this.items.filter((w) => Date.parse(w.since) < cutoff);
    if (old.length) {
      this.items = this.items.filter((w) => Date.parse(w.since) >= cutoff);
      await this.save();
    }
    return old;
  }
}

/**
 * One pass over all watches. Each token is fetched once even if several chats watch it.
 * `notify` is called for every watch whose token got worse than its baseline (the snapshot
 * taken when watching started, or at the last alert). After an alert the baseline moves
 * forward so the same change doesn't alert twice. Baselines are only written on alerts,
 * which keeps storage writes low (Cloudflare KV's free plan allows 1,000 writes a day).
 * `maxTokens` caps how many tokens one pass checks (Workers allow 50 outgoing requests per run);
 * the oldest-checked tokens go first so every token gets its turn.
 */
export async function runWatchCycle(
  store: WatchStore,
  build: (mint: string) => Promise<TokenReport>,
  notify: (w: Watch, report: TokenReport, reasons: AlertReason[]) => Promise<void>,
  opts: { maxTokens?: number; offset?: number } = {},
): Promise<{ checked: number; alerts: number }> {
  const byMint = new Map<string, Watch[]>();
  for (const w of store.all()) byMint.set(w.mint, [...(byMint.get(w.mint) ?? []), w]);

  let mints = [...byMint.keys()];
  if (opts.maxTokens !== undefined && mints.length > opts.maxTokens) {
    const start = (opts.offset ?? 0) % mints.length;
    mints = [...mints.slice(start), ...mints.slice(0, start)].slice(0, opts.maxTokens);
  }

  let alerts = 0;
  const moved: { chatId: number; mint: string; last: Snapshot }[] = [];
  for (const mint of mints) {
    let report: TokenReport;
    try {
      report = await build(mint);
    } catch (e) {
      console.error(`watch: could not check ${mint}:`, e instanceof Error ? e.message : e);
      continue;
    }
    const next = snapshotOf(report);
    for (const w of byMint.get(mint)!) {
      const reasons = diffSnapshots(w.last, next);
      if (!reasons.length) continue;
      alerts++;
      await notify(w, report, reasons).catch((e) => console.error("watch: notify failed:", e));
      moved.push({ chatId: w.chatId, mint: w.mint, last: next });
    }
  }
  await store.updateMany(moved);
  return { checked: mints.length, alerts };
}
