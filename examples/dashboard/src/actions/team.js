"use server";

import { all, get, run, hashPassword, log } from "../server/db.js";
import { requireUser, flash } from "../server/auth.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const text = (value, max = 120) => String(value ?? "").trim().slice(0, max);

export function listTeam() {
  const viewer = requireUser();
  return {
    isAdmin: viewer.role === "admin",
    members: all("SELECT id, name, email, role, created_at AS createdAt FROM users ORDER BY created_at").map((member) => ({ ...member, you: member.id === viewer.id })),
  };
}

export async function inviteMember(form) {
  const user = requireUser();
  if (user.role !== "admin") return flash("Only admins can invite people.", "error");
  const name = text(form.get("name"), 60);
  const email = text(form.get("email")).toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!name || !EMAIL.test(email)) return flash("Enter a name and a valid email.", "error");
  if (password.length < 8) return flash("Use at least 8 characters for the temporary password.", "error");
  if (get("SELECT 1 FROM users WHERE email = ?", email)) return flash("Someone with that email is already on the team.", "error");

  run("INSERT INTO users (name, email, role, password, created_at) VALUES (?, ?, 'member', ?, ?)", name, email, hashPassword(password), Date.now());
  log(user.name, `Invited ${name}`, "/app/team");
  flash(`${name} can now sign in with the temporary password.`);
}

// One form wraps the whole member table; each button submits "op:userId".
export async function updateMember(form) {
  const user = requireUser();
  if (user.role !== "admin") return flash("Only admins can manage the team.", "error");
  const [op, id] = String(form.get("op") ?? "").split(":");
  const member = get("SELECT id, name FROM users WHERE id = ?", Number(id) || 0);
  if (!member) return flash("That person is no longer on the team.", "error");
  if (member.id === user.id) return flash("You can't change your own role or remove yourself.", "error");

  if (op === "promote" || op === "demote") {
    const role = op === "promote" ? "admin" : "member";
    const label = role === "admin" ? "an admin" : "a member";
    run("UPDATE users SET role = ? WHERE id = ?", role, member.id);
    log(user.name, `Made ${member.name} ${label}`, "/app/team");
    return flash(`${member.name} is now ${label}.`);
  }
  if (op === "remove") {
    // Their sessions go with them (ON DELETE CASCADE).
    run("DELETE FROM users WHERE id = ?", member.id);
    log(user.name, `Removed ${member.name} from the team`, "/app/team");
    return flash(`${member.name} removed and signed out everywhere.`);
  }
  flash("Unknown action.", "error");
}
