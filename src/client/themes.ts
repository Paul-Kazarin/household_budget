/**
 * Colour themes. Every colour in the page is a CSS variable (written as var(--name) in the styles); a theme is one
 * value per variable. Choosing a theme writes them into a <style> element, so nothing needs to re-render.
 */
export type ThemeId = "slate" | "sand" | "midnight";
type Palette = Record<string, string>;

const SLATE: Palette = {
  page: "#e9eef3", card: "#ffffff", border: "#d3dce5", text: "#17202a", text2: "#17202a", title: "#0f2a43",
  muted: "#5b6b7b", faint: "#8795a3", subtle: "#3a4856", line: "#8a99a8", rowline: "#e3e9ef", grid: "#e3e9ef", colline: "#cfd8e0",
  now: "#e1f0f2", nowb: "#a9d0d5", neg: "#c0392b", fc: "#1b6ca8", fclabel: "#14456b", fcneg: "#c2185b",
  edit: "#e4f0f8", notice: "#e6f4ea", warn: "#8a5a00", err: "#c0392b", suspect: "#fdecec", uncat: "#f9c9d0",
  ahead: "#fde9ec", behind: "#e2f3e6", income: "#0e7c86", "btn-bg": "#ffffff", "btn-text": "#0e7c86", "btn-border": "#0e7c86", link: "#0e7c86",
  scheme: "light",
};
const SAND: Palette = {
  page: "#f4efe6", card: "#fffdf9", border: "#e0d5c1", text: "#2b2a26", text2: "#2b2a26", title: "#2f4a3a",
  muted: "#7a7160", faint: "#9a907d", subtle: "#4a463d", line: "#a89c84", rowline: "#ece4d4", grid: "#ece4d4", colline: "#d9ceb8",
  now: "#eee5d1", nowb: "#d2c4a3", neg: "#b3402a", fc: "#2b6a8f", fclabel: "#1f4a66", fcneg: "#b02a6a",
  edit: "#efe9d6", notice: "#e3eedb", warn: "#8a5a00", err: "#b3402a", suspect: "#fbe4df", uncat: "#f6c9c0",
  ahead: "#fbe4df", behind: "#e0eed9", income: "#2f6f4f", "btn-bg": "#2f6f4f", "btn-text": "#ffffff", "btn-border": "#2f6f4f", link: "#2f6f4f",
  scheme: "light",
};
const MIDNIGHT: Palette = {
  page: "#0f151b", card: "#18212b", border: "#2b3846", text: "#e4ebf2", text2: "#e4ebf2", title: "#ffffff",
  muted: "#8da0b3", faint: "#6f8296", subtle: "#a9b8c7", line: "#4a5d70", rowline: "#243140", grid: "#263341", colline: "#2f3e4e",
  now: "#1f3042", nowb: "#3a5875", neg: "#ff7b7b", fc: "#6cb6ff", fclabel: "#9cc9f2", fcneg: "#ff8ac0",
  edit: "#1f3347", notice: "#1f3f30", warn: "#e0b25c", err: "#ff7b7b", suspect: "#4a2a33", uncat: "#6b2f3b",
  ahead: "#4a2a33", behind: "#1f3f30", income: "#4cc2ff", "btn-bg": "#223244", "btn-text": "#bfe6ff", "btn-border": "#35506b", link: "#4cc2ff",
  scheme: "dark",
};

export const THEMES: { id: ThemeId; label: string; palette: Palette }[] = [
  { id: "slate", label: "Slate & Teal", palette: SLATE },
  { id: "sand", label: "Warm Sand & Forest", palette: SAND },
  { id: "midnight", label: "Midnight (dark)", palette: MIDNIGHT },
];
export const DEFAULT_THEME: ThemeId = "slate";
const KEY = "budget-theme";
const isTheme = (v: unknown): v is ThemeId => THEMES.some((t) => t.id === v);

/** The theme this browser last chose, or the default. */
export function loadTheme(): ThemeId {
  try {
    const v = localStorage.getItem(KEY);
    return isTheme(v) ? v : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

/** The CSS for a theme: the variables, plus the few page-wide rules that use them. */
export function themeCss(id: ThemeId): string {
  const p = (THEMES.find((t) => t.id === id) ?? THEMES[0]).palette;
  const vars = Object.entries(p)
    .filter(([k]) => k !== "scheme")
    .map(([k, v]) => `--${k}:${v};`)
    .join("");
  return `:root{${vars}color-scheme:${p.scheme};}
html,body{background:var(--page);color:var(--text);}
h1,h2,h3{color:var(--title);}
a{color:var(--link);}
dialog{background:var(--card);color:var(--text);}
dialog::backdrop{background:rgba(0,0,0,.45);}
button:not([style]){background:var(--btn-bg);color:var(--btn-text);border:1px solid var(--btn-border);border-radius:4px;padding:1px 6px;font:inherit;font-size:13.3333px;cursor:pointer;}
button[data-section-toggle]:focus-visible{outline:2px solid var(--link);outline-offset:2px;}
button:not([style]):disabled{opacity:.5;cursor:default;}
input:not([type=checkbox]):not([type=radio]),select,textarea{border:1px solid var(--line);border-radius:3px;background:var(--card);color:var(--text);}
`;
}

/** Applies and remembers a theme. */
export function applyTheme(id: ThemeId, remember = true) {
  let el = document.getElementById("theme-vars");
  if (!el) {
    el = document.createElement("style");
    el.id = "theme-vars";
    document.head.appendChild(el);
  }
  el.textContent = themeCss(id);
  if (remember) {
    try {
      localStorage.setItem(KEY, id);
    } catch {
      /* private mode: the choice just is not kept */
    }
  }
}
