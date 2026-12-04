import { Api, Bot, GrammyError, InlineKeyboard, type BotConfig, type Context } from "grammy";

type BotInfo = NonNullable<BotConfig<Context>["botInfo"]>;
import { config, type Lang } from "./config.js";
import { extractMint, isQuoteMint } from "./parse.js";
import { buildReport, TokenNotFoundError } from "./report.js";
import { formatAlert, formatCompact, formatNewList, formatReport } from "./format.js";
import { scanNewTokens } from "./scan.js";
import { loadJson, type KeyValue } from "./store.js";
import { Stats, alertEntry, type AlertLogEntry } from "./stats.js";
import { MAX_WATCHES_PER_CHAT, WATCH_DAYS, WatchStore, runWatchCycle, snapshotOf } from "./watch.js";

// All bot behaviour lives here, shared by the Node polling bot (src/bot.ts)
// and the Cloudflare Workers webhook bot (src/worker.ts).

/** Per-chat language choice, saved under one key. */
export class LangPrefs {
  private constructor(
    private map: Record<string, Lang>,
    private kv: KeyValue | null,
  ) {}
  static async load(kv: KeyValue | null): Promise<LangPrefs> {
    return new LangPrefs(kv ? await loadJson<Record<string, Lang>>(kv, "langs", {}) : {}, kv);
  }
  get(chatId: number): Lang | undefined {
    return this.map[String(chatId)];
  }
  async set(chatId: number, lang: Lang) {
    this.map[String(chatId)] = lang;
    if (this.kv) await this.kv.put("langs", JSON.stringify(this.map));
  }
}

export const COMMANDS = [
  { command: "start", description: "How to use the bot" },
  { command: "help", description: "What the bot checks" },
  { command: "new", description: "Check the newest Solana tokens" },
  { command: "check", description: "Check a token: /check <address>" },
  { command: "watching", description: "Tokens you are watching" },
  { command: "lang", description: "English / Türkçe" },
];

