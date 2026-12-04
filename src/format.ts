import type { Lang } from "./config.js";
import type { Finding, Severity, Verdict } from "./risk.js";
import type { TokenReport } from "./report.js";
import type { AlertReason, Watch } from "./watch.js";

// Plain-language messages in English and Turkish. Telegram HTML parse mode.

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function usd(n: number | null | undefined): string {
  if (n === null || n === undefined) return "–";
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  if (n === 0) return "$0";
  // Plain decimals, never scientific notation: 3.84e-7 becomes $0.000000384.
  const digits = Math.min(20, Math.max(2, 2 - Math.floor(Math.log10(Math.abs(n)))));
  return `$${n.toFixed(digits)}`;
}

function age(hours: number, lang: Lang): string {
  const en = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  if (hours < 1) {
    const m = Math.max(1, Math.round(hours * 60));
    return lang === "tr" ? `${m} dakika` : en(m, "minute");
  }
  if (hours < 48) return lang === "tr" ? `${Math.round(hours)} saat` : en(Math.round(hours), "hour");
  const d = Math.round(hours / 24);
  return lang === "tr" ? `${d} gün` : `${d} days`;
}

/** 12 → "12", 31193240 → "31M" */
const ratio = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(0)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(0)}K` : n.toFixed(0));

const pct = (n: number | string) => `${Number(n).toFixed(1)}%`;

type Msg = (p: Finding["params"], lang: Lang) => string;

const T: Record<Lang, Record<Finding["id"], Msg>> = {
  en: {
    mint_authority: () => "The creator can still <b>mint new tokens</b> at any time, which can dilute your holding to zero.",
    freeze_authority: () => "The creator can <b>freeze your tokens</b>, so you might not be able to sell.",
    honeypot: () => "Flagged as a possible <b>honeypot</b>: buying may work but selling may not.",
    permanent_delegate: () => "Token-2022 <b>permanent delegate</b> is set: someone can move or burn tokens from your wallet.",
    transfer_fee: (p) => `Every transfer pays a <b>${pct(p.pct!)} fee</b> to the creator (Token-2022).`,
    default_frozen: () => "New token accounts start <b>frozen</b> by default.",
    transfer_hook: () => "Has a <b>transfer hook</b>: custom code runs on every transfer and could block sells.",
    low_liquidity: (p) => `Only <b>${usd(Number(p.usd))}</b> of liquidity. A small sell can move the price a lot, and it can be pulled.`,
    new_pool: (p, l) => `Trading started only <b>${age(Number(p.hours), l)} ago</b>. Most rug pulls happen in the first days.`,
    top10_concentration: (p) => `Top 10 wallets hold <b>${pct(p.pct!)}</b> of supply. A few sellers could crash the price. (Some may be pools or exchanges.)`,
    few_holders: (p) => `Only <b>${Number(p.count).toLocaleString("en")} holders</b>.`,
    dev_holding: (p) => `The developer wallet still holds <b>${pct(p.pct!)}</b> of supply.`,
    sell_pressure: (p) => `Heavy selling in the last 6h: <b>${p.sells} sells vs ${p.buys} buys</b>.`,
    price_crash: (p) => `Price fell <b>${pct(Math.abs(Number(p.pct)))}</b> in the last ${p.window}.`,
    whale_sells: (p) => `<b>${p.count} large sells</b> (total ${usd(Number(p.usd))}) in the last 24h.`,
    wash_volume: (p) => `24h volume is <b>${ratio(Number(p.ratio))}×</b> the liquidity. That can mean bots trading back and forth.`,
    low_gt_score: (p) => `Low GeckoTerminal trust score: <b>${Number(p.score).toFixed(0)}/100</b>.`,
    no_socials: () => "No website or social links on record.",
    authorities_revoked: () => "Mint and freeze authority are <b>revoked</b>: supply is fixed and tokens can't be frozen.",
    deep_liquidity: (p) => `Deep liquidity: <b>${usd(Number(p.usd))}</b>.`,
    established: (p) => `Trading for <b>${Math.round(Number(p.days))} days</b>.`,
    verified: () => "Token profile is verified on GeckoTerminal.",
  },
  tr: {
    mint_authority: () => "Yaratıcı hâlâ istediği zaman <b>yeni token basabilir</b>. Bu, elinizdeki tokenın değerini sıfırlayabilir.",
    freeze_authority: () => "Yaratıcı <b>tokenlarınızı dondurabilir</b>, yani satamayabilirsiniz.",
    honeypot: () => "Olası <b>honeypot</b> olarak işaretli: alabilirsiniz ama satamayabilirsiniz.",
    permanent_delegate: () => "Token-2022 <b>kalıcı yetkili</b> ayarlı: biri cüzdanınızdaki tokenları taşıyabilir veya yakabilir.",
    transfer_fee: (p) => `Her transferde yaratıcıya <b>%${Number(p.pct).toFixed(1)} ücret</b> kesiliyor (Token-2022).`,
    default_frozen: () => "Yeni token hesapları varsayılan olarak <b>donuk</b> açılıyor.",
    transfer_hook: () => "<b>Transfer kancası</b> var: her transferde özel kod çalışıyor ve satışı engelleyebilir.",
    low_liquidity: (p) => `Likidite yalnızca <b>${usd(Number(p.usd))}</b>. Küçük bir satış fiyatı çok oynatır ve likidite çekilebilir.`,
    new_pool: (p, l) => `İşlemler yalnızca <b>${age(Number(p.hours), l)} önce</b> başladı. Dolandırıcılıkların çoğu ilk günlerde olur.`,
    top10_concentration: (p) => `Arzın <b>%${Number(p.pct).toFixed(1)}</b> kadarı en büyük 10 cüzdanda. Birkaç satıcı fiyatı çökertebilir. (Bazıları havuz veya borsa olabilir.)`,
    few_holders: (p) => `Yalnızca <b>${Number(p.count).toLocaleString("tr")} sahip</b> var.`,
    dev_holding: (p) => `Arzın <b>%${Number(p.pct).toFixed(1)}</b> kadarı hâlâ geliştirici cüzdanında.`,
    sell_pressure: (p) => `Son 6 saatte yoğun satış: <b>${p.sells} satış, ${p.buys} alış</b>.`,
    price_crash: (p) => `Fiyat son ${p.window === "24h" ? "24 saatte" : "6 saatte"} <b>%${Math.abs(Number(p.pct)).toFixed(1)} düştü</b>.`,
    whale_sells: (p) => `Son 24 saatte <b>${p.count} büyük satış</b> (toplam ${usd(Number(p.usd))}).`,
    wash_volume: (p) => `24 saatlik hacim likiditenin <b>${ratio(Number(p.ratio))} katı</b>. Botların kendi aralarında işlem yaptığını gösterebilir.`,
    low_gt_score: (p) => `GeckoTerminal güven puanı düşük: <b>${Number(p.score).toFixed(0)}/100</b>.`,
    no_socials: () => "Kayıtlı web sitesi veya sosyal medya hesabı yok.",
    authorities_revoked: () => "Basım ve dondurma yetkisi <b>kaldırılmış</b>: arz sabit, tokenlar dondurulamaz.",
    deep_liquidity: (p) => `Derin likidite: <b>${usd(Number(p.usd))}</b>.`,
    established: (p) => `<b>${Math.round(Number(p.days))} gündür</b> işlem görüyor.`,
    verified: () => "Token profili GeckoTerminal'de doğrulanmış.",
  },
};

const ICON: Record<Severity, string> = { critical: "⛔", high: "🔴", medium: "🟠", low: "🟡", good: "🟢" };

const VERDICT: Record<Lang, Record<Verdict, string>> = {
  en: { high: "🔴 HIGH RISK", caution: "🟠 CAUTION", lower: "🟢 NO MAJOR RED FLAGS" },
  tr: { high: "🔴 YÜKSEK RİSK", caution: "🟠 DİKKAT", lower: "🟢 BÜYÜK BİR TEHLİKE İŞARETİ YOK" },
};

const L = {
  en: {
    price: "Price",
    liq: "Liquidity",
    holders: "Holders",
    age: "Trading for",
    risks: "What to watch",
    good: "Good signs",
    none: "No red flags found in the data we checked.",
    disclaimer: "Automated check, not financial advice. A clean report does not mean a token is safe.",
    attribution: "Data by CoinGecko API · onchain checks via Solana RPC",
  },
  tr: {
    price: "Fiyat",
    liq: "Likidite",
    holders: "Sahip sayısı",
    age: "İşlem süresi",
    risks: "Dikkat edilmesi gerekenler",
    good: "İyi işaretler",
    none: "Kontrol ettiğimiz verilerde tehlike işareti bulunamadı.",
    disclaimer: "Otomatik kontroldür, yatırım tavsiyesi değildir. Temiz rapor tokenın güvenli olduğu anlamına gelmez.",
    attribution: "Data by CoinGecko API · zincir üstü kontroller Solana RPC ile",
  },
};

export function formatReport(r: TokenReport, lang: Lang): string {
  const t = L[lang];
  const { risk } = r;
  const fx = risk.facts;
  const bad = risk.findings.filter((f) => f.severity !== "good");
  const good = risk.findings.filter((f) => f.severity === "good");

  const lines: string[] = [];
  lines.push(`<b>${esc(r.name)}</b> (${esc(r.symbol.toUpperCase())})`);
  lines.push(`<code>${r.mint}</code>`);
  lines.push("");
  lines.push(`<b>${VERDICT[lang][risk.verdict]}</b> · ${risk.score}/100`);
  lines.push("");
  const change = fx.priceChange24h !== null ? ` (${fx.priceChange24h >= 0 ? "+" : ""}${fx.priceChange24h.toFixed(1)}% 24h)` : "";
  lines.push(`${t.price}: ${usd(fx.priceUsd)}${change}`);
  lines.push(`${t.liq}: ${usd(fx.liquidityUsd)}`);
  if (fx.holders !== null) lines.push(`${t.holders}: ${fx.holders.toLocaleString(lang)}`);
  if (fx.oldestPoolAgeHours !== null) lines.push(`${t.age}: ${age(fx.oldestPoolAgeHours, lang)}`);
  lines.push("");

  if (bad.length) {
    lines.push(`<b>${t.risks}</b>`);
    for (const f of bad) lines.push(`${ICON[f.severity]} ${T[lang][f.id](f.params, lang)}`);
  } else {
    lines.push(t.none);
  }
  if (good.length) {
    lines.push("");
    lines.push(`<b>${t.good}</b>`);
    for (const f of good) lines.push(`${ICON.good} ${T[lang][f.id](f.params, lang)}`);
  }
  lines.push("");
  lines.push(`<i>${t.disclaimer}</i>`);
  lines.push(`<i>${t.attribution}</i>`);
  return lines.join("\n");
}

const SHORT = {
  en: { more: (n: number) => `+${n} more in the full report`, none: "No red flags in the data we checked." },
  tr: { more: (n: number) => `Tam raporda ${n} madde daha var`, none: "Kontrol ettiğimiz verilerde tehlike işareti yok." },
};

/** Short version for group chats: verdict, two numbers and the top two risks. */
export function formatCompact(r: TokenReport, lang: Lang): string {
  const { risk } = r;
  const fx = risk.facts;
  const bad = risk.findings.filter((f) => f.severity !== "good");
  const lines = [`<b>${esc(r.symbol.toUpperCase())}</b> · <b>${VERDICT[lang][risk.verdict]}</b> · ${risk.score}/100`];
  const facts = [`💧 ${usd(fx.liquidityUsd)}`];
  if (fx.oldestPoolAgeHours !== null) facts.push(`⏱ ${age(fx.oldestPoolAgeHours, lang)}`);
  lines.push(facts.join(" · "));
  if (bad.length) {
    for (const f of bad.slice(0, 2)) lines.push(`${ICON[f.severity]} ${T[lang][f.id](f.params, lang)}`);
    if (bad.length > 2) lines.push(`<i>${SHORT[lang].more(bad.length - 2)}</i>`);
  } else {
    lines.push(SHORT[lang].none);
  }
  lines.push(`<i>${L[lang].attribution}</i>`);
  return lines.join("\n");
}

const ALERT = {
  en: {
    title: "🚨 <b>RUG WATCH ALERT</b>",
    liquidity_drop: (a: Extract<AlertReason, { id: "liquidity_drop" }>) =>
      `Liquidity fell from <b>${usd(a.fromUsd)}</b> to <b>${usd(a.toUsd)}</b> (−${Math.round((1 - a.toUsd / a.fromUsd) * 100)}%). This is how a rug pull looks.`,
    score_drop: (a: Extract<AlertReason, { id: "score_drop" }>) => `Risk score dropped from <b>${a.from}</b> to <b>${a.to}</b>.`,
    verdict_worse: (a: Extract<AlertReason, { id: "verdict_worse" }>) =>
      `Verdict changed: ${VERDICT.en[a.from]} → <b>${VERDICT.en[a.to]}</b>.`,
    new_critical: (a: Extract<AlertReason, { id: "new_critical" }>, lang: Lang) =>
      `New danger: ${T[lang][a.findingId as Finding["id"]]?.({}, lang) ?? a.findingId}`,
    footer: "Watching since",
  },
  tr: {
    title: "🚨 <b>RUG TAKİBİ UYARISI</b>",
    liquidity_drop: (a: Extract<AlertReason, { id: "liquidity_drop" }>) =>
      `Likidite <b>${usd(a.fromUsd)}</b> seviyesinden <b>${usd(a.toUsd)}</b> seviyesine düştü (−%${Math.round((1 - a.toUsd / a.fromUsd) * 100)}). Rug pull tam olarak böyle görünür.`,
    score_drop: (a: Extract<AlertReason, { id: "score_drop" }>) => `Risk puanı <b>${a.from}</b> puandan <b>${a.to}</b> puana düştü.`,
    verdict_worse: (a: Extract<AlertReason, { id: "verdict_worse" }>) =>
      `Sonuç değişti: ${VERDICT.tr[a.from]} → <b>${VERDICT.tr[a.to]}</b>.`,
    new_critical: (a: Extract<AlertReason, { id: "new_critical" }>, lang: Lang) =>
      `Yeni tehlike: ${T[lang][a.findingId as Finding["id"]]?.({}, lang) ?? a.findingId}`,
    footer: "Takip başlangıcı",
  },
};

/** Message sent to a chat when a watched token gets worse. */
export function formatAlert(w: Watch, r: TokenReport, reasons: AlertReason[], lang: Lang): string {
  const a = ALERT[lang];
  const lines = [a.title, "", `<b>${esc(r.name)}</b> (${esc(r.symbol.toUpperCase())})`, `<code>${r.mint}</code>`, ""];
  for (const x of reasons) {
    if (x.id === "liquidity_drop") lines.push(`⛔ ${a.liquidity_drop(x)}`);
    else if (x.id === "score_drop") lines.push(`🔴 ${a.score_drop(x)}`);
    else if (x.id === "verdict_worse") lines.push(`🔴 ${a.verdict_worse(x)}`);
    else lines.push(`⛔ ${a.new_critical(x, lang)}`);
  }
  lines.push("");
  lines.push(`<b>${VERDICT[lang][r.risk.verdict]}</b> · ${r.risk.score}/100`);
  lines.push(`<i>${a.footer}: ${w.since.slice(0, 16).replace("T", " ")} UTC</i>`);
  lines.push(`<i>${L[lang].attribution}</i>`);
  return lines.join("\n");
}

const NEW = {
  en: { title: "🆕 <b>Newest Solana tokens, checked</b>", empty: "No new tokens right now. Try again in a minute.", hint: "Tap a token for the full report." },
  tr: { title: "🆕 <b>En yeni Solana tokenları, kontrol edildi</b>", empty: "Şu an yeni token yok. Bir dakika sonra tekrar deneyin.", hint: "Tam rapor için bir tokena dokunun." },
};

/** Compact list for /new: one line per token with verdict, score, age and liquidity. */
export function formatNewList(reports: TokenReport[], lang: Lang): string {
  const n = NEW[lang];
  if (!reports.length) return n.empty;
  const lines = [n.title, ""];
  for (const r of reports) {
    const fx = r.risk.facts;
    const icon = VERDICT[lang][r.risk.verdict].split(" ")[0];
    const ageTxt = fx.oldestPoolAgeHours !== null ? age(fx.oldestPoolAgeHours, lang) : "–";
    lines.push(`${icon} <b>${esc(r.symbol.toUpperCase())}</b> · ${r.risk.score}/100 · ${ageTxt} · ${usd(fx.liquidityUsd)}`);
    const worst = r.risk.findings.find((f) => f.severity !== "good");
    if (worst) lines.push(`   ${ICON[worst.severity]} ${toPlainText(T[lang][worst.id](worst.params, lang))}`);
  }
  lines.push("");
  lines.push(`<i>${n.hint}</i>`);
  lines.push(`<i>${L[lang].attribution}</i>`);
  return lines.join("\n");
}

/** Strips Telegram HTML for terminal output. */
export function toPlainText(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}
