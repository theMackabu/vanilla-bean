import { signal, onCleanup, revalidate } from "vanilla-bean";

// Holds a socket to /api/live. When anyone changes data, the server pings every
// open dashboard and each one re-fetches its server-rendered islands.
export default function Live() {
  "use client";
  const online = signal(false);
  let socket;
  let retry;
  let refresh;
  let closed = false;
  let delay = 1000;

  // Re-rendering replaces server-rendered form fields, so wait until nobody is
  // typing into one before refreshing.
  const editing = () => document.activeElement?.matches?.("input:not([type=search]), textarea, select");
  const schedule = (wait) => {
    clearTimeout(refresh);
    refresh = setTimeout(() => (editing() ? schedule(1000) : revalidate()), wait);
  };

  const connect = () => {
    socket = new WebSocket(new URL("/api/live", location.href));
    socket.onopen = () => {
      online = true;
      delay = 1000;
    };
    socket.onmessage = () => schedule(250);
    socket.onclose = (event) => {
      online = false;
      // 4401 means the session is gone; the next navigation will send us to /login.
      if (closed || event.code === 4401) return;
      retry = setTimeout(connect, delay);
      delay = Math.min(delay * 2, 15000);
    };
  };

  connect();
  onCleanup(() => {
    closed = true;
    clearTimeout(retry);
    clearTimeout(refresh);
    socket.close();
  });

  return (
    <span class="flex items-center gap-1.5 text-xs text-soft" title="Updates arrive over a WebSocket">
      <span class={online ? "size-1.5 rounded-full bg-emerald-600" : "size-1.5 rounded-full bg-soft"} />
      {online ? "Live" : "Offline"}
    </span>
  );
}

Live.fallback = () => <span class="text-xs text-soft">Offline</span>;
