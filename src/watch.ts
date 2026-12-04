import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Lang } from "./config.js";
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

/** In-memory list of watches, saved to a small JSON file so they survive restarts. */
export class WatchStore {
  private items: Watch[] = [];

  constructor(private file: string | null = "data/watches.json") {
    if (file && existsSync(file)) {
      try {
        this.items = JSON.parse(readFileSync(file, "utf8")) as Watch[];
      } catch {
        this.items = [];
      }
    }
  }

  private save() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(this.items, null, 2));
  }

  all(): Watch[] {
    return [...this.items];
  }

  forChat(chatId: number): Watch[] {
    return this.items.filter((w) => w.chatId === chatId);
  }

  /** Returns "added", "exists" or "full". */
  add(w: Watch): "added" | "exists" | "full" {
    if (this.items.some((x) => x.chatId === w.chatId && x.mint === w.mint)) return "exists";
    if (this.forChat(w.chatId).length >= MAX_WATCHES_PER_CHAT) return "full";
    this.items.push(w);
    this.save();
    return "added";
  }

  remove(chatId: number, mint: string): boolean {
    const before = this.items.length;
    this.items = this.items.filter((x) => !(x.chatId === chatId && x.mint === mint));
    if (this.items.length !== before) this.save();
    return this.items.length !== before;
  }

  update(chatId: number, mint: string, last: Snapshot) {
    const w = this.items.find((x) => x.chatId === chatId && x.mint === mint);
    if (w) {
      w.last = last;
      this.save();
    }
  }

  /** Drops watches older than WATCH_DAYS and returns them. */
  expire(now = new Date()): Watch[] {
    const cutoff = now.getTime() - WATCH_DAYS * 86_400_000;
    const old = this.items.filter((w) => Date.parse(w.since) < cutoff);
    if (old.length) {
      this.items = this.items.filter((w) => Date.parse(w.since) >= cutoff);
      this.save();
    }
    return old;
  }
}

/**
 * One pass over all watches. Each token is fetched once even if several chats watch it.
 * `notify` is called for every watch whose token got worse; the stored snapshot is then
 * moved forward so the same change doesn't alert twice.
 */
export async function runWatchCycle(
  store: WatchStore,
  build: (mint: string) => Promise<TokenReport>,
  notify: (w: Watch, report: TokenReport, reasons: AlertReason[]) => Promise<void>,
): Promise<{ checked: number; alerts: number }> {
  const byMint = new Map<string, Watch[]>();
  for (const w of store.all()) byMint.set(w.mint, [...(byMint.get(w.mint) ?? []), w]);

  let alerts = 0;
  for (const [mint, watches] of byMint) {
    let report: TokenReport;
    try {
      report = await build(mint);
    } catch (e) {
      console.error(`watch: could not check ${mint}:`, e instanceof Error ? e.message : e);
      continue;
    }
    const next = snapshotOf(report);
    for (const w of watches) {
      const reasons = diffSnapshots(w.last, next);
      if (reasons.length) {
        alerts++;
        await notify(w, report, reasons).catch((e) => console.error("watch: notify failed:", e));
      }
      store.update(w.chatId, w.mint, next);
    }
  }
  return { checked: byMint.size, alerts };
}
