import { Bot, InlineKeyboard, type Context } from "grammy";
import { config, type Lang } from "./config.js";
import { extractMint, isQuoteMint } from "./parse.js";
import { buildReport, TokenNotFoundError } from "./report.js";
import { formatReport } from "./format.js";

if (!config.telegramToken) {
  console.error("TELEGRAM_BOT_TOKEN is missing. Copy .env.example to .env and fill it in.");
  process.exit(1);
}
if (config.coingeckoPlan !== "public" && !config.coingeckoKey) {
  console.error("COINGECKO_API_KEY is missing. Add it to .env, or set COINGECKO_PLAN=public to try without a key.");
  process.exit(1);
}

const bot = new Bot(config.telegramToken);

// Per-chat language, kept in memory (resets on restart).
const langs = new Map<number, Lang>();
const langOf = (ctx: Context): Lang => {
  const id = ctx.chat?.id;
  if (id !== undefined && langs.has(id)) return langs.get(id)!;
  return ctx.from?.language_code?.startsWith("tr") ? "tr" : config.defaultLang;
};

const TEXT = {
  en: {
    start:
      "👋 Paste a <b>Solana token address</b> or a link (pump.fun, GeckoTerminal, DexScreener, Birdeye, Solscan, Jupiter...).\n\n" +
      "I'll check who controls the token, how much liquidity it has, who holds it and how it has traded in the last 24 hours, and explain the risks in plain language <b>before you buy</b>.\n\n" +
      "/lang to switch to Turkish · /help for details",
    help:
      "<b>What I check</b>\n" +
      "• Can the creator mint more tokens or freeze yours?\n" +
      "• Token-2022 traps: transfer fees, permanent delegate, transfer hooks\n" +
      "• Liquidity and how long the token has been trading\n" +
      "• Holder concentration and developer holdings\n" +
      "• Price crashes, sell pressure and large sells in the last 24h\n" +
      "• Honeypot flag and GeckoTerminal trust score\n\n" +
      "<i>Data by CoinGecko API. Not financial advice.</i>",
    noAddress: "I couldn't find a Solana token address in that message. Paste the address or a link to the token.",
    quote: "That's SOL, USDC or USDT itself. Paste the address of the token you want to check.",
    working: "🔎 Checking…",
    notFound: "CoinGecko doesn't have this token yet. It may be brand new, not a token, or on another network.",
    error: "Something went wrong while fetching data. Please try again in a minute.",
    refresh: "🔄 Refresh",
    langSet: "Language set to English.",
  },
  tr: {
    start:
      "👋 Bir <b>Solana token adresi</b> veya bağlantısı yapıştırın (pump.fun, GeckoTerminal, DexScreener, Birdeye, Solscan, Jupiter...).\n\n" +
      "Tokenı kimin kontrol ettiğini, ne kadar likiditesi olduğunu, kimlerin tuttuğunu ve son 24 saatte nasıl işlem gördüğünü kontrol edip riskleri <b>almadan önce</b> sade bir dille anlatırım.\n\n" +
      "/lang ile İngilizceye geçin · /help ayrıntılar",
    help:
      "<b>Neleri kontrol ediyorum</b>\n" +
      "• Yaratıcı yeni token basabilir veya sizinkileri dondurabilir mi?\n" +
      "• Token-2022 tuzakları: transfer ücreti, kalıcı yetkili, transfer kancası\n" +
      "• Likidite ve tokenın ne zamandır işlem gördüğü\n" +
      "• Sahiplerin dağılımı ve geliştiricinin payı\n" +
      "• Son 24 saatteki fiyat düşüşü, satış baskısı ve büyük satışlar\n" +
      "• Honeypot işareti ve GeckoTerminal güven puanı\n\n" +
      "<i>Data by CoinGecko API. Yatırım tavsiyesi değildir.</i>",
    noAddress: "Bu mesajda Solana token adresi bulamadım. Adresi veya tokenın bağlantısını yapıştırın.",
    quote: "Bu SOL, USDC veya USDT'nin kendisi. Kontrol etmek istediğiniz tokenın adresini yapıştırın.",
    working: "🔎 Kontrol ediliyor…",
    notFound: "CoinGecko'da bu token henüz yok. Çok yeni olabilir, token olmayabilir veya başka bir ağda olabilir.",
    error: "Veri alınırken bir hata oldu. Lütfen bir dakika sonra tekrar deneyin.",
    refresh: "🔄 Yenile",
    langSet: "Dil Türkçe olarak ayarlandı.",
  },
};

function keyboard(mint: string, pool: string | null, lang: Lang) {
  const kb = new InlineKeyboard().text(TEXT[lang].refresh, `r:${mint}`).row();
  kb.url("GeckoTerminal", pool ? `https://www.geckoterminal.com/solana/pools/${pool}` : `https://www.geckoterminal.com/solana/tokens/${mint}`);
  kb.url("Solscan", `https://solscan.io/token/${mint}`);
  return kb;
}

async function check(ctx: Context, mint: string, fresh: boolean, editMessageId?: number) {
  const lang = langOf(ctx);
  const t = TEXT[lang];
  const chatId = ctx.chat!.id;
  const msgId = editMessageId ?? (await ctx.reply(t.working)).message_id;
  try {
    const report = await buildReport(mint, { fresh });
    await ctx.api.editMessageText(chatId, msgId, formatReport(report, lang), {
      parse_mode: "HTML",
      reply_markup: keyboard(mint, report.mainPool, lang),
      link_preview_options: { is_disabled: true },
    });
  } catch (e) {
    const text = e instanceof TokenNotFoundError ? t.notFound : t.error;
    if (!(e instanceof TokenNotFoundError)) console.error(e);
    await ctx.api.editMessageText(chatId, msgId, text).catch(() => {});
  }
}

bot.command("start", (ctx) => ctx.reply(TEXT[langOf(ctx)].start, { parse_mode: "HTML" }));
bot.command("help", (ctx) => ctx.reply(TEXT[langOf(ctx)].help, { parse_mode: "HTML" }));
bot.command("lang", (ctx) => {
  const next: Lang = langOf(ctx) === "tr" ? "en" : "tr";
  langs.set(ctx.chat.id, next);
  return ctx.reply(TEXT[next].langSet);
});

bot.callbackQuery(/^r:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const mint = ctx.match[1]!;
  await check(ctx, mint, true, ctx.callbackQuery.message?.message_id);
});

bot.on("message:text", async (ctx) => {
  const mint = extractMint(ctx.message.text);
  const t = TEXT[langOf(ctx)];
  if (!mint) return ctx.reply(t.noAddress);
  if (isQuoteMint(mint)) return ctx.reply(t.quote);
  await check(ctx, mint, false);
});

bot.catch((err) => console.error("Bot error:", err.error));

await bot.api.setMyCommands([
  { command: "start", description: "How to use the bot" },
  { command: "help", description: "What the bot checks" },
  { command: "lang", description: "English / Türkçe" },
]);

console.log(`Bot is running (CoinGecko plan: ${config.coingeckoPlan}). Press Ctrl+C to stop.`);
bot.start();
