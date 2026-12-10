import { signal, onCleanup } from "vanilla-bean";

// Server actions leave a short-lived "flash" cookie. Whenever the page content
// changes (a navigation, or a refresh after a form action) this picks it up,
// clears it, and shows it once.
export default function Toaster() {
  "use client";
  const toast = signal(null);
  let timer;

  const check = () => {
    const match = document.cookie.match(/(?:^|;\s*)flash=([^;]+)/);
    if (!match) return;
    document.cookie = "flash=; Max-Age=0; Path=/";
    try {
      toast = JSON.parse(decodeURIComponent(match[1]));
    } catch {
      return;
    }
    clearTimeout(timer);
    timer = setTimeout(() => (toast = null), 4500);
  };

  const observer = new MutationObserver(check);
  observer.observe(document.getElementById("root"), { childList: true, subtree: true });
  onCleanup(() => {
    observer.disconnect();
    clearTimeout(timer);
  });
  check();

  return (
    <div class="pointer-events-none fixed bottom-5 left-5 z-50" role="status" aria-live="polite">
      {toast && (
        <div class="flex items-center gap-2 rounded bg-ink px-3 py-2 text-sm text-paper shadow-lg">
          <span class={toast.tone === "error" ? "size-2 rounded-full bg-red-400" : "size-2 rounded-full bg-emerald-400"} />
          {toast.text}
        </div>
      )}
    </div>
  );
}