const TEXT = {
  en: {
    start:
      "👋 Paste a <b>Solana token address</b> or a link (pump.fun, GeckoTerminal, DexScreener, Birdeye, Solscan, Jupiter...).\n\n" +
      "I'll check who controls the token, how much liquidity it has, who holds it and how it has traded in the last 24 hours, and explain the risks in plain language <b>before you buy</b>.\n\n" +
      "🆕 /new checks the newest Solana tokens for you.\n" +
      "👁 Tap <b>Watch</b> under a report and I'll warn you if liquidity is pulled or the risk jumps.\n\n" +
      "/lang to switch to Turkish · /help for details",
    help:
      "<b>What I check</b>\n" +
      "• Can the creator mint more tokens or freeze yours?\n" +
      "• Token-2022 traps: transfer fees, permanent delegate, transfer hooks\n" +
      "• Liquidity and how long the token has been trading\n" +
      "• Holder concentration and developer holdings\n" +
      "• Price crashes, sell pressure and large sells in the last 24h\n" +
      "• Honeypot flag and GeckoTerminal trust score\n\n" +
      "<b>Commands</b>\n" +
      "/new · check the newest Solana tokens\n" +
      "/watch &lt;address&gt; · alert me if this token gets riskier\n" +
      "/watching · list your watched tokens\n" +
      "/unwatch &lt;address&gt; · stop watching\n\n" +
      "<i>Data by CoinGecko API. Not financial advice.</i>",
    noAddress: "I couldn't find a Solana token address in that message. Paste the address or a link to the token.",
    quote: "That's SOL, USDC or USDT itself. Paste the address of the token you want to check.",
    working: "🔎 Checking…",
    notFound: "CoinGecko doesn't have this token yet. It may be brand new, not a token, or on another network.",
    error: "Something went wrong while fetching data. Please try again in a minute.",
    refresh: "🔄 Refresh",
    share: "📣 Share",
    shareText: (sym: string) => `Check ${sym} before you buy: risk score and plain-language reasons from this Telegram bot.`,
    langSet: "Language set to English.",
    watch: "👁 Watch",
    unwatch: "✋ Stop watching",
    watchAdded: (sym: string, min: number) =>
      `👁 Watching <b>${sym}</b>. I'll check it every ${min} minutes for ${WATCH_DAYS} days and message you if liquidity is pulled or the risk jumps.`,
    watchExists: "You're already watching this token.",
    watchFull: `You can watch up to ${MAX_WATCHES_PER_CHAT} tokens. Remove one with /unwatch first.`,
    watchRemoved: "Stopped watching.",
    watchNone: "You're not watching any tokens. Check a token and tap 👁 Watch.",
    watchList: "<b>Watching</b>",
    scanning: "🔎 Checking the newest Solana tokens…",
    addToGroup: "➕ Add me to a group",
    fullReport: "📋 Full report",
    groupHello:
      "👋 Hi! Paste a <b>Solana token address</b> or a pump.fun / DexScreener link here and I'll reply with a short risk check.\n\n" +
      "If I don't react to plain messages, use /check &lt;address&gt;, or make me an admin so I can see links.\n" +
      "/new checks the newest Solana tokens · /lang English / Türkçe\n\n" +
      "<i>Data by CoinGecko API. Not financial advice.</i>",
  },
  tr: {
    start:
      "👋 Bir <b>Solana token adresi</b> veya bağlantısı yapıştırın (pump.fun, GeckoTerminal, DexScreener, Birdeye, Solscan, Jupiter...).\n\n" +
      "Tokenı kimin kontrol ettiğini, ne kadar likiditesi olduğunu, kimlerin tuttuğunu ve son 24 saatte nasıl işlem gördüğünü kontrol edip riskleri <b>almadan önce</b> sade bir dille anlatırım.\n\n" +
      "🆕 /new en yeni Solana tokenlarını sizin için kontrol eder.\n" +
      "👁 Raporun altındaki <b>Takip et</b> düğmesine basın, likidite çekilirse veya risk artarsa sizi uyarırım.\n\n" +
      "/lang ile İngilizceye geçin · /help ayrıntılar",
    help:
      "<b>Neleri kontrol ediyorum</b>\n" +
      "• Yaratıcı yeni token basabilir veya sizinkileri dondurabilir mi?\n" +
      "• Token-2022 tuzakları: transfer ücreti, kalıcı yetkili, transfer kancası\n" +
      "• Likidite ve tokenın ne zamandır işlem gördüğü\n" +
      "• Sahiplerin dağılımı ve geliştiricinin payı\n" +
      "• Son 24 saatteki fiyat düşüşü, satış baskısı ve büyük satışlar\n" +
      "• Honeypot işareti ve GeckoTerminal güven puanı\n\n" +
      "<b>Komutlar</b>\n" +
      "/new · en yeni Solana tokenlarını kontrol et\n" +
      "/watch &lt;adres&gt; · bu token riskli hale gelirse beni uyar\n" +
      "/watching · takip ettiğin tokenlar\n" +
      "/unwatch &lt;adres&gt; · takibi bırak\n\n" +
      "<i>Data by CoinGecko API. Yatırım tavsiyesi değildir.</i>",
    noAddress: "Bu mesajda Solana token adresi bulamadım. Adresi veya tokenın bağlantısını yapıştırın.",
    quote: "Bu SOL, USDC veya USDT'nin kendisi. Kontrol etmek istediğiniz tokenın adresini yapıştırın.",
    working: "🔎 Kontrol ediliyor…",
    notFound: "CoinGecko'da bu token henüz yok. Çok yeni olabilir, token olmayabilir veya başka bir ağda olabilir.",
    error: "Veri alınırken bir hata oldu. Lütfen bir dakika sonra tekrar deneyin.",
    refresh: "🔄 Yenile",
    share: "📣 Paylaş",
    shareText: (sym: string) => `${sym} almadan önce bak: bu Telegram botu riskleri puanlayıp sade bir dille anlatıyor.`,
    langSet: "Dil Türkçe olarak ayarlandı.",
    watch: "👁 Takip et",
    unwatch: "✋ Takibi bırak",
    watchAdded: (sym: string, min: number) =>
      `👁 <b>${sym}</b> takipte. ${WATCH_DAYS} gün boyunca her ${min} dakikada bir kontrol edip likidite çekilirse veya risk artarsa size yazacağım.`,
    watchExists: "Bu tokenı zaten takip ediyorsunuz.",
    watchFull: `En fazla ${MAX_WATCHES_PER_CHAT} token takip edebilirsiniz. Önce /unwatch ile birini çıkarın.`,
    watchRemoved: "Takip bırakıldı.",
    watchNone: "Takip ettiğiniz token yok. Bir tokenı kontrol edip 👁 Takip et düğmesine basın.",
    watchList: "<b>Takip edilenler</b>",
    scanning: "🔎 En yeni Solana tokenları kontrol ediliyor…",
    addToGroup: "➕ Beni bir gruba ekle",
    fullReport: "📋 Tam rapor",
    groupHello:
      "👋 Merhaba! Buraya bir <b>Solana token adresi</b> veya pump.fun / DexScreener linki atın, kısa bir risk kontrolüyle cevap vereyim.\n\n" +
      "Normal mesajlara cevap vermiyorsam /check &lt;adres&gt; yazın ya da linkleri görebilmem için beni yönetici yapın.\n" +
      "/new en yeni Solana tokenlarını kontrol eder · /lang English / Türkçe\n\n" +
      "<i>Data by CoinGecko API. Yatırım tavsiyesi değildir.</i>",
  },
};

