"use server";

import { redirect } from "vanilla-bean";
import { all, get, run, hashPassword, verifyPassword, log } from "../server/db.js";
import { currentUser, requireUser, startSession, endSession, flash } from "../server/auth.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const text = (value, max = 120) => String(value ?? "").trim().slice(0, max);
const safeNext = (next) => (typeof next === "string" && /^\/(?!\/)/.test(next) ? next : "/app");
const emailTaken = (email, exceptId = 0) => !!get("SELECT 1 FROM users WHERE email = ? AND id != ?", email, exceptId);

// Slow down password guessing: five misses per email locks it for a minute.
const attempts = new Map();
function throttled(email) {
  const entry = attempts.get(email);
  return !!entry && entry.count >= 5 && Date.now() - entry.at < 60_000;
}
function miss(email) {
  const entry = attempts.get(email);
  if (!entry || Date.now() - entry.at > 60_000) attempts.set(email, { count: 1, at: Date.now() });
  else entry.count++;
}

export async function login(input) {
  const email = text(input?.email).toLowerCase();
  const password = String(input?.password ?? "");
  if (throttled(email)) return { error: "Too many attempts. Try again in a minute." };

  const user = get("SELECT id, password FROM users WHERE email = ?", email);
  if (!user || !verifyPassword(password, user.password)) {
    miss(email);
    return { error: "That email and password don't match." };
  }
  attempts.delete(email);
  startSession(user.id);
  redirect(safeNext(input?.next));
}

export async function signup(input) {
  const name = text(input?.name, 60);
  const email = text(input?.email).toLowerCase();
  const password = String(input?.password ?? "");
  if (!name) return { error: "Enter your name." };
  if (!EMAIL.test(email)) return { error: "Enter a valid email address." };
  if (password.length < 8) return { error: "Use at least 8 characters for the password." };
  if (emailTaken(email)) return { error: "An account with that email already exists." };

  const { lastInsertRowid } = run(
    "INSERT INTO users (name, email, role, password, created_at) VALUES (?, ?, 'member', ?, ?)",
    name, email, hashPassword(password), Date.now(),
  );
  log(name, "Joined the team", "/app/team");
  startSession(Number(lastInsertRowid));
  redirect("/app");
}

export async function logout() {
  endSession();
  redirect("/login");
}

export function getViewer() {
  const user = currentUser();
  return user ? { id: user.id, name: user.name, email: user.email, role: user.role } : null;
}

export async function updateProfile(form) {
  const user = requireUser();
  const name = text(form.get("name"), 60);
  const email = text(form.get("email")).toLowerCase();
  if (!name || !EMAIL.test(email)) return flash("Enter a name and a valid email.", "error");
  if (emailTaken(email, user.id)) return flash("That email is already in use.", "error");
  run("UPDATE users SET name = ?, email = ? WHERE id = ?", name, email, user.id);
  flash("Profile saved.");
}

export async function changePassword(form) {
  const user = requireUser();
  const next = String(form.get("next") ?? "");
  if (!verifyPassword(String(form.get("current") ?? ""), user.password)) return flash("Current password is incorrect.", "error");
  if (next.length < 8) return flash("Use at least 8 characters for the new password.", "error");
  run("UPDATE users SET password = ? WHERE id = ?", hashPassword(next), user.id);
  // Changing the password signs every other device out.
  run("DELETE FROM sessions WHERE user_id = ? AND id != ?", user.id, user.sessionId);
  flash("Password changed. Other sessions were signed out.");
}

export function listSessions() {
  const user = requireUser();
  return all(
    `SELECT id, agent, created_at AS createdAt, seen_at AS seenAt, id = ? AS current
     FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY current DESC, seen_at DESC`,
    user.sessionId, user.id, Date.now(),
  ).map((session) => ({ ...session, current: !!session.current }));
}

export async function revokeSession(form) {
  const user = requireUser();
  const id = String(form.get("id") ?? "");
  const { changes } =
    id === "others"
      ? run("DELETE FROM sessions WHERE user_id = ? AND id != ?", user.id, user.sessionId)
      : run("DELETE FROM sessions WHERE user_id = ? AND id != ? AND id = ?", user.id, user.sessionId, Number(id) || 0);
  flash(changes ? `Signed out ${changes} session${changes === 1 ? "" : "s"}.` : "No other sessions to sign out.");
}
