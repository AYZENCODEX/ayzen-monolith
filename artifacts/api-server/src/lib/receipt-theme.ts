/**
 * lib/receipt-theme.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * One shared enterprise invoice-style PDFKit template for every public receipt
 * type in AYZEN (Local Entity / Vault Entity / Project P&L / Task / Payment).
 * White paper layout: brand + document title, meta block (number, date, issuer),
 * subject block, a line-item table built from `stats`, a totals box built from the
 * hero figure, notes and a verification footer. The config shape is unchanged, so
 * every receipt surface picks up the layout without code changes.
 */
import PDFDocument from "pdfkit";
import type { Response } from "express";

export type ReceiptStat = {
  label: string;
  value: string;
  /** Hex color for the value text. Defaults to near-black. */
  color?: string;
};

export interface FantasticReceiptConfig {
  /** e.g. "Local Entity", "Vault Entity", "Project P&L" */
  kicker: string;
  /** Big title — entity name / project name */
  title: string;
  /** Small line under the title — e.g. category, serial, or platform */
  subtitle?: string;
  /** Single-letter or short glyph shown in the avatar badge (e.g. first letter of title) */
  avatarLetter: string;
  /** Big hero number, e.g. "+42.5%" or "$1,204.00" */
  heroValue: string;
  heroLabel: string;
  /** true = green (gain), false = red (loss), undefined = neutral gray */
  heroPositive?: boolean;
  stats: ReceiptStat[];
  /** Free-text notes block, optional */
  notes?: string | null;
  receiptId: string | number;
  issuedBy?: string | null;
  filenamePrefix: string;
}

const INK = "#111827";
const MUTED = "#6b7280";
const LINE = "#e5e7eb";
const HEAD_BG = "#111827";
const ZEBRA = "#f9fafb";
const GREEN = "#047857";
const RED = "#b91c1c";

/** AYZ-VEN-000123 style document number; non-numeric ids are used as given. */
export function receiptNumber(prefix: string, id: string | number): string {
  const code = prefix.replace(/[^a-z]/gi, "").slice(0, 3).toUpperCase() || "RCP";
  const n = typeof id === "number" || /^\d+$/.test(String(id)) ? String(id).padStart(6, "0") : String(id);
  return `AYZ-${code}-${n}`;
}

