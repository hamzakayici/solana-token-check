import React from "react";
import { AbsoluteFill, Sequence, interpolate, useCurrentFrame } from "remotion";
import { C, MONO } from "./theme";
import { enter, fadeUp } from "./anim";
import { Bg, H, Hl, Point, Split, Step } from "./ui";
import { Phone, type Msg } from "./Phone";
import { BOIS_REPORT, BONK_MINT, BONK_REPORT, GOBLIN_ALERT, GOBLIN_MINT, GOBLIN_WATCHED, NEW_LIST } from "./data";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// ---------------- 1. Hook ----------------
const TICKER = ["MGOAT", "DICE", "TOAD", "SPETER", "BOIS", "AILEDGER", "WEIRDCAT", "MMRICH", "WAWA", "BPCATE"];

export const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <Bg>
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", textAlign: "center", padding: 120 }}>
        <div style={{ ...fadeUp(frame, 0), fontSize: 92, fontWeight: 800, letterSpacing: -2 }}>New Solana tokens launch every minute.</div>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 18, marginTop: 60, maxWidth: 1500 }}>
          {TICKER.map((t, i) => (
            <div
              key={t}
              style={{
                ...fadeUp(frame, 20 + i * 6, 20, 12),
                fontFamily: MONO,
                fontSize: 36,
                padding: "12px 24px",
                borderRadius: 14,
                background: C.bg2,
                border: `2px solid ${frame > 100 ? C.red : "#26304F"}`,
                color: frame > 100 ? "#FFB4B4" : "#DCE2F2",
              }}
            >
              ${t} <span style={{ color: C.dim, fontSize: 26 }}>· 1 min old</span>
            </div>
          ))}
        </div>
        <div style={{ ...fadeUp(frame, 100), fontSize: 84, fontWeight: 800, marginTop: 70 }}>
          Many of them are <Hl color={C.red}>traps.</Hl>
        </div>
      </AbsoluteFill>
    </Bg>
  );
};

// ---------------- 2. Problem ----------------
const FACTS = ["Mint authority", "Freeze authority", "Token-2022 extensions", "Liquidity depth", "Pool age", "Top-10 holders", "Dev wallet", "Whale sells", "Wash volume"];

export const Problem: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <Bg>
      <AbsoluteFill style={{ padding: "130px 140px" }}>
        <H>
          The facts that decide if you can <Hl color={C.orange}>ever sell again</Hl>
          <br />
          are spread across tools built for experts.
        </H>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 22, marginTop: 80 }}>
          {FACTS.map((f, i) => (
            <div
              key={f}
              style={{
                ...fadeUp(frame, 40 + i * 9, 30),
                fontSize: 40,
                padding: "18px 30px",
                borderRadius: 16,
                background: C.bg2,
                border: "2px solid #26304F",
                color: "#DCE2F2",
                fontFamily: MONO,
                rotate: `${((i * 37) % 7) - 3}deg`,
              }}
            >
              {f}
            </div>
          ))}
        </div>
        <div style={{ ...fadeUp(frame, 160), fontSize: 48, marginTop: 70, color: C.dim }}>
          Most buyers check a chart and a Telegram group, then buy.
        </div>
      </AbsoluteFill>
    </Bg>
  );
};

// ---------------- 3. Intro ----------------
export const Intro: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <Bg>
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", textAlign: "center" }}>
        <div
          style={{
            width: 190,
            height: 190,
            borderRadius: 48,
            background: `linear-gradient(135deg, ${C.sol1}, ${C.sol2})`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 110,
            scale: interpolate(enter(frame, 0, 24), [0, 1], [0.6, 1]),
            opacity: enter(frame, 0, 14),
          }}
        >
          🛡️
        </div>
        <div style={{ ...fadeUp(frame, 12), fontSize: 120, fontWeight: 900, letterSpacing: -3, marginTop: 40 }}>Solana Token Check</div>
        <div style={{ ...fadeUp(frame, 30), fontSize: 52, color: "#DCE2F2", marginTop: 18, maxWidth: 1400 }}>
          A Telegram bot that explains a token's risks in <Hl>plain language</Hl>, <b>before you buy.</b>
        </div>
        <div style={{ ...fadeUp(frame, 60), fontSize: 40, color: C.dim, marginTop: 40, fontFamily: MONO }}>@solana_tokencheck_bot · English & Türkçe</div>
      </AbsoluteFill>
    </Bg>
  );
};

// ---------------- 4-6. Demo: one continuous chat, three chapters ----------------
const BTN_REPORT = [["🔄 Refresh", "👁 Watch"], ["GeckoTerminal ↗", "Solscan ↗"]];

// Chapter start frames inside the Demo scene.
export const CH = { check: 0, scan: 360, watch: 840, end: 1380 };

