import { all, STATUSES } from "../../server/db.js";
import { userFromRequest } from "../../server/auth.js";

const cell = (value) => {
  const text = String(value);
  // Quote when needed, and defuse spreadsheet formulas in user-entered names.
  const safe = /^[=+\-@]/.test(text) ? "'" + text : text;
  return /[",\n]/.test(safe) ? '"' + safe.replaceAll('"', '""') + '"' : safe;
};

// GET /api/orders/export?status=paid  →  orders.csv
export function GET(request, { query }) {
  if (!userFromRequest(request)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const status = STATUSES.includes(query.status) ? query.status : null;
  const rows = all(
    `SELECT o.id, o.created_at AS createdAt, COALESCE(c.name, '') AS customer, o.status, o.total
     FROM orders o LEFT JOIN customers c ON c.id = o.customer_id
     WHERE ?1 IS NULL OR o.status = ?1 ORDER BY o.created_at DESC`,
    status,
  ).map((o) => [o.id, new Date(o.createdAt).toISOString(), o.customer, o.status, (o.total / 100).toFixed(2)]);
  const csv = [["order", "placed_at", "customer", "status", "total_usd"], ...rows].map((r) => r.map(cell).join(",")).join("\n");
  return new Response(csv + "\n", {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="orders.csv"' },
  });
}
