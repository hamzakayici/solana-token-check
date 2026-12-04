import React from "react";
import { useCurrentFrame } from "remotion";
import { C, FONT, MONO } from "./theme";
import { enter } from "./anim";

export type Msg = {
  from: "user" | "bot";
  at: number; // frame it appears
  html: string;
  buttons?: string[][];
  /** Frame at which a "Checking…" placeholder is replaced by `html`. */
  replaceAt?: number;
  placeholder?: string;
  /** Index of a button to highlight as "tapped" and the frame. */
  tap?: { row: number; col: number; at: number };
};

const css = `
.tg b { font-weight: 700; }
.tg i { font-style: italic; color: #A9B6C8; }
.tg code { font-family: ${MONO}; font-size: 0.86em; color: #7FD4FF; word-break: break-all; }
`;

const Bubble: React.FC<{ m: Msg }> = ({ m }) => {
  const frame = useCurrentFrame();
  const p = enter(frame, m.at, 12);
  const showReal = m.replaceAt === undefined || frame >= m.replaceAt;
  const html = showReal ? m.html : m.placeholder ?? "🔎 Checking…";
  const isUser = m.from === "user";
  // Grow smoothly instead of jumping: first when the bubble appears, again when the
  // "Checking…" placeholder is swapped for the full report.
  const grow = m.replaceAt !== undefined && showReal ? enter(frame, m.replaceAt, 16) : 1;
  const maxH = m.replaceAt !== undefined && showReal ? 70 + grow * 1300 : 70 + p * 1300;
  return (
    <div
      style={{
        alignSelf: isUser ? "flex-end" : "flex-start",
        maxWidth: isUser ? "86%" : "94%",
        opacity: p,
        marginTop: 12 * p,
        maxHeight: maxH,
        overflow: "hidden",
        flexShrink: 0,
      }}
    >
      <div
        className="tg"
        style={{
          background: isUser ? C.tgUser : C.tgBot,
          color: C.text,
          borderRadius: 18,
          borderBottomRightRadius: isUser ? 4 : 18,
          borderBottomLeftRadius: isUser ? 18 : 4,
          padding: "12px 16px",
          fontSize: 21,
          lineHeight: 1.38,
          whiteSpace: "pre-wrap",
          overflowWrap: "anywhere",
          fontFamily: FONT,
        }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {showReal && m.buttons ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
          {m.buttons.map((row, ri) => (
            <div key={ri} style={{ display: "flex", gap: 6 }}>
              {row.map((b, ci) => {
                const tapped = m.tap && m.tap.row === ri && m.tap.col === ci && frame >= m.tap.at && frame < m.tap.at + 14;
                return (
                  <div
                    key={ci}
                    style={{
                      flex: 1,
                      background: tapped ? "#3A5A7A" : C.tgButton,
                      color: C.text,
                      borderRadius: 10,
                      padding: "10px 8px",
                      textAlign: "center",
                      fontSize: 19,
                      fontWeight: 600,
                      fontFamily: FONT,
                      scale: tapped ? 0.96 : 1,
                    }}
                  >
                    {b}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export const Phone: React.FC<{ msgs: Msg[]; scale?: number }> = ({ msgs, scale = 1 }) => {
  const frame = useCurrentFrame();
  const visible = msgs.filter((m) => frame >= m.at);
  return (
    <div
      style={{
        width: 600,
        height: 1000,
        borderRadius: 48,
        background: C.tgBg,
        border: "10px solid #1E2638",
        boxShadow: "0 40px 120px rgba(0,0,0,0.55)",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        scale,
        fontFamily: FONT,
      }}
    >
      <style>{css}</style>
      <div style={{ background: C.tgHeader, padding: "22px 24px", display: "flex", alignItems: "center", gap: 16 }}>
        <div
          style={{
            width: 52,
            height: 52,
            borderRadius: 26,
            background: `linear-gradient(135deg, ${C.sol1}, ${C.sol2})`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 28,
          }}
        >
          🛡️
        </div>
        <div>
          <div style={{ color: C.text, fontSize: 24, fontWeight: 700 }}>Solana Token Check</div>
          <div style={{ color: C.dim, fontSize: 18 }}>bot</div>
        </div>
      </div>
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          padding: "0 18px 18px",
          overflow: "hidden",
        }}
      >
        {visible.map((m, i) => (
          <Bubble key={i} m={m} />
        ))}
      </div>
      <div
        style={{
          background: C.tgHeader,
          padding: "16px 22px",
          color: C.dim,
          fontSize: 20,
          display: "flex",
          justifyContent: "space-between",
        }}
      >
        <span>Message</span>
        <span>🎤</span>
      </div>
    </div>
  );
};
