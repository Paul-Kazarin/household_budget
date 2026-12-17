import { t } from "./i18n";
export type ParsedRow = {
  key: number;
  date: string; // YYYY-MM-DD
  amount_cents: number;
  description: string;
  reference: string | null;
  category_id: number | null;
  suspicious: boolean;
};

// A parsed row plus where it goes: the bank account chosen for its source file.
export type ImportRow = ParsedRow & { account_id: number; account_name: string; subcategory_id?: number | null };

export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

function parseDate(v: string): string | null {
  const s = v.trim();
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  let y: string, mo: string, d: string;
  if (m) [, mo, d, y] = m;
  else if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) [, y, mo, d] = m;
  else return null;
  const iso = `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const dt = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== iso ? null : iso;
}

function parseAmount(v: string): number | null {
  const s = v.replace(/[$,\s]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

// Blank cells count as 0; anything else must be a valid number.
function parseOptionalAmount(v: string | undefined): number | null {
  return (v ?? "").trim() === "" ? 0 : parseAmount(v!);
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Parses a bank CSV. Supported layouts (the header row decides, so extra columns and column order do not matter):
 * - Posted Date, Payee (or Description), Amount, optional Reference Number
 * - Chase checking activity: Details, Posting Date, Description, Amount, Type, Balance, Check or Slip #
 * - U.S. Bank: Date, Transaction, Name, Memo, Amount
 * - Posted Date, Description (or Payee), Debit, Credit (card exports; debit = expense)
 * Rows without a bank reference number get a generated key (posted date, card number,
 * description, amount, and a counter for identical rows) so re-importing a file is safe.
 */
export async function parseBankCsv(text: string): Promise<{ rows: ParsedRow[]; errors: string[] }> {
  const table = parseCsv(text);
  if (table.length === 0) return { rows: [], errors: [t("The file is empty.")] };

  const header = table[0].map((h) => h.trim().toLowerCase());
  const col = (...names: string[]) => header.findIndex((h) => names.includes(h));
  const iDate = col("posted date", "posting date", "date");
  const iAmount = col("amount");
  const iDebit = col("debit");
  const iCredit = col("credit");
  // "Name" is how U.S. Bank calls it; it only counts when there is no Payee or Description column.
  let iPayee = col("payee", "description");
  if (iPayee < 0) iPayee = col("name");
  const iRef = col("reference number", "reference");
  const iCard = col("card no.", "card no", "card number");
  const hasAmounts = iAmount >= 0 || iDebit >= 0 || iCredit >= 0;
  if (iDate < 0 || iPayee < 0 || !hasAmounts) {
    return {
      rows: [],
      errors: [
        t("Missing columns. Expected a date (Posted Date, Posting Date or Date), a description (Payee, Description or Name), and either Amount or Debit/Credit."),
      ],
    };
  }

  const rows: ParsedRow[] = [];
  const errors: string[] = [];
  const seenRefs = new Set<string>();
  const occurrences = new Map<string, number>();

  for (const [idx, r] of table.slice(1).entries()) {
    const line = idx + 2;
    const date = parseDate(r[iDate] ?? "");
    let amount: number | null;
    if (iAmount >= 0) {
      amount = parseAmount(r[iAmount] ?? "");
    } else {
      const debit = parseOptionalAmount(iDebit >= 0 ? r[iDebit] : "");
      const credit = parseOptionalAmount(iCredit >= 0 ? r[iCredit] : "");
      const blank = (iDebit < 0 || (r[iDebit] ?? "").trim() === "") &&
        (iCredit < 0 || (r[iCredit] ?? "").trim() === "");
      amount = debit === null || credit === null || blank ? null : credit - debit;
    }
    if (!date || amount === null) {
      errors.push(t("Line {line}: invalid date or amount, row skipped.", { line }));
      continue;
    }
    const raw = (r[iPayee] ?? "").trim();
    // Banks pad descriptions with runs of spaces to line up columns; show them with single spaces. The generated key
    // below still uses the text as the bank wrote it, so rows imported before this change keep their keys.
    const description = raw.replace(/\s+/g, " ");

    let reference = iRef >= 0 ? (r[iRef] ?? "").trim() || null : null;
    if (reference) {
      if (seenRefs.has(reference)) {
        errors.push(t("Line {line}: duplicate reference number in file, row skipped.", { line }));
        continue;
      }
      seenRefs.add(reference);
    } else {
      const card = iCard >= 0 ? (r[iCard] ?? "").trim() : "";
      const base = [date, card, raw.toUpperCase(), amount].join("|");
      const n = (occurrences.get(base) ?? 0) + 1;
      occurrences.set(base, n);
      reference = `gen:${await sha256Hex(`${base}|${n}`)}`;
    }

    rows.push({
      key: rows.length,
      date,
      amount_cents: amount,
      description,
      reference,
      category_id: null,
      suspicious: false,
    });
  }
  if (rows.length > 500) {
    return { rows: [], errors: [t("Too many rows. Import at most 500 transactions at a time.")] };
  }
  return { rows, errors };
}
