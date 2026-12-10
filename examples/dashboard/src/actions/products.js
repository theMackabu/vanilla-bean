"use server";

import { all, get, run, log, EARNING } from "../server/db.js";
import { requireUser, flash } from "../server/auth.js";

const LOW_STOCK = 10;
const RESTOCK = 24;

export function listProducts() {
  requireUser();
  return all(
    `SELECT p.id, p.name, p.origin, p.roast, p.price, p.stock,
            COALESCE((SELECT SUM(i.qty) FROM order_items i JOIN orders o ON o.id = i.order_id
                      WHERE i.product_id = p.id AND o.created_at >= ? AND o.status IN ${EARNING}), 0) AS sold
     FROM products p ORDER BY p.id`,
    Date.now() - 30 * 86_400_000,
  ).map((product) => ({ ...product, low: product.stock <= LOW_STOCK }));
}

export async function restock(form) {
  const user = requireUser();
  const id = Number(form.get("id")) || 0;
  if (!run(`UPDATE products SET stock = stock + ${RESTOCK} WHERE id = ?`, id).changes) return flash("That product no longer exists.", "error");
  const product = get("SELECT name, stock FROM products WHERE id = ?", id);
  log(user.name, `Restocked ${product.name} (+${RESTOCK} bags)`, "/app/products");
  flash(`${product.name} restocked to ${product.stock} bags.`);
}
