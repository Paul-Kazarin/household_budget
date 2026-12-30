import { useCallback, useEffect, useState } from "react";
import type { Account } from "./AccountSelect";
import type { Category } from "./ImportDialogs";
import { AddIncomeSource, IncomeSources, type Source } from "./IncomeSources";
import type { Subcategory } from "./SubcategorySelect";
import { panelStyle } from "./cardStyle";

/** The Earnings tab: the "Earnings - Income (Net)" section, with the lists it needs loaded here. */
export function Earnings() {
  const [sources, setSources] = useState<Source[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const fetchInto = <T,>(url: string, set: (v: T) => void) => async () => {
    const res = await fetch(url);
    if (res.ok) set(await res.json());
  };
  const loadSources = useCallback(fetchInto("/api/income-sources", setSources), []);
  const loadAccounts = useCallback(fetchInto("/api/accounts", setAccounts), []);
  const loadCategories = useCallback(fetchInto("/api/categories", setCategories), []);
  const loadSubcategories = useCallback(fetchInto("/api/subcategories", setSubcategories), []);
  useEffect(() => {
    loadSources();
    loadAccounts();
    loadCategories();
    loadSubcategories();
  }, [loadSources, loadAccounts, loadCategories, loadSubcategories]);
  return (
    <div style={{ ...panelStyle, minHeight: "60vh" }}>
      {/* The entry form is its own section, at the top; the table is under it. */}
      <AddIncomeSource
        subcategories={subcategories}
        categories={categories}
        onCategoriesChanged={async () => {
          await loadCategories();
          await loadSubcategories();
        }}
        sources={sources}
        reload={loadSources}
        accounts={accounts}
        onAccountsChanged={loadAccounts}
      />
      <IncomeSources
        subcategories={subcategories}
        categories={categories}
        onCategoriesChanged={async () => {
          await loadCategories();
          await loadSubcategories();
        }}
        sources={sources}
        reload={loadSources}
        accounts={accounts}
        onAccountsChanged={loadAccounts}
      />
    </div>
  );
}
