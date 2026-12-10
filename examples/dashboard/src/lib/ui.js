// Shared Tailwind class strings, so a button looks the same on every page.
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

export const h1 = "font-serif text-3xl tracking-tight";
export const h2 = "text-sm font-semibold";
export const link = "underline decoration-rule underline-offset-4 hover:decoration-ink";

export const btn = `inline-flex h-8 cursor-pointer items-center justify-center rounded border border-ink/25 px-3 text-sm font-medium whitespace-nowrap hover:bg-wash disabled:cursor-not-allowed disabled:opacity-50 ${focus}`;
export const btnPrimary = `inline-flex h-8 cursor-pointer items-center justify-center rounded border border-ink bg-ink px-3 text-sm font-medium whitespace-nowrap text-paper hover:bg-ink/85 disabled:cursor-not-allowed disabled:opacity-50 ${focus}`;
export const btnDanger = `inline-flex h-8 cursor-pointer items-center justify-center rounded border border-red-700/40 px-3 text-sm font-medium whitespace-nowrap text-red-800 hover:bg-red-700/10 dark:border-red-400/40 dark:text-red-300 ${focus}`;

export const field = "flex flex-col gap-1 text-sm font-medium";
export const input = "h-8 w-full rounded border border-ink/25 bg-raised px-2.5 text-sm font-normal placeholder:text-soft focus:border-ink focus:outline-none";
export const textarea = "w-full rounded border border-ink/25 bg-raised px-2.5 py-2 text-sm leading-relaxed font-normal placeholder:text-soft focus:border-ink focus:outline-none";

// Tables sit directly on the page between two rules; no card around them.
export const table =
  "w-full border-y border-rule text-left text-sm " +
  "[&_th]:border-b [&_th]:border-rule [&_th]:px-3 [&_th]:py-2 [&_th]:text-xs [&_th]:font-medium [&_th]:whitespace-nowrap [&_th]:text-soft " +
  "[&_td]:border-b [&_td]:border-rule/60 [&_td]:px-3 [&_td]:py-2.5 [&_td]:whitespace-nowrap " +
  "[&_td:first-child]:pl-0 [&_td:last-child]:pr-0 [&_th:first-child]:pl-0 [&_th:last-child]:pr-0 [&_tbody_tr:last-child_td]:border-b-0";
export const num = "text-right tabular-nums";

// Text tabs: the current one is inked and underlined. The rule is an inset
// shadow so the underline can sit on it without overflowing the scroller.
export const tabs = "flex gap-5 overflow-x-auto text-sm shadow-[inset_0_-1px_0_var(--color-rule)]";
export const tab = "border-b-2 border-transparent pb-2 whitespace-nowrap text-soft hover:text-ink aria-[current=page]:border-ink aria-[current=page]:text-ink";
