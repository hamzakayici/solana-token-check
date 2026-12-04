import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { C, FONT } from "./theme";
import { enter, fadeUp } from "./anim";

export const Bg: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(1200px 800px at ${interpolate(frame, [0, 600], [20, 35])}% 10%, #1A1F4A 0%, ${C.bg} 60%)`,
        fontFamily: FONT,
        color: C.text,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

export const Step: React.FC<{ n: string; label: string; at?: number }> = ({ n, label, at = 0 }) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ ...fadeUp(frame, at), display: "flex", alignItems: "center", gap: 18, marginBottom: 28 }}>
      <div
        style={{
          background: `linear-gradient(135deg, ${C.sol1}, ${C.sol2})`,
          color: "#0A0F1E",
          fontWeight: 800,
          fontSize: 30,
          padding: "8px 18px",
          borderRadius: 12,
        }}
      >
        {n}
      </div>
      <div style={{ fontSize: 34, color: C.dim, fontWeight: 600, letterSpacing: 1 }}>{label}</div>
    </div>
  );
};

export const H: React.FC<{ children: React.ReactNode; at?: number; size?: number }> = ({ children, at = 0, size = 76 }) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ ...fadeUp(frame, at), fontSize: size, fontWeight: 800, lineHeight: 1.08, letterSpacing: -1.5 }}>{children}</div>
  );
};

export const Point: React.FC<{ children: React.ReactNode; at: number; icon?: string }> = ({ children, at, icon = "→" }) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ ...fadeUp(frame, at, 24), display: "flex", gap: 18, fontSize: 40, lineHeight: 1.3, marginTop: 26, color: "#DCE2F2" }}>
      <span style={{ minWidth: 50 }}>{icon}</span>
      <span>{children}</span>
    </div>
  );
};

/** Text panel on the left, phone on the right. */
export const Split: React.FC<{ left: React.ReactNode; right: React.ReactNode }> = ({ left, right }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ flexDirection: "row", alignItems: "center", padding: "0 120px" }}>
      <div style={{ flex: 1, paddingRight: 60 }}>{left}</div>
      <div style={{ width: 620, display: "flex", justifyContent: "center", opacity: enter(frame, 0, 20), translate: `${(1 - enter(frame, 0, 24)) * 80}px 0px` }}>
        {right}
      </div>
    </AbsoluteFill>
  );
};

export const Hl: React.FC<{ children: React.ReactNode; color?: string }> = ({ children, color = C.sol2 }) => (
  <span style={{ color }}>{children}</span>
);
