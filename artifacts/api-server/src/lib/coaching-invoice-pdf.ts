/**
 * Phase 4B — invoice PDF.
 *
 * A tiny, dependency-free PDF writer: one A4 page, Helvetica, a header, the fee lines and the payment history. Keeping it
 * hand-rolled means no new dependency in the Render build and no font files to ship; a coaching invoice is a handful of
 * text lines, which is exactly what PDF's text operators do well.
 *
 * Bangla glyphs are not in the base-14 fonts, so the invoice is English/ASCII by design; the WhatsApp messages carry the
 * Bangla. Non-ASCII characters are transliterated away rather than rendered as boxes.
 */

export type InvoicePdfInput = {
  invoiceNo: string;
  brand: string;
  batchTitle: string;
  studentName: string;
  guardianName?: string | null;
  period: string;
  amount: number;
  dueAt: string;
  status: string;
  paidAt?: string | null;
  payments: { at: string; method: string; amount: number; status: string }[];
};

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 56;

function ascii(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function esc(value: string): string {
  return ascii(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function money(amount: number): string {
  return `BDT ${amount.toLocaleString("en-US")}`;
}

type Line = { text: string; size: number; bold?: boolean; gap?: number; gray?: boolean };

/** Build the page content stream. y runs top-down from PAGE_H - MARGIN. */
function contentStream(lines: Line[]): string {
  let y = PAGE_H - MARGIN;
  const ops: string[] = ["0.07 0.07 0.07 rg"];
  for (const line of lines) {
    y -= line.size + (line.gap ?? 8);
    const font = line.bold ? "/F2" : "/F1";
    const color = line.gray ? "0.42 0.42 0.45 rg" : "0.07 0.07 0.07 rg";
    ops.push(`BT ${color} ${font} ${line.size} Tf 1 0 0 1 ${MARGIN} ${y.toFixed(2)} Tm (${esc(line.text)}) Tj ET`);
  }
  return ops.join("\n");
}

/** Serialize one page with a correct xref table (offsets are byte counts, so everything stays ASCII). */
export function invoicePdf(input: InvoicePdfInput): Buffer {
  const lines: Line[] = [
    { text: input.brand.toUpperCase(), size: 10, bold: true, gap: 0 },
    { text: "Coaching fee invoice", size: 22, bold: true, gap: 10 },
    { text: `Invoice ${input.invoiceNo}`, size: 11, gray: true, gap: 2 },
    { text: `Issued for ${input.period}`, size: 11, gray: true },
    { text: "", size: 6 },
    { text: `Student: ${input.studentName}`, size: 12, gap: 10 },
    { text: `Guardian: ${input.guardianName || "-"}`, size: 11 },
    { text: `Batch: ${input.batchTitle}`, size: 11 },
    { text: `Due date: ${input.dueAt}`, size: 11 },
    { text: `Status: ${input.status.toUpperCase()}${input.paidAt ? ` (paid ${input.paidAt})` : ""}`, size: 11, bold: true },
    { text: "", size: 8 },
    { text: `Fee for ${input.period}`, size: 12, gap: 14 },
    { text: `${money(input.amount)}`, size: 26, bold: true, gap: 6 },
    { text: "", size: 10 },
    { text: "Payments", size: 12, bold: true, gap: 14 },
  ];

  if (input.payments.length === 0) {
    lines.push({ text: "No payment recorded yet.", size: 11, gray: true });
  } else {
    for (const p of input.payments) {
      lines.push({ text: `${p.at}  -  ${p.method.toUpperCase()}  -  ${money(p.amount)}  -  ${p.status}`, size: 10 });
    }
  }

  lines.push({ text: "", size: 12 });
  lines.push({
    text: "Computer-generated document. Pay online from the coaching portal, or hand cash to the teacher and keep the",
    size: 9,
    gray: true,
    gap: 22,
  });
  lines.push({ text: "WhatsApp confirmation. Reply PAID on WhatsApp after a bKash/Nagad transfer.", size: 9, gray: true });

  const stream = contentStream(lines);
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });

  const xrefAt = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;

  return Buffer.from(pdf, "latin1");
}
