import { randomBytes } from "node:crypto";
import { cookies, headers, redirect } from "vanilla-bean";
import { get, run, hashToken } from "./db.js";

export const SESSION_COOKIE = "sid";
const WEEK = 60 * 60 * 24 * 7;

function userForToken(token) {
  if (!token) return null;
  const now = Date.now();
  const row = get(
    `SELECT u.id, u.name, u.email, u.role, u.password, s.id AS sessionId, s.seen_at AS seenAt, s.expires_at AS expiresAt
     FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`,
    hashToken(token),
  );
  if (!row) return null;
  if (row.expiresAt < now) {
    run("DELETE FROM sessions WHERE id = ?", row.sessionId);
    return null;
  }
  // "Last active" only needs minute precision; skip the write on most requests.
  if (now - row.seenAt > 60_000) run("UPDATE sessions SET seen_at = ? WHERE id = ?", now, row.sessionId);
  return row;
}

// The signed-in user, with `sessionId` for the session this request came in on.
export function currentUser() {
  return userForToken(cookies().get(SESSION_COOKIE));
}

export function requireUser() {
  const user = currentUser();
  if (!user) redirect("/login");
  return user;
}

export function startSession(userId) {
  const token = randomBytes(32).toString("hex");
  const now = Date.now();
  run(
    "INSERT INTO sessions (token_hash, user_id, agent, created_at, seen_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)",
    hashToken(token), userId, describeAgent(headers().get("user-agent") || ""), now, now, now + WEEK * 1000,
  );
  // Add `secure: true` when serving over HTTPS.
  cookies().set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", maxAge: WEEK });
}

export function endSession() {
  const token = cookies().get(SESSION_COOKIE);
  if (token) run("DELETE FROM sessions WHERE token_hash = ?", hashToken(token));
  cookies().delete(SESSION_COOKIE);
}

// A one-shot message the client-side <Toaster> picks up after the next render.
export function flash(text, tone = "ok") {
  cookies().set("flash", JSON.stringify({ text, tone }), { sameSite: "lax", maxAge: 20 });
}

// API routes and sockets get a plain Request rather than a render context.
export function userFromRequest(request) {
  const header = request.headers.get("cookie") || "";
  const match = header.match(new RegExp("(?:^|;\\s*)" + SESSION_COOKIE + "=([^;]+)"));
  return userForToken(match ? decodeURIComponent(match[1]) : null);
}

function describeAgent(ua) {
  const browser = /Firefox\//.test(ua) ? "Firefox" : /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Unknown browser";
  const os = /Mac OS X/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}
