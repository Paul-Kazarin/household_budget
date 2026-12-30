import { useCallback, useEffect, useState } from "react";
import type { Account } from "./AccountSelect";
import type { Category } from "./ImportDialogs";
import { AddPayment, MonthlyPayments, type Payment } from "./MonthlyPayments";
import type { Subcategory } from "./SubcategorySelect";
import { panelStyle } from "./cardStyle";

/** The Spendings tab: the "Spending - Recurring Payments" section, with the lists it needs loaded here. */
export function Spendings() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const fetchInto = <T,>(url: string, set: (v: T) => void) => async () => {
    const res = await fetch(url);
    if (res.ok) set(await res.json());
  };
  const loadPayments = useCallback(fetchInto("/api/monthly-payments", setPayments), []);
  const loadAccounts = useCallback(fetchInto("/api/accounts", setAccounts), []);
  const loadCategories = useCallback(fetchInto("/api/categories", setCategories), []);
  const loadSubcategories = useCallback(fetchInto("/api/subcategories", setSubcategories), []);
  useEffect(() => {
    loadPayments();
    loadAccounts();
    loadCategories();
    loadSubcategories();
  }, [loadPayments, loadAccounts, loadCategories, loadSubcategories]);
  return (
    <div style={{ ...panelStyle, minHeight: "60vh" }}>
      {/* The entry form is its own section, at the top; the table is under it. */}
      <AddPayment
        subcategories={subcategories}
        accounts={accounts}
        onAccountsChanged={loadAccounts}
        categories={categories}
        onCategoriesChanged={async () => {
          await loadCategories();
          await loadSubcategories();
        }}
        payments={payments}
        reload={loadPayments}
      />
      <MonthlyPayments
        subcategories={subcategories}
        accounts={accounts}
        onAccountsChanged={loadAccounts}
        categories={categories}
        onCategoriesChanged={async () => {
          await loadCategories();
          await loadSubcategories();
        }}
        payments={payments}
        reload={loadPayments}
      />
    </div>
  );
}
