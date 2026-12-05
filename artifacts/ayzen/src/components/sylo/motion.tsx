/**
 * components/sylo/motion.tsx — small motion helpers for Sylo.
 * Count-up numbers that respect prefers-reduced-motion and only run once per mount.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** Splits "+$1,234.50%" into prefix / number / suffix. Returns null when there is no number to animate. */
function split(v: string): { pre: string; num: number; dec: number; comma: boolean; post: string } | null {
  const m = /^([^\d-]*-?)(\d[\d,]*)(\.\d+)?(.*)$/.exec(v.trim());
  if (!m) return null;
  const digits = m[2].replace(/,/g, "") + (m[3] ?? "");
  const num = Number(digits);
  if (!Number.isFinite(num)) return null;
  return { pre: m[1], num, dec: m[3] ? m[3].length - 1 : 0, comma: m[2].includes(","), post: m[4] };
}

const ease = (t: number) => 1 - Math.pow(1 - t, 3);

export function useCountUp(target: number, ms = 700): number {
  const [v, setV] = useState(() => (prefersReducedMotion() ? target : 0));
  const first = useRef(true);
  useEffect(() => {
    if (prefersReducedMotion()) { setV(target); return; }
    const from = first.current ? 0 : v;
    first.current = false;
    let raf = 0; const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      setV(from + (target - from) * ease(p));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, ms]);
  return v;
}

function Counting({ pre, num, dec, comma, post }: NonNullable<ReturnType<typeof split>>) {
  const v = useCountUp(num);
  const body = comma || Math.abs(num) >= 10000
    ? v.toLocaleString(undefined, { minimumFractionDigits: dec, maximumFractionDigits: dec })
    : v.toFixed(dec);
  return <span className="sx-num">{pre}{body}{post}</span>;
}

/** Renders strings/numbers with a count-up when they contain a number; anything else passes through. */
export function CountValue({ value }: { value: ReactNode }) {
  if (typeof value === "number") return <Counting pre="" num={value} dec={Number.isInteger(value) ? 0 : 2} comma={false} post="" />;
  if (typeof value === "string") { const p = split(value); if (p) return <Counting {...p} />; }
  return <>{value}</>;
}
