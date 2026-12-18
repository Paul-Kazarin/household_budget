/**
 * Interface language: English (the texts written in the code) or Russian (src/client/ru.ts).
 * Every visible text goes through t("English text"), or t("Text with {name}", { name: value }). The English text is the
 * key; a text without a Russian entry is shown in English. The language is chosen in the top right corner, kept in this
 * browser (localStorage "budget-lang") and applied by reloading the page, so t() can read it without any plumbing.
 */
import { RU } from "./ru";

export type Lang = "en" | "ru";
export const LANGUAGES: { id: Lang; label: string }[] = [
  { id: "en", label: "English" },
  { id: "ru", label: "Русский" },
];
const KEY = "budget-lang";

export function loadLang(): Lang {
  try {
    // ?lang=en or ?lang=ru in the address chooses (and saves) the language: a way back that always works.
    const asked = new URLSearchParams(window.location.search).get("lang");
    if (asked === "ru" || asked === "en") {
      localStorage.setItem(KEY, asked);
      return asked;
    }
    const v = localStorage.getItem(KEY);
    return v === "ru" || v === "en" ? v : "en";
  } catch {
    return "en";
  }
}
export const lang: Lang = loadLang();
/** Saves the choice and reloads, so the whole page is drawn in the new language. */
export function setLang(next: Lang) {
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* the choice is just not remembered */
  }
  window.location.reload();
}
/** Locale for dates and numbers (undefined: the browser's own). */
export const locale: string | undefined = lang === "ru" ? "ru-RU" : undefined;

export function t(text: string, vars?: Record<string, string | number>): string {
  const s = lang === "ru" ? (RU[text] ?? text) : text;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}
/** Russian has three plural forms (1 месяц, 2 месяца, 5 месяцев); English two. `forms` is [one, few, many] for Russian. */
export function plural(n: number, en: [string, string], ru: [string, string, string]): string {
  if (lang === "en") return n === 1 ? en[0] : en[1];
  const a = Math.abs(n) % 100;
  const b = a % 10;
  return a > 10 && a < 20 ? ru[2] : b === 1 ? ru[0] : b >= 2 && b <= 4 ? ru[1] : ru[2];
}
if (typeof document !== "undefined") document.documentElement.lang = lang;
const UNIT_FORMS: Record<string, [[string, string], [string, string, string]]> = {
  month: [["month", "months"], ["месяц", "месяца", "месяцев"]],
  week: [["week", "weeks"], ["неделя", "недели", "недель"]],
  day: [["day", "days"], ["день", "дня", "дней"]],
};
/** "1 month", "2 months"; Russian "1 месяц", "2 месяца", "5 месяцев". */
export const unitName = (unit: string, n: number) => {
  const f = UNIT_FORMS[unit];
  return f ? plural(n, f[0], f[1]) : unit;
};
