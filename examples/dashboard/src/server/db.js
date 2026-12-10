// SQLite through node:sqlite. The file is created and seeded on first run;
// delete .data/ to start over. Only actions/, api/ and middleware.js import
// from src/server, so none of this reaches the browser.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { publish } from "./hub.js";

const DAY = 86_400_000;
const FILE = process.env.ROASTERY_DB || path.join(process.cwd(), ".data", "roastery.db");

export const STATUSES = ["pending", "paid", "fulfilled", "refunded", "cancelled"];
export const TRANSITIONS = {
  pending: ["paid", "cancelled"],
  paid: ["fulfilled", "refunded"],
  fulfilled: ["refunded"],
  refunded: [],
  cancelled: [],
};
// Orders in these states count as revenue.
export const EARNING = "('paid', 'fulfilled')";

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL CHECK (role IN ('admin', 'member')),
    password TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    agent TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    seen_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    origin TEXT NOT NULL,
    roast TEXT NOT NULL,
    price INTEGER NOT NULL,
    stock INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    city TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  );
  -- customer_id is deliberately not a foreign key: deleting a customer keeps their orders.
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL,
    total INTEGER NOT NULL,
    status TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS orders_created ON orders (created_at);
  CREATE INDEX IF NOT EXISTS orders_customer ON orders (customer_id);
  CREATE TABLE IF NOT EXISTS order_items (
    order_id INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products (id),
    qty INTEGER NOT NULL,
    price INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS order_items_order ON order_items (order_id);
  CREATE TABLE IF NOT EXISTS order_events (
    order_id INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    at INTEGER NOT NULL,
    status TEXT NOT NULL,
    actor TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS order_events_order ON order_events (order_id);
  CREATE TABLE IF NOT EXISTS activity (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at INTEGER NOT NULL,
    actor TEXT NOT NULL,
    text TEXT NOT NULL,
    href TEXT NOT NULL
  );
`;

export function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + scryptSync(password, salt, 32).toString("hex");
}

export function verifyPassword(password, stored) {
  const [salt, hash] = String(stored).split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  return timingSafeEqual(scryptSync(String(password), salt, expected.length), expected);
}

// Session tokens are stored hashed, so a copy of the database can't be replayed as cookies.
export const hashToken = (token) => createHash("sha256").update(String(token)).digest("hex");

function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seed(database) {
  const rand = mulberry32(20261209);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const now = Date.now();
  const insert = (sql) => database.prepare(sql);

  const password = hashPassword("vanilla");
  const team = [
    ["Ada Lovelace", "ada@roastery.dev", "admin", 400],
    ["Grace Hopper", "grace@roastery.dev", "member", 210],
    ["Linus Pauling", "linus@roastery.dev", "member", 45],
  ];
  const addUser = insert("INSERT INTO users (name, email, role, password, created_at) VALUES (?, ?, ?, ?, ?)");
  for (const [name, email, role, days] of team) addUser.run(name, email, role, password, now - days * DAY);

  const products = [
    ["Yirgacheffe Natural", "Ethiopia", "Light", 2100, 64, 9],
    ["Huila Washed", "Colombia", "Medium", 1800, 120, 14],
    ["Antigua Honey", "Guatemala", "Medium", 1900, 38, 7],
    ["Sumatra Mandheling", "Indonesia", "Dark", 1700, 9, 6],
    ["Kenya AA Nyeri", "Kenya", "Light", 2400, 51, 8],
    ["House Espresso Blend", "Blend", "Dark", 1600, 210, 16],
    ["Decaf Sugarcane", "Colombia", "Medium", 1750, 4, 4],
    ["Geisha Reserve", "Panama", "Light", 4200, 17, 2],
  ].map(([name, origin, roast, price, stock, weight], i) => ({ id: i + 1, name, origin, roast, price, stock, weight }));
  const addProduct = insert("INSERT INTO products (id, name, origin, roast, price, stock) VALUES (?, ?, ?, ?, ?, ?)");
  for (const p of products) addProduct.run(p.id, p.name, p.origin, p.roast, p.price, p.stock);
  const weightTotal = products.reduce((sum, p) => sum + p.weight, 0);
  const pickProduct = () => {
    let r = rand() * weightTotal;
    for (const product of products) if ((r -= product.weight) < 0) return product;
    return products[0];
  };

  const first = ["Maya", "Noah", "Iris", "Theo", "Lena", "Omar", "Nina", "Hugo", "Zoe", "Milo", "Ruth", "Kai", "Elsa", "Jude", "Vera", "Finn", "Cleo", "Arlo", "Dara", "Remy"];
  const last = ["Okafor", "Lindqvist", "Tanaka", "Moreau", "Castillo", "Novak", "Haddad", "Fischer", "Rossi", "Kaplan", "Nguyen", "Brennan", "Sato", "Varga", "Ibarra", "Larsen"];
  const cities = ["Portland", "Austin", "Brooklyn", "Oakland", "Chicago", "Denver", "Seattle", "Montreal", "Asheville", "Minneapolis"];
  const customers = [];
  const taken = new Set();
  const addCustomer = insert("INSERT INTO customers (id, name, email, city, created_at) VALUES (?, ?, ?, ?, ?)");
  while (customers.length < 42) {
    const name = pick(first) + " " + pick(last);
    if (taken.has(name)) continue;
    taken.add(name);
    const customer = { id: customers.length + 1, name, createdAt: now - Math.floor(rand() * 150 + 1) * DAY };
    customers.push(customer);
    addCustomer.run(customer.id, name, name.toLowerCase().replace(" ", ".") + "@example.com", pick(cities), customer.createdAt);
  }

  const staff = team.map(([name]) => name);
  const orders = [];
  for (let day = 120; day >= 0; day--) {
    // A gentle upward trend with a quieter weekend.
    const weekday = new Date(now - day * DAY).getDay();
    const count = Math.round((2 + (120 - day) / 40) * (weekday === 0 || weekday === 6 ? 0.6 : 1) + rand() * 2.5);
    for (let n = 0; n < count; n++) {
      const createdAt = Math.min(now - 60_000, now - day * DAY - Math.floor(rand() * DAY * 0.9));
      const eligible = customers.filter((c) => c.createdAt <= createdAt);
      const items = [];
      for (let line = 1 + Math.floor(rand() * 2.4); line > 0; line--) {
        const product = pickProduct();
        const existing = items.find((item) => item.productId === product.id);
        if (existing) existing.qty++;
        else items.push({ productId: product.id, qty: 1 + Math.floor(rand() * 3), price: product.price });
      }
      const roll = rand();
      const age = (now - createdAt) / DAY;
      const status =
        age < 0.5 ? (roll < 0.5 ? "pending" : "paid")
        : age < 2 ? (roll < 0.15 ? "pending" : roll < 0.6 ? "paid" : "fulfilled")
        : roll < 0.9 ? "fulfilled" : roll < 0.96 ? "refunded" : "cancelled";
      const events = [[createdAt, "pending", "Checkout"]];
      if (status !== "pending" && status !== "cancelled") events.push([createdAt + 4 * 60_000, "paid", "Checkout"]);
      if (status === "fulfilled" || status === "refunded") events.push([Math.min(now, createdAt + DAY * 0.6), "fulfilled", pick(staff)]);
      if (status === "refunded" || status === "cancelled") events.push([Math.min(now, createdAt + DAY * 1.4), status, pick(staff)]);
      orders.push({ customerId: (eligible.length ? pick(eligible) : customers[0]).id, items, status, createdAt, events });
    }
  }

  // Number orders in the order they were placed.
  orders.sort((a, b) => a.createdAt - b.createdAt);
  const addOrder = insert("INSERT INTO orders (id, customer_id, total, status, created_at) VALUES (?, ?, ?, ?, ?)");
  const addItem = insert("INSERT INTO order_items (order_id, product_id, qty, price) VALUES (?, ?, ?, ?)");
  const addEvent = insert("INSERT INTO order_events (order_id, at, status, actor) VALUES (?, ?, ?, ?)");
  const addActivity = insert("INSERT INTO activity (at, actor, text, href) VALUES (?, ?, ?, ?)");
  orders.forEach((order, index) => {
    const id = 1001 + index;
    const total = order.items.reduce((sum, item) => sum + item.qty * item.price, 0);
    addOrder.run(id, order.customerId, total, order.status, order.createdAt);
    for (const item of order.items) addItem.run(id, item.productId, item.qty, item.price);
    for (const [at, status, actor] of order.events) addEvent.run(id, at, status, actor);
    if (index >= orders.length - 12) {
      const [at, status, actor] = order.events.at(-1);
      addActivity.run(at, actor, `Order #${id} marked ${status}`, "/app/orders/" + id);
    }
  });
}