const LiquidityDrop: React.FC<{ at: number }> = ({ at }) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [at, at + 150], [0, 1], clamp);
  const minutes = Math.round(t * 17);
  const liq = t < 0.82 ? 80100 * (1 - Math.pow(t / 0.82, 6) * 0.15) : interpolate(t, [0.82, 0.9], [68000, 0.000926], clamp);
  const pulled = t >= 0.9;
  const hh = 12;
  const mm = 38 + minutes;
  return (
    <div style={{ ...fadeUp(frame, at - 10, 24), marginTop: 50, display: "flex", gap: 40 }}>
      <div style={{ background: C.bg2, borderRadius: 20, padding: "24px 34px", border: "2px solid #26304F" }}>
        <div style={{ fontSize: 28, color: C.dim }}>Time (UTC)</div>
        <div style={{ fontSize: 64, fontWeight: 800, fontFamily: MONO }}>
          {hh}:{String(mm).padStart(2, "0")}
        </div>
      </div>
      <div
        style={{
          background: pulled ? "#3A0F14" : C.bg2,
          borderRadius: 20,
          padding: "24px 34px",
          border: `2px solid ${pulled ? C.red : "#26304F"}`,
          minWidth: 380,
        }}
      >
        <div style={{ fontSize: 28, color: C.dim }}>Pool liquidity</div>
        <div style={{ fontSize: 64, fontWeight: 800, fontFamily: MONO, color: pulled ? C.red : C.text }}>
          {pulled ? "$0.0009" : `$${(liq / 1000).toFixed(1)}K`}
        </div>
      </div>
    </div>
  );
};


/** Left-hand text for one chapter, fading in at its start and out at its end. */
const Chapter: React.FC<{ from: number; to: number; children: React.ReactNode }> = ({ from, to, children }) => {
  const frame = useCurrentFrame();
  const out = to === CH.end ? 1 : interpolate(frame, [to - 12, to], [1, 0], clamp);
  if (frame < from || frame >= to) return null;
  return (
    <Sequence from={from} durationInFrames={to - from} layout="none">
      <div style={{ opacity: out }}>{children}</div>
    </Sequence>
  );
};

const LeftCheck: React.FC = () => (
  <>
    <Step n="01" label="INSTANT CHECK" />
    <H at={6}>
      Paste an address or a link.
      <br />
      Get a <Hl>verdict in seconds.</Hl>
    </H>
    <Point at={90} icon="⚖️">A score out of 100 and a clear verdict</Point>
    <Point at={150} icon="💬">Every reason written for normal people</Point>
    <Point at={210} icon="🔗">Works with pump.fun, DexScreener, Birdeye, Jupiter links</Point>
    <Point at={270} icon="🛟">Never says "safe": the best result is "no major red flags"</Point>
  </>
);

const LeftScan: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <>
      <Step n="02" label="/new · SCAN NEW LAUNCHES" />
      <H at={6}>
        See the traps <Hl color={C.orange}>before they trend.</Hl>
      </H>
      <Point at={90} icon="🆕">Pulls the newest pools from CoinGecko's new_pools feed</Point>
      <Point at={150} icon="🔴">Runs the full check on each token, live</Point>
      <Point at={300} icon="👆">Tap any token for the full report</Point>
      <div style={{ ...fadeUp(frame, 380, 24), marginTop: 50, fontSize: 36, color: C.dim }}>
        Real scan, 4 Dec 2026: 5 of 5 brand-new tokens flagged high risk.
      </div>
    </>
  );
};

const LeftWatch: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <>
      <Step n="03" label="👁 RUG WATCH" />
      <H at={6}>
        Bought already? We <Hl>keep watching.</Hl>
      </H>
      <Point at={80} icon="⏱">Re-checks every 3 minutes for 7 days</Point>
      <Point at={130} icon="🚨">Alerts when liquidity is pulled, the verdict worsens or a new mint/freeze power appears</Point>
      <LiquidityDrop at={180} />
      <div style={{ ...fadeUp(frame, 380, 24), marginTop: 36, fontSize: 32, color: C.dim }}>
        Replay of a real rug, 4 Dec 2026: "Openai Goblin" went from $80.1K liquidity to almost zero in 17 minutes.
      </div>
    </>
  );
};

const S = CH.scan;
const W = CH.watch;
const DEMO_MSGS: Msg[] = [
  // Chapter 1: instant check
  { from: "user", at: 20, html: BONK_MINT },
  { from: "bot", at: 40, replaceAt: 75, placeholder: "🔎 Checking…", html: BONK_REPORT, buttons: BTN_REPORT },
  // Chapter 2: /new
  { from: "user", at: S + 20, html: "/new" },
  {
    from: "bot",
    at: S + 36,
    replaceAt: S + 80,
    placeholder: "🔎 Checking the newest Solana tokens…",
    html: NEW_LIST,
    buttons: [["🔎 MGOAT", "🔎 DICE"], ["🔎 TOAD", "🔎 SPETER"], ["🔎 BOIS"]],
    tap: { row: 2, col: 0, at: S + 250 },
  },
  { from: "bot", at: S + 268, replaceAt: S + 300, placeholder: "🔎 Checking…", html: BOIS_REPORT, buttons: BTN_REPORT },
  // Chapter 3: rug watch
  { from: "user", at: W + 20, html: `/watch ${GOBLIN_MINT}` },
  { from: "bot", at: W + 45, html: GOBLIN_WATCHED, buttons: [["✋ Stop watching"]] },
  { from: "bot", at: W + 330, html: GOBLIN_ALERT, buttons: BTN_REPORT },
];

