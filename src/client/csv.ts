export type ImportRow = {
  key: number;
  date: string; // YYYY-MM-DD
  amount_cents: number;
  description: string;
  reference: string | null;
  category_id: number | null;
  suspicious: boolean;
};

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

export function parseBankCsv(text: string): { rows: ImportRow[]; errors: string[] } {
  const table = parseCsv(text);
  if (table.length === 0) return { rows: [], errors: ["The file is empty."] };

  const header = table[0].map((h) => h.trim().toLowerCase());
  const col = (...names: string[]) => header.findIndex((h) => names.includes(h));
  const iDate = col("posted date", "date");
  const iAmount = col("amount");
  const iPayee = col("payee", "description");
  const iRef = col("reference number", "reference");
  if (iDate < 0 || iAmount < 0 || iPayee < 0) {
    return {
      rows: [],
      errors: ["Missing columns. Expected at least: Posted Date, Payee, Amount."],
    };
  }

  const rows: ImportRow[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  table.slice(1).forEach((r, idx) => {
    const line = idx + 2;
    const date = parseDate(r[iDate] ?? "");
    const amount = parseAmount(r[iAmount] ?? "");
    if (!date || amount === null) {
      errors.push(`Line ${line}: invalid date or amount, row skipped.`);
      return;
    }
    const reference = iRef >= 0 ? (r[iRef] ?? "").trim() || null : null;
    if (reference) {
      if (seen.has(reference)) {
        errors.push(`Line ${line}: duplicate reference number in file, row skipped.`);
        return;
      }
      seen.add(reference);
    }
    rows.push({
      key: rows.length,
      date,
      amount_cents: amount,
      description: (r[iPayee] ?? "").trim(),
      reference,
      category_id: null,
      suspicious: false,
    });
  });
  if (rows.length > 500) {
    return { rows: [], errors: ["Too many rows. Import at most 500 transactions at a time."] };
  }
  return { rows, errors };
}
