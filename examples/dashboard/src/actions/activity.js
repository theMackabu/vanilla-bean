"use server";

import { all, get, paginate } from "../server/db.js";
import { requireUser } from "../server/auth.js";

export function listActivity(query) {
  requireUser();
  const page = paginate(query, get("SELECT COUNT(*) AS total FROM activity").total, 20);
  return {
    rows: all("SELECT id, at, actor, text, href FROM activity ORDER BY id DESC LIMIT ? OFFSET ?", page.limit, page.offset),
    page: page.page,
    pages: page.pages,
    total: page.total,
  };
}
