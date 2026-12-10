# Roastery — a vanilla bean dashboard

An operations dashboard for a small coffee roaster: sign-in, roles, orders,
customers, inventory, a team page and live updates.

```bash
ant install   # once, from the repo root
ant dev       # http://localhost:8343
ant build     # → .vanilla/
ant start     # serve the build on http://localhost:9454
```

Sign in with `ada@roastery.dev` (admin) or `grace@roastery.dev` (member).
The password for both is `vanilla`.

## How it is put together

| Piece | Where | Framework feature |
| --- | --- | --- |
| Route guard, `?next=` return | `src/middleware.js` | middleware + `redirect()` |
| Sessions, password hashing | `src/server/auth.js` | `cookies()` (httpOnly session cookie) |
| Storage | `src/server/db.js` | SQLite through `node:sqlite` |
| Reads and writes | `src/actions/*.js` | `"use server"` actions |
| Tables, charts, stat tiles | `"use server"` components in each page | server components, zero client JS |
| Mutations | `<form action={…}>` around server-rendered buttons | form actions + `revalidate()` |
| Search box | `src/components/Search.jsx` | `navigate.params` + `revalidate()` |
| Live refresh | `src/api/live.ws.js`, `src/components/Live.jsx` | `*.ws.js` route + `"use client"` |
| CSV export | `src/api/orders/export.js` | API route |
| Dashboard shell | `src/pages/app/layout.jsx` | nested layout that persists across navigations |

Two rules keep server code off the client:

- Pages and components import server data only through `src/actions/`. Those
  files compile to RPC stubs in the browser; `src/server/` is never imported
  from a page.
- Every action checks the session itself. Anything exported from a
  `"use server"` file is a public endpoint, whether or not a page links to it.

Data lives in a SQLite file at `.data/roastery.db`, created and seeded on first
run. Delete `.data/` to start over, or point `ROASTERY_DB` somewhere else.

Styling is Tailwind utilities in the markup. `src/assets/index.css` holds only
the theme tokens, and `src/lib/ui.js` holds the class strings shared between
pages (buttons, inputs, tables).
