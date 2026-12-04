// Prints usage numbers and caught alerts from Cloudflare KV (or data/ with --local).
// Run: npm run cf:stats   (add -- --local for the Node bot's data/ folder)
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import type { AlertLogEntry, StatsData } from "../src/stats.js";
import type { AlertReason } from "../src/watch.js";

const local = process.argv.includes("--local");

function read<T>(key: string): T | null {
  if (local) {
    const f = `data/${key}.json`;
    return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as T) : null;
  }
  const r = spawnSync("npx", ["wrangler", "kv", "key", "get", key, "--binding", "BOT_KV", "--remote"], {
    encoding: "utf8",
  });
  const out = (r.stdout ?? "").trim();
  if (r.status !== 0 || !(out.startsWith("{") || out.startsWith("["))) return null;
  return JSON.parse(out) as T;
}

const time = (iso: string) => iso.slice(0, 16).replace("T", " ");

function describe(r: AlertReason): string {
  switch (r.id) {
    case "liquidity_drop":
      return `liquidity $${Math.round(r.fromUsd)} to $${Math.round(r.toUsd)}`;
    case "new_critical":
      return `new ${r.findingId}`;
    case "score_drop":
      return `score ${r.from} to ${r.to}`;
    default:
      return `verdict ${r.from} to ${r.to}`;
  }
}

const s = read<StatsData>("stats");
if (!s) {
  console.log("No stats yet.");
} else {
  console.log(`Since ${time(s.since)} UTC`);
  console.log(`Chats: ${s.chats.length} (${s.groups} groups)`);
  console.log(`Token checks: ${s.checks}, /new scans: ${s.scans}, watches started: ${s.watches}, alerts sent: ${s.alerts}`);
  console.log("\nDay         new chats  checks  scans  watches  alerts");
  for (const [day, d] of Object.entries(s.days).sort()) {
    const cols = [d.chats, d.checks, d.scans, d.watches, d.alerts];
    const w = [9, 6, 5, 7, 6];
    console.log(`${day}  ${cols.map((c, i) => String(c).padStart(w[i]!)).join("  ")}`);
  }
}

const alerts = read<AlertLogEntry[]>("alerts") ?? [];
if (alerts.length) {
  console.log(`\nAlerts (${alerts.length}, newest last):`);
  for (const a of alerts.slice(-20)) {
    const mins = Math.round((Date.parse(a.at) - Date.parse(a.watchedSince)) / 60_000);
    const why = a.reasons.map(describe).join(", ");
    console.log(`${time(a.at)}  ${a.symbol.padEnd(10)} ${why} (${mins} min after watch)  ${a.mint}`);
  }
}
