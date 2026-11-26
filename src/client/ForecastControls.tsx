import { DEFAULT_FORECAST_MONTHS, MAX_FORECAST_MONTHS } from "./forecast";
import { MAX_FORECAST_DAYS, MAX_FORECAST_WEEKS, UNITS, type Unit } from "./period";

/**
 * "Number of months for forecast" and "Show by", shown in the heading of the Expenses, Income, Cashflow and
 * Account flow sections. Every copy edits the same two settings, so they always show the same values.
 */
export function ForecastControls({
  where,
  text,
  onTextChange,
  onBlur,
  unit,
  onUnitChange,
}: {
  /** Which section this copy is in; it only makes the field names unique for screen readers and tests. */
  where: string;
  /** What is typed: may be empty or half-typed, the page keeps the last valid number meanwhile. */
  text: string;
  onTextChange: (text: string) => void;
  onBlur: () => void;
  unit: Unit;
  onUnitChange: (unit: Unit) => void;
}) {
  const unitNote =
    unit === "month"
      ? undefined
      : `Showing up to ${unit === "day" ? `${MAX_FORECAST_DAYS} days` : `${MAX_FORECAST_WEEKS} weeks`} from today (or the months chosen, if fewer). Adjusting the current month's forecast is available by months.`;
  return (
    <div style={{ display: "flex", alignItems: "center", columnGap: 20, rowGap: 6, flexWrap: "wrap", fontSize: 14 }}>
      <label
        style={{ display: "flex", alignItems: "center", gap: 6 }}
        title={`1 to ${MAX_FORECAST_MONTHS} months, default ${DEFAULT_FORECAST_MONTHS}`}
      >
        <strong>Number of months for forecast</strong>
        <input
          type="number"
          min={1}
          max={MAX_FORECAST_MONTHS}
          step={1}
          value={text}
          aria-label={`Number of months for forecast (${where})`}
          style={{ width: 60 }}
          onChange={(e) => onTextChange(e.target.value)}
          onBlur={onBlur}
        />
      </label>
      <label style={{ display: "flex", alignItems: "center", gap: 6 }} title={unitNote}>
        <strong>Show by</strong>
        <select
          aria-label={`Show by (${where})`}
          value={unit}
          onChange={(e) => onUnitChange(e.target.value as Unit)}
        >
          {UNITS.map((u) => (
            <option key={u.value} value={u.value}>
              {u.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
