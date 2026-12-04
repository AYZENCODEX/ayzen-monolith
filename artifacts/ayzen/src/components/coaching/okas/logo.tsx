import { useId } from "react";

/** okass mark: open book + growth arrow. Tuned for the dark console surface. */
export function OkassMark({ size = 30 }: { size?: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="20 30 160 150" role="img" aria-label="okass" style={{ flex: "0 0 auto" }}>
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2FB872" />
          <stop offset="1" stopColor="#17895A" />
        </linearGradient>
        <linearGradient id={`${id}a`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#5FCF2E" />
          <stop offset="1" stopColor="#B8F23C" />
        </linearGradient>
      </defs>
      <g fill="none" strokeWidth="12" strokeLinejoin="round" strokeLinecap="round">
        <path d="M38 50 V138 C72 138 90 145 100 162 C110 145 128 138 162 138 V114" stroke={`url(#${id}g)`} />
        <path d="M38 50 L100 102" stroke={`url(#${id}g)`} />
        <path d="M100 102 L158 54" stroke={`url(#${id}a)`} />
        <path d="M130 50 H162 V82" stroke={`url(#${id}a)`} />
      </g>
    </svg>
  );
}
