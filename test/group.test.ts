import { describe, expect, it } from "vitest";
import { formatCompact, toPlainText } from "../src/format.js";
import { LangPrefs, createBot, seenRecently } from "../src/handlers.js";
import type { TokenReport } from "../src/report.js";
import { assess } from "../src/risk.js";
import { WatchStore } from "../src/watch.js";
import { NOW, bonkInfo, bonkMarket, bonkPools } from "./fixtures.js";

function report(liquidityUsd: string): TokenReport {
  return {
    mint: bonkInfo.address,
    name: "Bonk",
    symbol: "bonk",
    imageUrl: null,
    mainPool: bonkPools[0]!.address,
    risk: assess({ info: bonkInfo, market: { ...bonkMarket, total_reserve_in_usd: liquidityUsd }, pools: bonkPools, trades: [], mint: null, now: NOW }),
    sources: { coingecko: true, onchainMint: false },
    generatedAt: NOW,
  };
}

describe("formatCompact", () => {
  it("fits a group chat: verdict, liquidity, at most two risks, attribution", () => {
    const r = report("1500");
    const text = toPlainText(formatCompact(r, "en"));
    expect(text.split("\n").length).toBeLessThanOrEqual(6);
    expect(text).toContain("BONK");
    expect(text).toContain(`${r.risk.score}/100`);
    expect(text).toContain("$1.5K");
    expect(text).toContain("Data by CoinGecko API");
  });
});

describe("seenRecently", () => {
  it("answers a token once per group in the window", () => {
    const t0 = 1_000_000;
    expect(seenRecently(-1, "MintA", t0)).toBe(false);
    expect(seenRecently(-1, "MintA", t0 + 60_000)).toBe(true);
    expect(seenRecently(-2, "MintA", t0 + 60_000)).toBe(false);
    expect(seenRecently(-1, "MintA", t0 + 11 * 60_000)).toBe(false);
  });
});

async function botWithSpy() {
  const bot = createBot({
    token: "1:test",
    watches: await WatchStore.load(null),
    langs: await LangPrefs.load(null),
    watchIntervalMin: 3,
    botInfo: { id: 1, is_bot: true, first_name: "Bot", username: "solana_tokencheck_bot" } as never,
  });
  const calls: { method: string; payload: Record<string, unknown> }[] = [];
  bot.api.config.use(async (_prev, method, payload) => {
    calls.push({ method, payload: payload as Record<string, unknown> });
    return { ok: true, result: { message_id: 99, date: 0, chat: { id: 0, type: "private" } } } as never;
  });
  return { bot, calls };
}

const msg = (chat: { id: number; type: string }, text: string) => {
  const cmd = text.match(/^\/\w+/);
  const entities = cmd ? [{ type: "bot_command", offset: 0, length: cmd[0].length }] : undefined;
  return { update_id: 1, message: { message_id: 5, date: 0, chat, from: { id: 7, is_bot: false, first_name: "U" }, text, entities } };
};

describe("group mode", () => {
  it("stays quiet on ordinary group chatter", async () => {
    const { bot, calls } = await botWithSpy();
    await bot.handleUpdate(msg({ id: -100, type: "supergroup" }, "gm everyone, wen moon") as never);
    expect(calls).toHaveLength(0);
  });

  it("still tells a private chat when there's no address", async () => {
    const { bot, calls } = await botWithSpy();
    await bot.handleUpdate(msg({ id: 7, type: "private" }, "hello") as never);
    expect(calls.map((c) => c.method)).toEqual(["sendMessage"]);
  });

  it("greets a group when added", async () => {
    const { bot, calls } = await botWithSpy();
    await bot.handleUpdate({
      update_id: 2,
      my_chat_member: {
        chat: { id: -100, type: "supergroup", title: "G" },
        from: { id: 7, is_bot: false, first_name: "U" },
        date: 0,
        old_chat_member: { status: "left", user: { id: 1, is_bot: true, first_name: "Bot" } },
        new_chat_member: { status: "member", user: { id: 1, is_bot: true, first_name: "Bot" } },
      },
    } as never);
    expect(calls[0]?.method).toBe("sendMessage");
    expect(String(calls[0]?.payload.text)).toContain("/check");
  });

  it("offers an Add to group button in private /start", async () => {
    const { bot, calls } = await botWithSpy();
    await bot.handleUpdate(msg({ id: 7, type: "private" }, "/start") as never);
    expect(JSON.stringify(calls[0]?.payload.reply_markup)).toContain("startgroup=true");
  });
});
