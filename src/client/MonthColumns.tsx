import { COL_W, FROZEN_W } from "./tableStyles";

/**
 * Column widths shared by the Expenses, Income and Cashflow tables, so a month sits at the same horizontal
 * position in all three and they can scroll together. The first column is `FROZEN_W` wide and every month
 * column `COL_W`. In the Months view the current month is two columns (real and forecasted) in Expenses and
 * Income, and one double-width column in Cashflow (`merged`), so its total width is the same.
 */
export function MonthColumns({
  months,
  splitMonth,
  merged = false,
}: {
  months: string[];
  /** The month shown as two columns (the current month in the Months view), or null. */
  splitMonth: string | null;
  /** Cashflow shows the split month as one column of double width. */
  merged?: boolean;
}) {
  return (
    <colgroup>
      <col style={{ width: FROZEN_W }} />
      {months.flatMap((m) =>
        m === splitMonth
          ? merged
            ? [<col key={m} style={{ width: COL_W * 2 }} />]
            : [<col key={m} style={{ width: COL_W }} />, <col key={`${m}-b`} style={{ width: COL_W }} />]
          : [<col key={m} style={{ width: COL_W }} />]
      )}
    </colgroup>
  );
}

/** Total width of such a table in pixels. */
export const monthTableWidth = (months: string[], splitMonth: string | null) =>
  FROZEN_W + (months.length + (splitMonth !== null && months.includes(splitMonth) ? 1 : 0)) * COL_W;
