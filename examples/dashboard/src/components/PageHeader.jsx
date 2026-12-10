import { h1 } from "../lib/ui.js";

export function PageHeader({ title, children }) {
  return (
    <header class="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <h1 class={h1}>{title}</h1>
      <div class="flex flex-wrap items-center gap-2">{children}</div>
    </header>
  );
}
