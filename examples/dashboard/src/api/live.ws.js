import { join, leave } from "../server/hub.js";
import { userFromRequest } from "../server/auth.js";

// /api/live pushes a tiny "something changed" message; clients respond by
// re-fetching the server-rendered parts of whatever page they are on.
export function open(ws, { request }) {
  if (!userFromRequest(request)) return ws.close(4401, "unauthorized");
  join(ws);
}

export function close(ws) {
  leave(ws);
}
