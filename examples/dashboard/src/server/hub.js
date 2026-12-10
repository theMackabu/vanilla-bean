// Connected dashboard sockets. Lives on globalThis so dev HMR and the
// separately-loaded API module graph share one set.
const sockets = (globalThis.__roasteryHub ??= new Set());

export function join(ws) {
  sockets.add(ws);
}

export function leave(ws) {
  sockets.delete(ws);
}

export function publish(type) {
  const message = JSON.stringify({ type, at: Date.now() });
  for (const ws of sockets) {
    try {
      ws.send(message);
    } catch {
      sockets.delete(ws);
    }
  }
}
