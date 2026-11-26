import { DEFAULT_FORECAST_MONTHS, MAX_FORECAST_MONTHS } from "./forecast";

/**
 * "Number of months for forecast" input. It is used in the forecast settings and in the Account flow
 * chart; both edit the same value, so they always show the same number.
 */
export function ForecastMonthsField({
  text,
  onTextChange,
  onBlur,
  compact = false,
}: {
  /** What is typed: may be empty or half-typed, the page keeps the last valid number meanwhile. */
  text: string;
  onTextChange: (text: string) => void;
  onBlur: () => void;
  /** Without the "1 to 60, default 24" hint (the chart's heading has little room). */
  compact?: boolean;
}) {
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <strong>Number of months for forecast</strong>
      <input
        type="number"
        min={1}
        max={MAX_FORECAST_MONTHS}
        step={1}
        value={text}
        aria-label={compact ? "Number of months for forecast (chart)" : "Number of months for forecast"}
        style={{ width: 70 }}
        onChange={(e) => onTextChange(e.target.value)}
        onBlur={onBlur}
      />
      {!compact && (
        <span style={{ color: "#555", fontSize: 13 }}>
          1 to {MAX_FORECAST_MONTHS}, default {DEFAULT_FORECAST_MONTHS}
        </span>
      )}
    </label>
  );
}
