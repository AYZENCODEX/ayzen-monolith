/**
 * download-disposition.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Decides how a user-uploaded attachment is served back to a browser.
 *
 * The problem this solves: both the finance ledger and the AYZEN mailbox stream
 * an attachment the *user* uploaded, with the content type stored in the DB and
 * `Content-Disposition: inline`. A `.html` or `.svg` upload then executes on the
 * API origin when opened — stored XSS against the same origin that holds the
 * session. The filename also went straight into the header, so a crafted name
 * could break the header.
 *
 * Rule: only inert, non-scriptable types are served `inline` (and even then with
 * nosniff). Everything else is forced to `attachment`, which a browser downloads
 * instead of rendering. Unknown / missing types are treated as unsafe.
 *
 * Pure function, no express import, so it is unit-testable.
 */

/** Types that cannot execute script when rendered top-level. */
const INLINE_SAFE_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/gif",
  "image/webp",
  "image/bmp",
  "text/plain",
]);

/** RFC 6266/5987 safe filename: no CR/LF, no quotes, no path separators. */
export function sanitizeDownloadFilename(raw: string | null | undefined): string {
  const base = (raw ?? "").replace(/[\r\n\t]/g, " ").replace(/[\\/"]/g, "_").trim();
  if (!base) return "download";
  // Keep it short enough for any proxy, keep the extension.
  return base.slice(0, 180);
}

export function normalizeMimeType(raw: string | null | undefined): string {
  const base = (raw ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  return base || "application/octet-stream";
}

export type AttachmentDisposition = {
  /** Value for the Content-Disposition header. */
  header: string;
  /** Content type to send back. */
  contentType: string;
  /** True when the browser is allowed to render it inline. */
  inline: boolean;
};

export function attachmentDisposition(
  contentType: string | null | undefined,
  fileName: string | null | undefined,
): AttachmentDisposition {
  const mime = normalizeMimeType(contentType);
  const name = sanitizeDownloadFilename(fileName);
  const inline = INLINE_SAFE_TYPES.has(mime);
  return {
    header: `${inline ? "inline" : "attachment"}; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    contentType: mime,
    inline,
  };
}
