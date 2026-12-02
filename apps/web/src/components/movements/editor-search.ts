/**
 * Find and replace over the whole automation.
 *
 * CodeMirror renders only the lines in view, so the browser's own find misses
 * the rest and counts what happens to be drawn. This searches the document
 * itself, and its panel says how many matches the whole document holds.
 */

import { EditorView, keymap, runScopeHandlers, type Panel } from "@codemirror/view";
import type { EditorState, Extension } from "@codemirror/state";
import {
  SearchQuery,
  closeSearchPanel,
  findNext,
  findPrevious,
  getSearchQuery,
  replaceAll,
  replaceNext,
  search,
  searchKeymap,
  setSearchQuery,
} from "@codemirror/search";

// A pathological query (a single letter in a megabyte of text) must not make
// every keystroke walk the whole document for a number nobody reads.
export const COUNT_CAP = 10_000;

export interface MatchCount {
  /** Matches in the whole document, up to COUNT_CAP. */
  total: number;
  /** The match the selection sits on, 1-based; null when it sits on none. */
  current: number | null;
  capped: boolean;
  /** The time budget ran out first, so the true number is unknown. */
  exhausted: boolean;
}

// A regular expression can take unbounded time to walk a document, so its
// count gets a budget; a plain-text query is bounded by COUNT_CAP alone and
// stays exact. The budget is checked between matches, which cannot interrupt a
// single match attempt that backtracks forever; it bounds the slow-but-
// progressing patterns, which are the common ones.
export const REGEX_COUNT_BUDGET_MS = 40;
export const REGEX_COUNT_DELAY_MS = 250;

export interface CountOptions {
  budgetMs?: number;
  now?: () => number;
}

export function countMatches(state: EditorState, query: SearchQuery, options: CountOptions = {}): MatchCount {
  if (!query.valid) return { total: 0, current: null, capped: false, exhausted: false };
  const { budgetMs = REGEX_COUNT_BUDGET_MS, now = () => performance.now() } = options;
  const deadline = query.regexp ? now() + budgetMs : null;
  const { from, to } = state.selection.main;
  const cursor = query.getCursor(state);
  let total = 0;
  let current: number | null = null;
  for (let next = cursor.next(); !next.done; next = cursor.next()) {
    total += 1;
    if (next.value.from === from && next.value.to === to) current = total;
    if (total >= COUNT_CAP) return { total, current, capped: true, exhausted: false };
    if (deadline !== null && now() > deadline) return { total, current, capped: false, exhausted: true };
  }
  return { total, current, capped: false, exhausted: false };
}