export const Demo: React.FC = () => {
  const frame = useCurrentFrame();
  const flash = interpolate(frame, [W + 330, W + 340, W + 360], [0, 0.3, 0], clamp);
  return (
    <Bg>
      <Split
        left={
          <>
            <Chapter from={CH.check} to={CH.scan}>
              <LeftCheck />
            </Chapter>
            <Chapter from={CH.scan} to={CH.watch}>
              <LeftScan />
            </Chapter>
            <Chapter from={CH.watch} to={CH.end}>
              <LeftWatch />
            </Chapter>
          </>
        }
        right={<Phone msgs={DEMO_MSGS} scale={0.94} />}
      />
      <AbsoluteFill style={{ background: C.red, opacity: flash, pointerEvents: "none" }} />
    </Bg>
  );
};

// ---------------- 7. How it works ----------------
const Box: React.FC<{ title: string; color: string; lines: string[]; at: number; width?: number }> = ({ title, color, lines, at, width = 560 }) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ ...fadeUp(frame, at, 30), width, background: C.bg2, borderRadius: 24, padding: "30px 34px", border: `3px solid ${color}` }}>
      <div style={{ fontSize: 40, fontWeight: 800, color, marginBottom: 18 }}>{title}</div>
      {lines.map((l, i) => (
        <div key={i} style={{ ...fadeUp(frame, at + 12 + i * 8, 14), fontSize: 27, fontFamily: MONO, color: "#DCE2F2", marginTop: 10, lineHeight: 1.3 }}>
          {l}
        </div>
      ))}
    </div>
  );
};

const Arrow: React.FC<{ at: number }> = ({ at }) => {
  const frame = useCurrentFrame();
  return <div style={{ fontSize: 80, color: C.dim, opacity: enter(frame, at, 14), margin: "0 20px" }}>→</div>;
};

export const How: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <Bg>
      <AbsoluteFill style={{ padding: "110px 100px" }}>
        <Step n="04" label="HOW IT WORKS" />
        <div style={{ display: "flex", alignItems: "center", marginTop: 30 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 30 }}>
            <Box
              title="CoinGecko API · onchain"
              color={C.cg}
              at={20}
              lines={["/tokens/{addr}/info", "/tokens/{addr}", "/tokens/{addr}/pools", "/pools/{pool}/trades", "/new_pools"]}
            />
            <Box title="Solana RPC" color={C.sol1} at={90} lines={["getAccountInfo (jsonParsed)", "mint & freeze authority", "Token-2022 extensions"]} />
          </div>
          <Arrow at={160} />
          <Box
            title="Risk engine"
            color={C.orange}
            at={175}
            width={470}
            lines={["20+ checks", "severity per finding", "score / 100", "critical → capped at 25", "young token → capped"]}
          />
          <Arrow at={250} />
          <Box title="Plain language" color={C.sol2} at={265} width={360} lines={["English 🇬🇧", "Türkçe 🇹🇷", "alerts & /new"]} />
        </div>
        <div style={{ ...fadeUp(frame, 330, 20), marginTop: 50, fontSize: 38, color: C.dim }}>
          TypeScript · grammY · 24 unit tests · MIT licensed · <span style={{ color: C.cg }}>Data by CoinGecko API</span>
        </div>
      </AbsoluteFill>
    </Bg>
  );
};

// ---------------- 8. Outro ----------------
export const Outro: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <Bg>
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", textAlign: "center" }}>
        <div style={{ ...fadeUp(frame, 0), fontSize: 130, fontWeight: 900, letterSpacing: -3 }}>
          Check <Hl>before</Hl> you buy.
        </div>
        <div style={{ ...fadeUp(frame, 25), marginTop: 60, fontSize: 56, fontFamily: MONO }}>t.me/solana_tokencheck_bot</div>
        <div style={{ ...fadeUp(frame, 40), marginTop: 20, fontSize: 44, fontFamily: MONO, color: C.dim }}>
          github.com/hamzakayici/solana-token-check
        </div>
        <div style={{ ...fadeUp(frame, 70), marginTop: 80, fontSize: 34, color: C.dim }}>
          <span style={{ color: C.cg, fontWeight: 700 }}>Data by CoinGecko API</span> · Built on Solana · Long Tail Hackathon 2026
        </div>
        <div style={{ ...fadeUp(frame, 90), marginTop: 20, fontSize: 28, color: "#6B7697" }}>Automated check, not financial advice.</div>
      </AbsoluteFill>
    </Bg>
  );
};
