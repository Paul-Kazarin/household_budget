export const FREQUENCIES: { value: string; label: string }[] = [
  { value: "weekly", label: "Weekly" },
  { value: "biweekly", label: "Every 2 weeks" },
  { value: "semimonthly", label: "Twice a month" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
];
export const frequencyLabel = (v: string) => FREQUENCIES.find((f) => f.value === v)?.label ?? v;

/** Frequency dropdown for Income and Monthly payments: controlled with `value`, or uncontrolled (monthly) with `name`. */
export function FrequencySelect({
  value,
  onChange,
  name,
}: {
  value?: string;
  onChange?: (v: string) => void;
  name?: string;
}) {
  return (
    <select
      aria-label="Frequency"
      name={name}
      value={value}
      defaultValue={value === undefined ? "monthly" : undefined}
      onChange={onChange ? (e) => onChange(e.target.value) : undefined}
    >
      {FREQUENCIES.map((f) => (
        <option key={f.value} value={f.value}>{f.label}</option>
      ))}
    </select>
  );
}
