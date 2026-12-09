export const NAV_MIME = "application/vnd.vanilla-bean.nav+json";

export function extractNav(document: Document): { islands: Record<string, string[]>; head: { title: string; meta: string[] } } {
  const islands: Record<string, string[]> = Object.create(null);
  for (const el of document.querySelectorAll('island[data-mode="server"][data-key]')) {
    (islands[el.getAttribute("data-key")!] ??= []).push(el.innerHTML);
  }
  const titleEl = document.querySelector("title");
  return {
    islands,
    head: {
      title: titleEl ? titleEl.textContent : "",
      meta: [...document.head.querySelectorAll("[data-head]")].map((el: any) => el.outerHTML),
    },
  };
}