export function countLabel(query: SearchQuery, count: MatchCount): string {
  if (!query.search) return "";
  if (count.exhausted) return "many found";
  if (!query.valid || count.total === 0) return "No results";
  const total = count.capped ? `${count.total.toLocaleString("en-US")}+` : count.total.toLocaleString("en-US");
  return count.current === null ? `${total} found` : `${count.current.toLocaleString("en-US")} of ${total}`;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Record<string, string>,
  ...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

function createPanel(view: EditorView): Panel {
  const searchField = element("input", {
    class: "cm-textfield",
    name: "search",
    placeholder: "Find",
    "aria-label": "Find",
    "main-field": "true",
  });
  const replaceField = element("input", { class: "cm-textfield", name: "replace", placeholder: "Replace", "aria-label": "Replace" });
  const caseField = element("input", { type: "checkbox", name: "case" });
  const regexpField = element("input", { type: "checkbox", name: "re" });
  const count = element("span", { class: "cm-search-count", "aria-live": "polite" });

  const button = (label: string, name: string, run: () => void) => {
    const node = element("button", { type: "button", name, class: "cm-button" }, label);
    node.addEventListener("click", run);
    return node;
  };

  const commit = () => {
    const query = new SearchQuery({
      search: searchField.value,
      caseSensitive: caseField.checked,
      regexp: regexpField.checked,
      replace: replaceField.value,
    });
    if (!query.eq(getSearchQuery(view.state))) view.dispatch({ effects: setSearchQuery.of(query) });
  };

  for (const field of [searchField, replaceField]) field.addEventListener("input", commit);
  for (const field of [caseField, regexpField]) field.addEventListener("change", commit);

  const onKeydown = (event: KeyboardEvent) => {
    if (runScopeHandlers(view, event, "search-panel")) {
      event.preventDefault();
    } else if (event.key === "Enter" && event.target === searchField) {
      event.preventDefault();
      (event.shiftKey ? findPrevious : findNext)(view);
    } else if (event.key === "Enter" && event.target === replaceField) {
      event.preventDefault();
      replaceNext(view);
    }
  };

  const dom = element(
    "div",
    { class: "cm-search" },
    element("div", { class: "cm-search-row" }, searchField, count, button("↑", "prev", () => findPrevious(view)), button("↓", "next", () => findNext(view)), element("label", {}, caseField, " Aa"), element("label", {}, regexpField, " .*"), button("×", "close", () => closeSearchPanel(view))),
    element("div", { class: "cm-search-row" }, replaceField, button("Replace", "replace", () => replaceNext(view)), button("Replace all", "replaceAll", () => replaceAll(view))),
  );
  dom.addEventListener("keydown", onKeydown);

  // Counting happens off the keystroke path for a regular expression, so a
  // slow pattern never delays typing or cursor moves.
  let pending: ReturnType<typeof setTimeout> | undefined;
  const showCount = (query: SearchQuery) => {
    count.textContent = countLabel(query, countMatches(view.state, query));
  };
  const scheduleCount = (query: SearchQuery) => {
    clearTimeout(pending);
    if (!query.regexp || !query.search) {
      showCount(query);
      return;
    }
    count.textContent = "Counting…";
    pending = setTimeout(() => showCount(query), REGEX_COUNT_DELAY_MS);
  };

  const show = (query: SearchQuery) => {
    if (searchField.value !== query.search) searchField.value = query.search;
    if (replaceField.value !== query.replace) replaceField.value = query.replace;
    caseField.checked = query.caseSensitive;
    regexpField.checked = query.regexp;
    scheduleCount(query);
  };
  show(getSearchQuery(view.state));

  return {
    dom,
    top: false,
    mount: () => searchField.select(),
    destroy: () => clearTimeout(pending),
    update: (update) => {
      if (update.docChanged || update.selectionSet || update.transactions.some((tr) => tr.effects.some((effect) => effect.is(setSearchQuery)))) {
        show(getSearchQuery(update.state));
      }
    },
  };
}

const panelTheme = EditorView.theme({
  ".cm-searchMatch": { backgroundColor: "rgba(135, 120, 247, 0.18)", outline: "none" },
  ".cm-searchMatch.cm-searchMatch-selected": { backgroundColor: "rgba(135, 120, 247, 0.4)" },
  ".cm-search": { padding: "6px 16px", display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px" },
  ".cm-search-row": { display: "flex", alignItems: "center", gap: "6px" },
  ".cm-search .cm-textfield": {
    fontFamily: "inherit",
    fontSize: "12px",
    width: "220px",
    padding: "3px 8px",
    border: "1px solid #e5e7eb",
    borderRadius: "6px",
    backgroundColor: "#ffffff",
    color: "#1f2937",
    outline: "none",
  },
  ".cm-search .cm-textfield:focus": { borderColor: "#8778F7" },
  ".cm-search .cm-button": {
    padding: "2px 8px",
    border: "1px solid #e5e7eb",
    borderRadius: "6px",
    backgroundColor: "#ffffff",
    backgroundImage: "none",
    color: "#4b5563",
    cursor: "pointer",
  },
  ".cm-search .cm-button:hover": { backgroundColor: "#F5F3FE", color: "#3C307D" },
  ".cm-search label": { display: "inline-flex", alignItems: "center", gap: "2px", color: "#6b7280", cursor: "pointer" },
  ".cm-search-count": { minWidth: "64px", color: "#6b7280", whiteSpace: "nowrap" },
});

export const editorSearch: Extension = [search({ createPanel }), keymap.of(searchKeymap), panelTheme];
