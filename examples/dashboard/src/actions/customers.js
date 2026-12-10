"use server";

import { redirect } from "vanilla-bean";
import { all, get, run, contains, paginate, log, EARNING } from "../server/db.js";
import { requireUser, flash } from "../server/auth.js";

const PAGE_SIZE = 12;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const text = (value, max = 120) => String(value ?? "").trim().slice(0, max);

const WITH_TOTALS = `
  SELECT c.id, c.name, c.email, c.city, c.notes, c.created_at AS createdAt,
         COUNT(o.id) AS orders,
         COALESCE(SUM(CASE WHEN o.status IN ${EARNING} THEN o.total END), 0) AS spent,
         MAX(o.created_at) AS lastOrderAt
  FROM customers c LEFT JOIN orders o ON o.customer_id = c.id`;

export function listCustomers(query) {
  requireUser();
  const q = text(query?.q);
  const search = q ? "WHERE c.name LIKE ? ESCAPE '\\' OR c.email LIKE ? ESCAPE '\\' OR c.city LIKE ? ESCAPE '\\'" : "";
  const params = q ? [contains(q), contains(q), contains(q)] : [];
  const { total } = get(`SELECT COUNT(*) AS total FROM customers c ${search}`, ...params);
  const page = paginate(query, total, PAGE_SIZE);
  const rows = all(`${WITH_TOTALS} ${search} GROUP BY c.id ORDER BY spent DESC, c.name LIMIT ? OFFSET ?`, ...params, page.limit, page.offset);
  return { rows, page: page.page, pages: page.pages, total };
}

export function getCustomer(id) {
  const viewer = requireUser();
  const customer = get(`${WITH_TOTALS} WHERE c.id = ? GROUP BY c.id`, Number(id) || 0);
  if (!customer) return null;
  return {
    ...customer,
    canDelete: viewer.role === "admin",
    history: all("SELECT id, total, status, created_at AS createdAt FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 10", customer.id),
  };
}

export async function createCustomer(form) {
  const user = requireUser();
  const name = text(form.get("name"), 60);
  const email = text(form.get("email")).toLowerCase();
  const city = text(form.get("city"), 40) || "Unknown";
  if (!name || !EMAIL.test(email)) return flash("Enter a name and a valid email.", "error");
  if (get("SELECT 1 FROM customers WHERE email = ?", email)) return flash("A customer with that email already exists.", "error");

  const id = Number(run("INSERT INTO customers (name, email, city, created_at) VALUES (?, ?, ?, ?)", name, email, city, Date.now()).lastInsertRowid);
  log(user.name, `Added customer ${name}`, "/app/customers/" + id);
  flash(`${name} added.`);
  redirect("/app/customers/" + id);
}

export async function saveCustomerNotes(form) {
  requireUser();
  const { changes } = run("UPDATE customers SET notes = ? WHERE id = ?", text(form.get("notes"), 2000), Number(form.get("id")) || 0);
  flash(changes ? "Notes saved." : "That customer no longer exists.", changes ? "ok" : "error");
}

export async function deleteCustomer(form) {
  const user = requireUser();
  if (user.role !== "admin") return flash("Only admins can delete customers.", "error");
  const customer = get("SELECT id, name FROM customers WHERE id = ?", Number(form.get("id")) || 0);
  if (!customer) return flash("That customer no longer exists.", "error");
  run("DELETE FROM customers WHERE id = ?", customer.id);
  log(user.name, `Deleted customer ${customer.name}`, "/app/customers");
  flash(`${customer.name} deleted. Their orders are kept.`);
  redirect("/app/customers");
}
