import { DEFAULT_PERIODS, MAX_PERIODS, UNITS, type Unit } from "./period";
import { t } from "./i18n";

/**
 * "Number of periods for forecast" and "Show by", shown in the heading of the Expenses, Income, Cashflow and
 * Account flow sections. Every copy edits the same settings, so they always show the same values. A period is a
 * month, a week or a day, whichever "Show by" says, and each of them keeps its own number. The Account flow chart
 * also has "Number of periods for the past".
 */
export function ForecastControls({
  where,
  text,
  onTextChange,
  onBlur,
  unit,
  onUnitChange,
  past,
}: {
  /** Which section this copy is in; it only makes the field names unique for screen readers and tests. */
  where: string;
  /** What is shown in the forecast box: what is being typed, or the number in use. */
  text: string;
  onTextChange: (text: string) => void;
  onBlur: () => void;
  unit: Unit;
  onUnitChange: (unit: Unit) => void;
  /** Only for the Account flow chart: how many periods of the past it shows (empty = 25% of the forecast). */
  past?: { text: string; onTextChange: (text: string) => void; onBlur: () => void; max: number; auto: number };
}) {
  const noun = unit === "month" ? t("months") : unit === "week" ? t("weeks") : t("days");
  return (
    <div style={{ display: "flex", alignItems: "center", columnGap: 20, rowGap: 6, flexWrap: "wrap", fontSize: 14 }}>
      <label
        style={{ display: "flex", alignItems: "center", gap: 6 }}
        title={t("1 to {max} {noun}, default {def}. Each way of showing (months, weeks, days) keeps its own number.", { max: MAX_PERIODS[unit], noun, def: DEFAULT_PERIODS[unit] })}
      >
        <strong>{t("Number of periods for forecast")}</strong>
        <input
          type="number"
          min={1}
          max={MAX_PERIODS[unit]}
          step={1}
          value={text}
          aria-label={`${t("Number of periods for forecast")} (${t(where)})`}
          style={{ width: 60 }}
          onChange={(e) => onTextChange(e.target.value)}
          onBlur={onBlur}
        />
      </label>
      {past && (
        <label
          style={{ display: "flex", alignItems: "center", gap: 6 }}
          title={t("0 to {max} {noun}. Leave it empty for 25% of the forecast (now {auto}). It is limited by how far back your data goes.", { max: past.max, noun, auto: past.auto })}
        >
          <strong>{t("Number of periods for the past")}</strong>
          <input
            type="number"
            min={0}
            max={past.max}
            step={1}
            value={past.text}
            aria-label={`${t("Number of periods for the past")} (${t(where)})`}
            style={{ width: 60 }}
            onChange={(e) => past.onTextChange(e.target.value)}
            onBlur={past.onBlur}
          />
        </label>
      )}
      <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <strong>{t("Show by")}</strong>
        <select
          aria-label={`${t("Show by")} (${t(where)})`}
          value={unit}
          onChange={(e) => onUnitChange(e.target.value as Unit)}
        >
          {UNITS.map((u) => (
            <option key={u.value} value={u.value}>
              {t(u.label)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
