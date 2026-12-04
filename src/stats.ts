import { loadJson, type KeyValue } from "./store.js";
import type { AlertReason, Watch } from "./watch.js";

// Usage numbers for the hackathon write-up ("N people used it"), kept in one KV key.
// Chats are stored as short hashes, never as raw Telegram ids or usernames.
// Counts are approximate: two requests at the same moment can overwrite each other's +1.

export type Event = "start" | "check" | "scan" | "watch";

export interface DayStats {
  chats: number; // chats seen for the first time that day
  checks: number;
  scans: number;
  watches: number;
  alerts: number;
}

export interface StatsData {
  since: string;
  chats: string[]; // hashed chat ids
  groups: number; // how many of those chats are groups
  checks: number;
  scans: number;
  watches: number;
  alerts: number;
  days: Record<string, DayStats>;
}

/** Saved alerts, so a caught rug can be shown later with its numbers and time. */
export interface AlertLogEntry {
  at: string;
  mint: string;
  symbol: string;
  watchedSince: string;
  reasons: AlertReason[];
  score: number;
  liquidityUsd: number | null;
}

// Free KV allows 1,000 writes a day, shared with the watch list. Past this many stat writes in a day,
// only first-time chats are saved, so the bot itself never runs out of writes.
export const DAILY_WRITE_BUDGET = 600;
export const ALERT_LOG_MAX = 200;

/** FNV-1a, 32 bit. Enough to count distinct chats without keeping their ids. */
export function hashChat(id: number): string {
  let h = 0x811c9dc5;
  for (const c of String(id)) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

const emptyDay = (): DayStats => ({ chats: 0, checks: 0, scans: 0, watches: 0, alerts: 0 });
const dayWrites = (d: DayStats) => d.chats + d.checks + d.scans + d.watches + d.alerts;

export class Stats {
  private constructor(
    private data: StatsData,
    private kv: KeyValue | null,
  ) {}

  static async load(kv: KeyValue | null, now = new Date()): Promise<Stats> {
    const fresh: StatsData = { since: now.toISOString(), chats: [], groups: 0, checks: 0, scans: 0, watches: 0, alerts: 0, days: {} };
    const data = kv ? await loadJson<StatsData>(kv, "stats", fresh) : fresh;
    return new Stats({ ...fresh, ...data }, kv);
  }

  get snapshot(): Readonly<StatsData> {
    return this.data;
  }

  /** Counts one use. Never throws: stats must not break a reply. */
  async record(chatId: number, event: Event, now = new Date()): Promise<void> {
    try {
      const d = this.data;
      const key = now.toISOString().slice(0, 10);
      const day = (d.days[key] ??= emptyDay());
      const overBudget = dayWrites(day) >= DAILY_WRITE_BUDGET;

      const h = hashChat(chatId);
      const isNew = !d.chats.includes(h);
      if (isNew) {
        d.chats.push(h);
        if (chatId < 0) d.groups++;
        day.chats++;
      }
      if (event === "check") (d.checks++, day.checks++);
      if (event === "scan") (d.scans++, day.scans++);
      if (event === "watch") (d.watches++, day.watches++);

      if (!this.kv || (overBudget && !isNew)) return;
      if (!isNew && event === "start") return;
      await this.kv.put("stats", JSON.stringify(d));
    } catch (e) {
      console.error("stats:", e);
    }
  }

  /** Adds sent alerts to the totals and the alert log, in one write each. */
  async recordAlerts(entries: AlertLogEntry[], now = new Date()): Promise<void> {
    if (!entries.length) return;
    try {
      const day = (this.data.days[now.toISOString().slice(0, 10)] ??= emptyDay());
      this.data.alerts += entries.length;
      day.alerts += entries.length;
      if (!this.kv) return;
      const log = await loadJson<AlertLogEntry[]>(this.kv, "alerts", []);
      await this.kv.put("alerts", JSON.stringify([...log, ...entries].slice(-ALERT_LOG_MAX)));
      await this.kv.put("stats", JSON.stringify(this.data));
    } catch (e) {
      console.error("stats:", e);
    }
  }
}

export function alertEntry(w: Watch, reasons: AlertReason[], score: number, liquidityUsd: number | null, now = new Date()): AlertLogEntry {
  return { at: now.toISOString(), mint: w.mint, symbol: w.symbol, watchedSince: w.since, reasons, score, liquidityUsd };
}