const isGroup = (ctx: Context) => ctx.chat?.type === "group" || ctx.chat?.type === "supergroup";

// In groups the same token often gets posted many times; answer it once per chat in this window.
const GROUP_REPEAT_MS = 10 * 60_000;
const recentInGroup = new Map<string, number>();
export function seenRecently(chatId: number, mint: string, now = Date.now()): boolean {
  const key = `${chatId}:${mint}`;
  const last = recentInGroup.get(key);
  if (last !== undefined && now - last < GROUP_REPEAT_MS) return true;
  recentInGroup.set(key, now);
  if (recentInGroup.size > 2000) {
    for (const [k, t] of recentInGroup) if (now - t >= GROUP_REPEAT_MS) recentInGroup.delete(k);
  }
  return false;
}

/** Link that opens the bot and checks this token right away (t.me/<bot>?start=<mint>). */
export function deepLink(mint: string) {
  return `https://t.me/${config.botUsername}?start=${mint}`;
}

export function shareUrl(mint: string, symbol: string, lang: Lang) {
  const q = new URLSearchParams({ url: deepLink(mint), text: TEXT[lang].shareText(symbol) });
  return `https://t.me/share/url?${q}`;
}

export function keyboard(mint: string, pool: string | null, lang: Lang, symbol = "this token") {
  const kb = new InlineKeyboard().text(TEXT[lang].refresh, `r:${mint}`).text(TEXT[lang].watch, `w:${mint}`).row();
  kb.url("GeckoTerminal", pool ? `https://www.geckoterminal.com/solana/pools/${pool}` : `https://www.geckoterminal.com/solana/tokens/${mint}`);
  kb.url("Solscan", `https://solscan.io/token/${mint}`);
  kb.url(TEXT[lang].share, shareUrl(mint, symbol, lang));
  return kb;
}

export interface BotDeps {
  token: string;
  watches: WatchStore;
  langs: LangPrefs;
  watchIntervalMin: number;
  botInfo?: BotInfo;
  stats?: Stats;
}