function open() {
  if (FILE !== ":memory:") mkdirSync(path.dirname(FILE), { recursive: true });
  const database = new DatabaseSync(FILE);
  database.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 2000;");
  database.exec(SCHEMA);
  if (!database.prepare("SELECT 1 FROM users LIMIT 1").get()) {
    database.exec("BEGIN");
    seed(database);
    database.exec("COMMIT");
  }
  return database;
}

// One connection per process, kept on globalThis so dev-server module reloads reuse it.
const db = (globalThis.__roasterySqlite ??= open());
const statements = (globalThis.__roasteryStatements ??= new Map());

function statement(sql) {
  let prepared = statements.get(sql);
  if (!prepared) statements.set(sql, (prepared = db.prepare(sql)));
  return prepared;
}

export const all = (sql, ...params) => statement(sql).all(...params);
export const get = (sql, ...params) => statement(sql).get(...params) ?? null;
export const run = (sql, ...params) => statement(sql).run(...params);

export function transaction(work) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

// "%text%" for LIKE ... ESCAPE '\', with the user's own wildcards made literal.
export const contains = (text) => "%" + String(text).replace(/[\\%_]/g, "\\$&") + "%";

export function paginate(query, total, size) {
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(pages, Math.max(1, Number.parseInt(query?.page, 10) || 1));
  return { page, pages, total, limit: size, offset: (page - 1) * size };
}

export function log(actor, text, href) {
  run("INSERT INTO activity (at, actor, text, href) VALUES (?, ?, ?, ?)", Date.now(), actor, text, href);
  publish("activity");
}
