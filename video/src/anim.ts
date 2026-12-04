import { Easing, interpolate } from "remotion";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
export const ease = Easing.bezier(0.16, 1, 0.3, 1);

/** 0→1 over `dur` frames starting at `start`. */
export const enter = (frame: number, start: number, dur = 18) =>
  interpolate(frame, [start, start + dur], [0, 1], { ...clamp, easing: ease });

export const fadeUp = (frame: number, start: number, dist = 40, dur = 18) => ({
  opacity: enter(frame, start, dur),
  translate: `0px ${(1 - enter(frame, start, dur)) * dist}px`,
});