export function createBot({ token, watches, langs, watchIntervalMin, botInfo, stats }: BotDeps): Bot {
  const bot = new Bot(token, botInfo ? { botInfo } : undefined);

  const langOf = (ctx: Context): Lang => {
    const id = ctx.chat?.id;
    const saved = id !== undefined ? langs.get(id) : undefined;
    if (saved) return saved;
    return ctx.from?.language_code?.startsWith("tr") ? "tr" : config.defaultLang;
  };

  async function check(ctx: Context, mint: string, fresh: boolean, editMessageId?: number) {
    const lang = langOf(ctx);
    const t = TEXT[lang];
    const chatId = ctx.chat!.id;
    const msgId = editMessageId ?? (await ctx.reply(t.working)).message_id;
    try {
      const report = await buildReport(mint, { fresh });
      await ctx.api.editMessageText(chatId, msgId, formatReport(report, lang), {
        parse_mode: "HTML",
        reply_markup: keyboard(mint, report.mainPool, lang, report.symbol.toUpperCase()),
        link_preview_options: { is_disabled: true },
      });
      await stats?.record(chatId, "check");
    } catch (e) {
      // Refresh with unchanged data: Telegram refuses the edit. The report is already on screen, so leave it.
      if (e instanceof GrammyError && e.description.includes("message is not modified")) return;
      const text = e instanceof TokenNotFoundError ? t.notFound : t.error;
      if (!(e instanceof TokenNotFoundError)) console.error(e);
      await ctx.api.editMessageText(chatId, msgId, text).catch(() => {});
    }
  }

  /** Short reply for group chats, sent as a reply to the message that had the address. */
  async function quickCheck(ctx: Context, mint: string) {
    const lang = langOf(ctx);
    const t = TEXT[lang];
    const chatId = ctx.chat!.id;
    try {
      const report = await buildReport(mint, {});
      await ctx.reply(formatCompact(report, lang), {
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
        reply_parameters: ctx.message ? { message_id: ctx.message.message_id, allow_sending_without_reply: true } : undefined,
        reply_markup: new InlineKeyboard().url(t.fullReport, deepLink(mint)).text(t.watch, `w:${mint}`),
      });
      await stats?.record(chatId, "check");
    } catch (e) {
      // Stay quiet in groups when a pasted address isn't a known token.
      if (!(e instanceof TokenNotFoundError)) console.error(e);
    }
  }

  async function startWatch(ctx: Context, mint: string) {
    const lang = langOf(ctx);
    const t = TEXT[lang];
    const chatId = ctx.chat!.id;
    try {
      const report = await buildReport(mint, {});
      const res = await watches.add({
        chatId,
        mint,
        symbol: report.symbol.toUpperCase(),
        lang,
        since: new Date().toISOString(),
        last: snapshotOf(report),
      });
      if (res === "exists") return ctx.reply(t.watchExists);
      if (res === "full") return ctx.reply(t.watchFull);
      await stats?.record(chatId, "watch");
      return ctx.reply(t.watchAdded(report.symbol.toUpperCase(), watchIntervalMin), {
        parse_mode: "HTML",
        reply_markup: new InlineKeyboard().text(t.unwatch, `u:${mint}`),
      });
    } catch (e) {
      return ctx.reply(e instanceof TokenNotFoundError ? t.notFound : t.error);
    }
  }

  bot.command("start", async (ctx) => {
    // Shared links open the bot as /start <mint>: check that token straight away.
    const mint = extractMint(ctx.match ?? "");
    if (mint && !isQuoteMint(mint)) return isGroup(ctx) ? quickCheck(ctx, mint) : check(ctx, mint, false);
    const t = TEXT[langOf(ctx)];
    if (isGroup(ctx)) return ctx.reply(t.groupHello, { parse_mode: "HTML" });
    await ctx.reply(t.start, {
      parse_mode: "HTML",
      reply_markup: new InlineKeyboard().url(t.addToGroup, `https://t.me/${config.botUsername}?startgroup=true`),
    });
    await stats?.record(ctx.chat.id, "start");
  });
  bot.command("help", (ctx) => ctx.reply(TEXT[langOf(ctx)].help, { parse_mode: "HTML" }));
  bot.command("lang", async (ctx) => {
    const next: Lang = langOf(ctx) === "tr" ? "en" : "tr";
    await langs.set(ctx.chat.id, next);
    return ctx.reply(TEXT[next].langSet);
  });

  bot.command("check", async (ctx) => {
    const t = TEXT[langOf(ctx)];
    const mint = extractMint(ctx.match ?? "");
    if (!mint) return ctx.reply(t.noAddress);
    if (isQuoteMint(mint)) return ctx.reply(t.quote);
    return isGroup(ctx) ? quickCheck(ctx, mint) : check(ctx, mint, false);
  });

  // Added to a group: say how to use the bot there.
  bot.on("my_chat_member", async (ctx) => {
    const was = ctx.myChatMember.old_chat_member.status;
    const now = ctx.myChatMember.new_chat_member.status;
    const joined = (was === "left" || was === "kicked") && (now === "member" || now === "administrator");
    if (joined && isGroup(ctx)) await ctx.reply(TEXT[langOf(ctx)].groupHello, { parse_mode: "HTML" }).catch(() => {});
  });

  bot.command("watch", async (ctx) => {
    const t = TEXT[langOf(ctx)];
    const mint = extractMint(ctx.match ?? "");
    if (!mint) return ctx.reply(t.noAddress);
    if (isQuoteMint(mint)) return ctx.reply(t.quote);
    return startWatch(ctx, mint);
  });

  bot.command("unwatch", async (ctx) => {
    const t = TEXT[langOf(ctx)];
    const mint = extractMint(ctx.match ?? "");
    if (!mint) return ctx.reply(t.noAddress);
    await watches.remove(ctx.chat.id, mint);
    return ctx.reply(t.watchRemoved);
  });

  bot.command("watching", (ctx) => {
    const t = TEXT[langOf(ctx)];
    const list = watches.forChat(ctx.chat.id);
    if (!list.length) return ctx.reply(t.watchNone);
    const lines = [t.watchList, ""];
    for (const w of list) lines.push(`• <b>${w.symbol}</b> · ${w.last.score}/100\n<code>${w.mint}</code>`);
    return ctx.reply(lines.join("\n"), { parse_mode: "HTML" });
  });

  bot.command("new", async (ctx) => {
    const lang = langOf(ctx);
    const t = TEXT[lang];
    const msg = await ctx.reply(t.scanning);
    try {
      const reports = await scanNewTokens({ limit: 5 });
      const kb = new InlineKeyboard();
      reports.forEach((r, i) => {
        kb.text(`🔎 ${r.symbol.toUpperCase().slice(0, 12)}`, `c:${r.mint}`);
        if (i % 2 === 1) kb.row();
      });
      await ctx.api.editMessageText(ctx.chat.id, msg.message_id, formatNewList(reports, lang), {
        parse_mode: "HTML",
        reply_markup: kb,
      });
      await stats?.record(ctx.chat.id, "scan");
    } catch (e) {
      console.error(e);
      await ctx.api.editMessageText(ctx.chat.id, msg.message_id, t.error).catch(() => {});
    }
  });

  bot.callbackQuery(/^w:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await startWatch(ctx, ctx.match[1]!);
  });

  bot.callbackQuery(/^u:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await watches.remove(ctx.chat!.id, ctx.match[1]!);
    await ctx.reply(TEXT[langOf(ctx)].watchRemoved);
  });

  bot.callbackQuery(/^c:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await check(ctx, ctx.match[1]!, false);
  });

  bot.callbackQuery(/^r:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await check(ctx, ctx.match[1]!, true, ctx.callbackQuery.message?.message_id);
  });

  bot.on("message:text", async (ctx) => {
    const mint = extractMint(ctx.message.text);
    if (isGroup(ctx)) {
      // Groups: only answer messages that contain a token, and each token once per window.
      if (!mint || isQuoteMint(mint) || ctx.message.text.startsWith("/")) return;
      if (seenRecently(ctx.chat.id, mint)) return;
      return quickCheck(ctx, mint);
    }
    const t = TEXT[langOf(ctx)];
    if (!mint) return ctx.reply(t.noAddress);
    if (isQuoteMint(mint)) return ctx.reply(t.quote);
    await check(ctx, mint, false);
  });

  bot.catch((err) => console.error("Bot error:", err.error));
  return bot;
}

/** Rug watch pass: re-check watched tokens and message chats whose token got worse. */
export async function watchTick(
  api: Api,
  watches: WatchStore,
  opts: { maxTokens?: number; offset?: number; stats?: Stats } = {},
) {
  await watches.expire();
  if (!watches.all().length) return { checked: 0, alerts: 0 };
  const sent: AlertLogEntry[] = [];
  const res = await runWatchCycle(
    watches,
    (mint) => buildReport(mint, { fresh: true }),
    async (w, report, reasons) => {
      await api.sendMessage(w.chatId, formatAlert(w, report, reasons, w.lang), {
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
        reply_markup: keyboard(w.mint, report.mainPool, w.lang, w.symbol),
      });
      sent.push(alertEntry(w, reasons, report.risk.score, report.risk.facts.liquidityUsd));
    },
    { maxTokens: opts.maxTokens, offset: opts.offset },
  );
  await opts.stats?.recordAlerts(sent);
  if (res.alerts) console.log(`watch: checked ${res.checked} tokens, sent ${res.alerts} alerts`);
  return res;
}