export function streamFantasticReceiptPdf(res: Response, cfg: FantasticReceiptConfig): void {
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="ayzen-${cfg.filenamePrefix}-${cfg.receiptId}.pdf"`);

  const doc = new PDFDocument({ margin: 0, size: "A4", info: { Title: `Receipt ${receiptNumber(cfg.filenamePrefix, cfg.receiptId)}`, Author: "AYZEN" } });
  doc.pipe(res);

  const W = doc.page.width;
  const H = doc.page.height;
  const mx = 48;
  const cw = W - mx * 2;
  const number = receiptNumber(cfg.filenamePrefix, cfg.receiptId);
  const issued = new Date();
  const dateStr = issued.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "2-digit" });

  // ── Top rule + brand / title ────────────────────────────────────────────
  doc.rect(0, 0, W, 6).fill(HEAD_BG);
  doc.font("Helvetica-Bold").fontSize(20).fillColor(INK).text("AYZEN", mx, 40, { characterSpacing: 2 });
  doc.font("Helvetica").fontSize(9).fillColor(MUTED).text(cfg.kicker.toUpperCase(), mx, 66, { characterSpacing: 1.2 });
  doc.font("Helvetica-Bold").fontSize(26).fillColor(INK).text("RECEIPT", mx, 38, { width: cw, align: "right", characterSpacing: 3 });

  // ── Meta block (right) + subject block (left) ───────────────────────────
  const metaTop = 104;
  doc.moveTo(mx, metaTop - 10).lineTo(W - mx, metaTop - 10).lineWidth(0.75).strokeColor(LINE).stroke();

  doc.font("Helvetica-Bold").fontSize(8).fillColor(MUTED).text("SUBJECT", mx, metaTop, { characterSpacing: 1 });
  doc.font("Helvetica-Bold").fontSize(15).fillColor(INK).text(cfg.title, mx, metaTop + 14, { width: cw * 0.55 });
  if (cfg.subtitle) doc.font("Helvetica").fontSize(10).fillColor(MUTED).text(cfg.subtitle, mx, doc.y + 2, { width: cw * 0.55 });
  const leftBottom = doc.y;

  const metaX = mx + cw * 0.62;
  const metaW = cw * 0.38;
  const meta: [string, string][] = [["Receipt no.", number], ["Issue date", dateStr], ["Issued by", cfg.issuedBy || "AYZEN"], ["Status", "Issued"]];
  let my = metaTop;
  for (const [k, v] of meta) {
    doc.font("Helvetica").fontSize(8.5).fillColor(MUTED).text(k.toUpperCase(), metaX, my, { width: metaW * 0.45, characterSpacing: 0.6 });
    doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text(v, metaX + metaW * 0.45, my - 1, { width: metaW * 0.55, align: "right" });
    my += 20;
  }

  // ── Line items table ────────────────────────────────────────────────────
  let y = Math.max(leftBottom, my) + 26;
  const colDesc = mx + 14;
  const colAmtW = cw * 0.4;
  const rowH = 28;

  const tableHeader = (top: number) => {
    doc.rect(mx, top, cw, 26).fill(HEAD_BG);
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#ffffff")
      .text("DESCRIPTION", colDesc, top + 9, { characterSpacing: 1 })
      .text("DETAILS", mx + cw - colAmtW - 14, top + 9, { width: colAmtW, align: "right", characterSpacing: 1 });
    return top + 26;
  };
  y = tableHeader(y);
  cfg.stats.forEach((stat, i) => {
    if (y + rowH > H - 150) { doc.addPage({ margin: 0, size: "A4" }); y = tableHeader(48); }
    if (i % 2 === 1) doc.rect(mx, y, cw, rowH).fill(ZEBRA);
    doc.font("Helvetica").fontSize(10).fillColor(INK).text(stat.label, colDesc, y + 9, { width: cw - colAmtW - 28 });
    doc.font("Helvetica-Bold").fontSize(10).fillColor(stat.color ?? INK)
      .text(stat.value, mx + cw - colAmtW - 14, y + 9, { width: colAmtW, align: "right", lineBreak: false, ellipsis: true });
    y += rowH;
  });
  doc.moveTo(mx, y).lineTo(W - mx, y).lineWidth(0.75).strokeColor(LINE).stroke();

  // ── Totals box ──────────────────────────────────────────────────────────
  if (y + 90 > H - 110) { doc.addPage({ margin: 0, size: "A4" }); y = 48; }
  const boxW = cw * 0.5;
  const boxX = mx + cw - boxW;
  const boxTop = y + 20;
  const heroColor = cfg.heroPositive === true ? GREEN : cfg.heroPositive === false ? RED : INK;
  doc.rect(boxX, boxTop, boxW, 64).lineWidth(1).strokeColor(INK).stroke();
  doc.rect(boxX, boxTop, 4, 64).fill(heroColor);
  doc.font("Helvetica-Bold").fontSize(8.5).fillColor(MUTED).text(cfg.heroLabel.toUpperCase(), boxX + 18, boxTop + 12, { characterSpacing: 1 });
  doc.font("Helvetica-Bold").fontSize(24).fillColor(heroColor).text(cfg.heroValue, boxX + 18, boxTop + 28, { width: boxW - 30, lineBreak: false, ellipsis: true });
  y = boxTop + 64;

  // ── Notes ───────────────────────────────────────────────────────────────
  if (cfg.notes) {
    const nTop = y + 24;
    doc.font("Helvetica-Bold").fontSize(8).fillColor(MUTED).text("NOTES", mx, nTop, { characterSpacing: 1 });
    doc.font("Helvetica").fontSize(10).fillColor(INK).text(cfg.notes, mx, nTop + 14, { width: cw * 0.62 });
    y = doc.y;
  }

  // ── Footer ──────────────────────────────────────────────────────────────
  const fy = Math.max(y + 36, H - 84);
  doc.moveTo(mx, fy).lineTo(W - mx, fy).lineWidth(0.75).strokeColor(LINE).stroke();
  doc.font("Helvetica").fontSize(7.5).fillColor(MUTED).text(
    `System-generated by AYZEN on ${issued.toISOString().slice(0, 10)}. Receipt ${number}. This document is read-only; anyone holding the link can view it and nothing else in the account is reachable from it.`,
    mx, fy + 10, { width: cw, lineGap: 2 },
  );

  doc.end();
}
