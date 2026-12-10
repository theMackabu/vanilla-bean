"use server";

import { all, get, run, transaction, contains, paginate, log, STATUSES, TRANSITIONS, EARNING } from "../server/db.js";
import { requireUser, flash } from "../server/auth.js";

const DAY = 86_400_000;
const RANGES = { "7d": 7, "30d": 30, "90d": 90 };
const PAGE_SIZE = 12;

const ORDER_ROWS = `
  SELECT o.id, o.customer_id AS customerId, COALESCE(c.name, 'Deleted customer') AS customer,
         o.total, o.status, o.created_at AS createdAt,
         (SELECT SUM(qty) FROM order_items WHERE order_id = o.id) AS units
  FROM orders o LEFT JOIN customers c ON c.id = o.customer_id`;

function summarize(from, to) {
  const totals = get(
    `SELECT COUNT(*) AS orders,
            COALESCE(SUM(CASE WHEN status IN ${EARNING} THEN total END), 0) AS revenue,
            COUNT(CASE WHEN status IN ${EARNING} THEN 1 END) AS earning
     FROM orders WHERE created_at >= ? AND created_at < ?`,
    from, to,
  );
  const { customers } = get("SELECT COUNT(*) AS customers FROM customers WHERE created_at >= ? AND created_at < ?", from, to);
  return { revenue: totals.revenue, orders: totals.orders, average: totals.earning ? Math.round(totals.revenue / totals.earning) : 0, customers };
}

export function getOverview(range) {
  requireUser();
  const key = Object.hasOwn(RANGES, range) ? range : "30d";
  const days = RANGES[key];
  // Buckets are whole local days ending today.
  const end = new Date().setHours(24, 0, 0, 0);
  const start = end - days * DAY;

  const series = Array.from({ length: days }, (_, i) => ({ at: start + i * DAY, revenue: 0, orders: 0 }));
  const daily = all(
    `SELECT CAST((created_at - ?) / ${DAY} AS INTEGER) AS day, SUM(total) AS revenue, COUNT(*) AS orders
     FROM orders WHERE created_at >= ? AND created_at < ? AND status IN ${EARNING} GROUP BY day`,
    start, start, end,
  );
  for (const row of daily) Object.assign(series[Math.min(days - 1, row.day)], { revenue: row.revenue, orders: row.orders });

  const counts = new Map(
    all("SELECT status, COUNT(*) AS count FROM orders WHERE created_at >= ? AND created_at < ? GROUP BY status", start, end).map((r) => [r.status, r.count]),
  );

  return {
    range: key,
    days,
    current: summarize(start, end),
    previous: summarize(start - days * DAY, start),
    series,
    products: all(
      `SELECT p.id, p.name, SUM(i.qty) AS units, SUM(i.qty * i.price) AS revenue
       FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id
       WHERE o.created_at >= ? AND o.created_at < ? AND o.status IN ${EARNING}
       GROUP BY p.id ORDER BY revenue DESC LIMIT 5`,
      start, end,
    ),
    statuses: STATUSES.map((status) => ({ status, count: counts.get(status) ?? 0 })),
    recent: all(`${ORDER_ROWS} ORDER BY o.created_at DESC LIMIT 6`),
    activity: all("SELECT id, at, actor, text, href FROM activity ORDER BY id DESC LIMIT 7"),
  };
}

export function listOrders(query) {
  requireUser();
  const status = STATUSES.includes(query?.status) ? query.status : "";
  const q = String(query?.q ?? "").trim().replace(/^#/, "");
  const search = q ? "WHERE (CAST(o.id AS TEXT) LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\')" : "";
  const params = q ? [contains(q), contains(q)] : [];

  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  const grouped = all(`SELECT o.status, COUNT(*) AS count FROM orders o LEFT JOIN customers c ON c.id = o.customer_id ${search} GROUP BY o.status`, ...params);
  for (const row of grouped) counts[row.status] = row.count;
  counts[""] = grouped.reduce((sum, row) => sum + row.count, 0);

  const page = paginate(query, counts[status], PAGE_SIZE);
  const filter = status ? `${search ? search + " AND" : "WHERE"} o.status = ?` : search;
  const rows = all(`${ORDER_ROWS} ${filter} ORDER BY o.created_at DESC LIMIT ? OFFSET ?`, ...params, ...(status ? [status] : []), page.limit, page.offset);
  return { status, counts, rows, page: page.page, pages: page.pages, total: page.total };
}

export function getOrder(id) {
  const viewer = requireUser();
  const order = get(`${ORDER_ROWS} WHERE o.id = ?`, Number(id) || 0);
  if (!order) return null;
  const customer = get("SELECT email, city FROM customers WHERE id = ?", order.customerId);
  return {
    ...order,
    email: customer?.email ?? "",
    city: customer?.city ?? "",
    items: all("SELECT i.product_id AS productId, p.name, i.qty, i.price FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.order_id = ?", order.id),
    history: all("SELECT at, status, actor FROM order_events WHERE order_id = ? ORDER BY at DESC, rowid DESC", order.id),
    // Refunds are money out, so they're admin-only.
    next: TRANSITIONS[order.status].filter((status) => status !== "refunded" || viewer.role === "admin"),
  };
}

export async function setOrderStatus(form) {
  const user = requireUser();
  const id = Number(form.get("id")) || 0;
  const status = String(form.get("status"));
  const order = get("SELECT id, status FROM orders WHERE id = ?", id);
  if (!order) return flash("That order no longer exists.", "error");
  if (!TRANSITIONS[order.status].includes(status)) return flash(`An order that is ${order.status} can't become ${status}.`, "error");
  if (status === "refunded" && user.role !== "admin") return flash("Only admins can refund orders.", "error");

  transaction(() => {
    run("UPDATE orders SET status = ? WHERE id = ?", status, id);
    run("INSERT INTO order_events (order_id, at, status, actor) VALUES (?, ?, ?, ?)", id, Date.now(), status, user.name);
  });
  log(user.name, `Order #${id} marked ${status}`, "/app/orders/" + id);
  flash(`Order #${id} marked ${status}.`);
}

// Stands in for a storefront checkout so there is something live to watch.
export async function simulateOrder() {
  requireUser();
  const product = get("SELECT id, price, stock FROM products WHERE stock > 0 ORDER BY RANDOM() LIMIT 1");
  if (!product) return flash("Everything is out of stock. Restock a product first.", "error");
  const customer = get("SELECT id, name FROM customers ORDER BY RANDOM() LIMIT 1");
  if (!customer) return flash("Add a customer first.", "error");
  const qty = Math.min(product.stock, 1 + Math.floor(Math.random() * 3));
  const now = Date.now();

  const id = transaction(() => {
    const order = Number(run("INSERT INTO orders (customer_id, total, status, created_at) VALUES (?, ?, 'paid', ?)", customer.id, qty * product.price, now).lastInsertRowid);
    run("INSERT INTO order_items (order_id, product_id, qty, price) VALUES (?, ?, ?, ?)", order, product.id, qty, product.price);
    run("INSERT INTO order_events (order_id, at, status, actor) VALUES (?, ?, 'pending', 'Checkout'), (?, ?, 'paid', 'Checkout')", order, now, order, now);
    run("UPDATE products SET stock = stock - ? WHERE id = ?", qty, product.id);
    return order;
  });
  log(customer.name, `Placed order #${id}`, "/app/orders/" + id);
  flash(`New order #${id} from ${customer.name}.`);
}
