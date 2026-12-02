import type { FieldDef } from "./types";

/** In-game info a game account carries. Stored together as JSON in game_entries.game_info. */
export const GAME_INFO: { key: string; label: string; placeholder: string; type?: "text" | "number" }[] = [
  { key: "weapons", label: "Weapons", placeholder: "AK Dragon, M4 Howl…" },
  { key: "skins", label: "Skins", placeholder: "Skin / outfit names" },
  { key: "characters", label: "Characters / agents", placeholder: "Jett, Reyna…" },
  { key: "region", label: "Server / region", placeholder: "Asia, EU…" },
  { key: "hours", label: "Hours played", placeholder: "0", type: "number" },
  { key: "inventoryValue", label: "Inventory value ($)", placeholder: "0", type: "number" },
  { key: "items", label: "Other items", placeholder: "Pets, emotes, currency…" },
];

export const GAME_INFO_FIELDS: FieldDef[] = GAME_INFO.map((g) => ({
  key: `gi_${g.key}`, label: g.label, type: (g.type ?? "text") as FieldDef["type"], placeholder: g.placeholder,
}) as FieldDef);

export const parseGameInfo = (raw: unknown): Record<string, string> => {
  try { const o = typeof raw === "string" ? JSON.parse(raw) : raw; return o && typeof o === "object" ? (o as Record<string, string>) : {}; } catch { return {}; }
};

/** Form values (gi_*) → JSON text for the API. */
export const gameInfoJson = (v: Record<string, unknown>): string =>
  JSON.stringify(Object.fromEntries(GAME_INFO.map((g) => [g.key, String(v[`gi_${g.key}`] ?? "").trim()]).filter(([, x]) => x)));
