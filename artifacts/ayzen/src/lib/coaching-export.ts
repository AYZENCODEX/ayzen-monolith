import { coachingFetch } from "@/lib/coaching-api";

/** CSV export of coaching lists — runs in the browser against the existing read endpoints. */

function cell(value: unknown): string {
  if (value == null) return "";
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(cell).join(","), ...rows.map((r) => r.map(cell).join(","))];
  // BOM so Excel opens Bangla names in UTF-8.
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Page through a list endpoint (server caps limit at 100) until `total` rows are collected. */
async function fetchAllPages<T>(
  path: string,
  pick: (body: any) => T[],
  total: (body: any) => number,
  params: Record<string, string> = {},
  pageSize = 100,
  max = 5000,
): Promise<T[]> {
  const out: T[] = [];
  let offset = 0;
  for (;;) {
    const qs = new URLSearchParams({ ...params, limit: String(pageSize), offset: String(offset) });
    const body = await coachingFetch<any>(`${path}?${qs}`);
    const page = pick(body);
    out.push(...page);
    offset += pageSize;
    if (page.length < pageSize || offset >= total(body) || out.length >= max) break;
  }
  return out;
}

/* ---------- students ---------- */

interface StudentRow {
  id: number; fullName: string; nickname: string | null; schoolCollege: string | null;
  guardianPhone: string | null; batches: { batchName: string }[];
}

export async function exportStudents(opts: { search?: string; batchId?: number | null; enrolled: "active" | "any" }) {
  const params: Record<string, string> = { enrolled: opts.enrolled };
  if (opts.search) params.search = opts.search;
  if (opts.batchId) params.batchId = String(opts.batchId);
  const rows = await fetchAllPages<StudentRow>("/students", (b) => b.students ?? [], (b) => b.total ?? 0, params);
  const csv = toCsv(
    ["Student ID", "Full name", "Nickname", "School / college", "Guardian phone", "Batches"],
    rows.map((s) => [s.id, s.fullName, s.nickname ?? "", s.schoolCollege ?? "", s.guardianPhone ?? "", s.batches.map((b) => b.batchName).join(" | ")]),
  );
  downloadCsv(`okas-students-${stamp()}.csv`, csv);
  return rows.length;
}

export async function fetchAllStudents(): Promise<StudentRow[]> {
  return fetchAllPages<StudentRow>("/students", (b) => b.students ?? [], (b) => b.total ?? 0, { enrolled: "any" });
}

export function exportGuardianRows(
  rows: { phone: string; name: string | null; relation: string | null; optIn: boolean | null; students: { fullName: string; batchNames: string[] }[] }[],
) {
  const csv = toCsv(
    ["Guardian name", "Phone", "Relation", "WhatsApp opt-in", "Children", "Batches"],
    rows.map((g) => [
      g.name ?? "",
      g.phone,
      g.relation ?? "",
      g.optIn == null ? "unknown" : g.optIn ? "yes" : "no",
      g.students.map((s) => s.fullName).join(" | "),
      g.students.flatMap((s) => s.batchNames).join(" | "),
    ]),
  );
  downloadCsv(`okas-guardians-${stamp()}.csv`, csv);
  return rows.length;
}

/* ---------- dues ---------- */

interface InvoiceRow {
  id: number; number: string; batchName: string | null; studentId: number; fullName: string; nickname: string | null;
  phone: string | null; amount: number; dueAt: string; status: string; display: string; daysLate: number;
}

/** Due list is a single capped read (2000 rows) — no pagination, so one call is the whole list. */
export async function exportDues(scope: "overdue" | "all", batchId?: number | null) {
  const qs = new URLSearchParams({ scope });
  if (batchId) qs.set("batchId", String(batchId));
  const body = await coachingFetch<{ invoices: InvoiceRow[]; truncated: boolean }>(`/payments/due?${qs}`);
  const csv = toCsv(
    ["Invoice no", "Student", "Nickname", "Batch", "Guardian phone", "Amount (BDT)", "Due date", "Status", "Days late"],
    body.invoices.map((d) => [d.number, d.fullName, d.nickname ?? "", d.batchName ?? "", d.phone ?? "", d.amount, d.dueAt, d.display, d.daysLate]),
  );
  downloadCsv(`okas-dues-${stamp()}.csv`, csv);
  return { count: body.invoices.length, truncated: body.truncated };
}

/* ---------- invoice ledger ---------- */

export async function exportInvoices(opts: { period: string; status: string; batchId?: number | null; search?: string }) {
  const base: Record<string, string> = { period: opts.period, status: opts.status };
  if (opts.batchId) base.batchId = String(opts.batchId);
  if (opts.search) base.q = opts.search;
  const rows = await fetchAllPages<InvoiceRow>("/invoices", (b) => b.invoices ?? [], (b) => b.total ?? 0, base);
  const csv = toCsv(
    ["Invoice no", "Period", "Student", "Batch", "Guardian phone", "Amount (BDT)", "Due date", "Status", "Days late"],
    rows.map((r) => [r.number, (r as any).period ?? "", r.fullName, r.batchName ?? "", r.phone ?? "", r.amount, r.dueAt, r.display, r.daysLate]),
  );
  downloadCsv(`okas-invoices-${stamp()}.csv`, csv);
  return rows.length;
}
