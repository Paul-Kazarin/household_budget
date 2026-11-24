export type Subcategory = { id: number; category_id: number; name: string };

/**
 * Optional subcategory dropdown. It lists the subcategories of the chosen category and is disabled when
 * no category is chosen or the category has none. Parents clear the value when the category changes.
 */
export function SubcategorySelect({
  subcategories,
  categoryId,
  value,
  onChange,
}: {
  subcategories: Subcategory[];
  categoryId: number | null;
  value: number | null;
  onChange: (id: number | null) => void;
}) {
  const options = categoryId === null ? [] : subcategories.filter((s) => s.category_id === categoryId);
  return (
    <select
      aria-label="Subcategory"
      value={options.some((s) => s.id === value) ? (value ?? "") : ""}
      disabled={options.length === 0}
      title={options.length === 0 ? "This category has no subcategories. Add them in Edit categories." : undefined}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
    >
      <option value="">No subcategory</option>
      {options.map((s) => (
        <option key={s.id} value={s.id}>{s.name}</option>
      ))}
    </select>
  );
}
