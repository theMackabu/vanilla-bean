import { withQuery } from "../lib/format.js";
import { link as linkStyle } from "../lib/ui.js";

// Server-rendered pagination: plain links, so it works without any client JS.
export function pager(query, { page, pages, total }, noun) {
  const link = (label, target, enabled) =>
    enabled ? (
      <a class={linkStyle} href={withQuery(query, { page: target > 1 ? target : null })}>
        {label}
      </a>
    ) : (
      <span class="opacity-50">{label}</span>
    );

  return (
    <footer class="mt-3 flex items-center justify-between gap-3 text-sm text-soft">
      <span class="tabular-nums">
        {total} {total === 1 ? noun : noun + "s"}
        {pages > 1 ? ` · page ${page} of ${pages}` : ""}
      </span>
      {pages > 1 && (
        <nav class="flex gap-4" aria-label="Pagination">
          {link("Previous", page - 1, page > 1)}
          {link("Next", page + 1, page < pages)}
        </nav>
      )}
    </footer>
  );
}
