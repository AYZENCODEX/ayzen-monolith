/**
 * Phase 5 — WhatsApp Cloud API adapter.
 *
 * The only place that talks to Meta. Everything else goes through `sendWhatsapp`, which returns a structured result
 * instead of throwing, so a provider outage can never take the worker down with it.
 *
 * Configuration (Render env, never committed):
 *   COACHING_WA_TOKEN      permanent system-user access token
 *   COACHING_WA_PHONE_ID   the business phone number id
 *   COACHING_WA_API_VERSION optional, defaults to v21.0
 *
 * With no credentials configured the provider is "not configured": the worker marks the message `skipped` with a clear
 * reason instead of pretending it was delivered.
 */

export type SendResult =
  | { ok: true; providerId: string | null }
  | { ok: false; error: string; retryable: boolean; notConfigured?: boolean };

export function whatsappConfig(): { token: string; phoneId: string; version: string } | null {
  const token = process.env.COACHING_WA_TOKEN?.trim();
  const phoneId = process.env.COACHING_WA_PHONE_ID?.trim();
  if (!token || !phoneId) return null;
  return { token, phoneId, version: process.env.COACHING_WA_API_VERSION?.trim() || "v21.0" };
}

export function whatsappConfigured(): boolean {
  return whatsappConfig() !== null;
}

/** Send a plain text message. Numbers must already be in E.164 without "+" (see normalizeBdPhone). */
export async function sendWhatsapp(to: string, body: string): Promise<SendResult> {
  const cfg = whatsappConfig();
  if (!cfg) return { ok: false, error: "whatsapp_not_configured", retryable: false, notConfigured: true };

  const url = `https://graph.facebook.com/${cfg.version}/${cfg.phoneId}/messages`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: { preview_url: false, body },
      }),
      signal: AbortSignal.timeout(12000),
    });
    const raw = await res.text();
    let parsed: { messages?: { id?: string }[]; error?: { message?: string; code?: number } } = {};
    try {
      parsed = raw ? JSON.parse(raw) : {};
    } catch {
      // non-JSON body: keep the text below
    }
    if (res.ok) {
      return { ok: true, providerId: parsed.messages?.[0]?.id ?? null };
    }
    const detail = parsed.error?.message || raw.slice(0, 200) || `http_${res.status}`;
    // 429 and 5xx are worth retrying; a 4xx (bad token, opted-out number) is not.
    const retryable = res.status === 429 || res.status >= 500;
    return { ok: false, error: `${res.status}: ${detail}`, retryable };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "network_error", retryable: true };
  }
}

/**
 * Verify the `X-Hub-Signature-256` header Meta sends on inbound webhooks (HMAC-SHA256 of the raw body with the app
 * secret). Returns false when no secret is configured, so the route can refuse rather than trust an unsigned caller.
 */
export async function verifyWhatsappSignature(rawBody: string, header: string | undefined): Promise<boolean> {
  const secret = process.env.COACHING_WA_APP_SECRET?.trim();
  if (!secret || !header) return false;
  const expected = header.startsWith("sha256=") ? header.slice(7) : header;
  const { createHmac, timingSafeEqual } = await import("node:crypto");
  const digest = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(digest, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
