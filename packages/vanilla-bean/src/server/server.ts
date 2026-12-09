import { handleAction, withResHeaders } from "./action-response.ts";
import { attachSocket, type SocketRoute } from "./socket.ts";
import { NAV_MIME, extractNav } from "./nav.ts";
import { Elysia } from "elysia";
import { parseHTML } from "linkedom";

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { brand, c } from "../log.ts";
import { handleApi, socketRoute } from "./api-routes.ts";
import { fillRuntime, fillChunk, tagBoundaries } from "./streaming.ts";
import { shimFromLinkedom, SNode } from "./fast-dom.ts";

import {
  preloadAll,
  setStaticData,
  disposeRender,
  renderRouteToDocument,
  matchRoute,
  hasAction,
  runAction,
  trackAsync,
  settle,
  makeCtx,
  isRedirect,
  installTimerGuard,
} from "vanilla-bean";

installTimerGuard("warn");

const RENDER_TIMEOUT = Number(process.env.RENDER_TIMEOUT) || 5000;

const here = path.dirname(fileURLToPath(import.meta.url));
const DIST = process.env.DIST || path.resolve(here, "dist");
const PORT = Number(process.env.PORT) || 9454;

const shellFile = path.join(here, "server", "shell.html");
const shell = fs.readFileSync(fs.existsSync(shellFile) ? shellFile : path.join(DIST, "index.html"), "utf8");

await preloadAll();

const baseTemplate = parseHTML(shell);
const baked = baseTemplate.document.getElementById("_vanilla_static");
if (baked) setStaticData(JSON.parse(baked.textContent || "{}"));
const baseShim = shimFromLinkedom(baseTemplate.document);

const cloneDoc = (): any => baseShim.cloneNode(true);
const docNode: any = SNode;

function splitAtBody(document: Document): [string, string] {
  document.body.appendChild(document.createComment("vb-stream"));
  const html = "<!doctype html>\n" + document.documentElement.outerHTML;
  const i = html.indexOf("<!--vb-stream-->");
  return [html.slice(0, i), html.slice(i + "<!--vb-stream-->".length)];
}

type EncodedStore = { br?: Buffer | Promise<Buffer>; gzip?: Buffer | Promise<Buffer> };
type CacheEntry = EncodedStore & { html: string; status: number; buf?: Buffer };
const cachePage = (key: string, html: string, status: number): void => {
  pageCache.set(key, { html, status });
  if (pageCache.size > CACHE_MAX) pageCache.delete(pageCache.keys().next().value as string);
};

function settleCapped(tracker: Set<Promise<unknown>>, onSettled?: () => void): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    settle(tracker, onSettled).then(() => tracker.size === 0),
    new Promise<false>((r) => (timer = setTimeout(() => r(false), RENDER_TIMEOUT))),
  ]).finally(() => clearTimeout(timer));
}

const enc = new TextEncoder();

type HtmlOut =
  | { kind: "redirect"; redirect: { url: string; status: number }; res: Headers | null }
  | { kind: "html"; html: string; res: Headers | null }
  | { kind: "stream"; stream: ReadableStream; res: Headers | null };

async function renderHtml(key: string, status: number, request: Request): Promise<HtmlOut> {
  const document = cloneDoc() as unknown as Document;
  const Node = docNode;

  const url = new URL(request.url);
  const ctx = makeCtx(document, Node, { url, request });
  const tracker = trackAsync(ctx);

  let rendered: { cache: boolean } | undefined;
  try {
    rendered = await renderRouteToDocument(ctx, url.pathname);
  } catch (e) {
    if (!isRedirect(e)) {
      disposeRender(ctx);
      throw e;
    }
    ctx.redirect ??= (e as { redirect: NonNullable<typeof ctx.redirect> }).redirect;
  }
  const res = ctx.resHeaders;
  ctx.committed = true;

  if (ctx.redirect) {
    disposeRender(ctx);
    return { kind: "redirect", redirect: ctx.redirect, res };
  }
  const cacheable = !!rendered?.cache && !ctx.dynamic;

  const slots = tagBoundaries(document as unknown as Document);
  if (!slots.length) {
    const html = "<!doctype html>\n" + document.documentElement.outerHTML;
    if (cacheable) cachePage(key, html, status);
    disposeRender(ctx);
    return { kind: "html", html, res };
  }

  let active = true;
  const stream = new ReadableStream<Uint8Array>({
    cancel() { active = false; },
    async start(controller) {
      const chunks: string[] = [];
      const send = (s: string) => {
        if (cacheable) chunks.push(s);
        controller.enqueue(enc.encode(s));
      };
      const pending = new Set(slots);
      let nextId = slots.length;
      const flush = () => {
        if (!active || ctx.redirect) return;
        for (const child of document.querySelectorAll("[data-fb]")) {
          if (child.hasAttribute("data-vb")) continue;
          child.setAttribute("data-vb", String(nextId++));
          pending.add(child);
        }
        for (const slot of pending) {
          if (slot.hasAttribute("data-fb")) continue;
          send(fillChunk(slot.getAttribute("data-vb")!, slot.innerHTML));
          pending.delete(slot);
        }
      };
      try {
        const [shell, tail] = splitAtBody(document as unknown as Document);
        send(shell + fillRuntime);
        const settled = await settleCapped(tracker, flush);
        if (!active) return;
        if (ctx.redirect) send(`<script>location.replace(${JSON.stringify(ctx.redirect.url).replace(/</g, "\\u003c")})</script>`);
        else flush();
        send(tail);
        if (settled && cacheable && !ctx.dynamic && !ctx.redirect) cachePage(key, chunks.join(""), status);
        controller.close();
      } finally {
        active = false;
        disposeRender(ctx);
      }
    },
  });
  return { kind: "stream", stream, res };
}

type NavStart = { ctx: any; document: any; tracker: Set<Promise<unknown>>; status: number };

async function renderNavStart(request: Request): Promise<NavStart> {
  const document = cloneDoc() as any;
  const url = new URL(request.url);
  const ctx = makeCtx(document, docNode, { url, request });
  const tracker = trackAsync(ctx);
  try {
    await renderRouteToDocument(ctx, url.pathname);
  } catch (e) {
    if (!isRedirect(e)) {
      disposeRender(ctx);
      throw e;
    }
    ctx.redirect ??= (e as { redirect: NonNullable<typeof ctx.redirect> }).redirect;
  }
  return { ctx, document, tracker, status: matchRoute(url.pathname) ? 200 : 404 };
}

const TYPES: Record<string, string> = {
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".map": "application/json",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".png": "image/png",
};

const brotliCompress = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);
const HTML_BROTLI_OPTIONS = { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } };

async function cachedCompression(
  store: EncodedStore,
  key: "br" | "gzip",
  compress: () => Promise<Buffer>,
): Promise<Buffer> {
  const cached = store[key];
  if (cached) return cached;
  const pending = compress();
  store[key] = pending;
  try {
    const body = await pending;
    store[key] = body;
    return body;
  } catch (err) {
    delete store[key];
    throw err;
  }
}

async function encodeFor(
  accept: string,
  raw: Buffer,
  store: EncodedStore,
  options?: { html?: boolean },
): Promise<[string | null, Buffer]> {
  const weights = new Map<string, number>();
  for (const part of accept.toLowerCase().split(",")) {
    const [coding, weight] = part.trim().split(/\s*;\s*q\s*=\s*/);
    weights.set(coding, weight === undefined ? 1 : Number(weight));
  }
  const br = weights.get("br") ?? weights.get("*") ?? 0;
  const gz = weights.get("gzip") ?? weights.get("*") ?? 0;
  const identity = weights.get("identity") ?? 0;
  if (br > 0 && br >= gz && br >= identity) {
    return [
      "br",
      await cachedCompression(store, "br", () => brotliCompress(raw, options?.html ? HTML_BROTLI_OPTIONS : undefined)),
    ];
  }
  if (gz > 0 && gz >= identity) {
    return ["gzip", await cachedCompression(store, "gzip", () => gzip(raw))];
  }
  return [null, raw];
}

type AssetEntry = EncodedStore & { raw: Buffer; type: string };
const assetCache = new Map<string, AssetEntry>();
const ASSET_DIR = path.join(DIST, "_vanilla");

async function serveAsset(rel: string, accept = ""): Promise<Response> {
  const file = path.join(ASSET_DIR, rel);
  let entry = assetCache.get(file);
  if (!entry) {
    if (!file.startsWith(ASSET_DIR + path.sep) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) return new Response("Not found", { status: 404 });
    entry = { raw: fs.readFileSync(file), type: TYPES[path.extname(file)] || "application/octet-stream" };
    assetCache.set(file, entry);
  }
  const [encoding, body] = await encodeFor(accept, entry.raw, entry);
  const headers: Record<string, string> = {
    "content-type": entry.type,
    "cache-control": "public, max-age=31536000, immutable",
    vary: "Accept-Encoding",
  };
  if (encoding) headers["content-encoding"] = encoding;
  return new Response(body as unknown as BodyInit, { headers });
}

const app = new Elysia();
app.get("/_vanilla/*", async ({ params, request }: any) =>
  serveAsset(params["*"], request.headers.get("accept-encoding") || ""),
);

app.post("/_vanilla/actions/:id", ({ params, request }) =>
  handleAction({ hasAction, runAction, isRedirect, makeCtx }, params.id, request), { parse: "none" });

const CACHE_MAX = 5000;

const HTML_HEADERS: Record<string, string> = {
  "content-type": "text/html; charset=utf-8",
  vary: "Accept, Accept-Encoding",
};

const pageCache = new Map<string, CacheEntry>();

app.get("*", async ({ request }: any) => {
  const key = request.url;
  const { pathname } = new URL(key);
  if (path.extname(pathname) && !matchRoute(pathname)) return new Response("Not found", { status: 404 });

  if ((request.headers.get("accept") || "").includes(NAV_MIME)) {
    const { ctx, document, tracker, status } = await renderNavStart(request);
    const headers = withResHeaders({ "content-type": NAV_MIME, vary: "Accept" }, ctx.resHeaders);
    ctx.committed = true;

    if (ctx.redirect || status !== 200) disposeRender(ctx);
    if (ctx.redirect) return new Response(JSON.stringify({ redirect: ctx.redirect.url }) + "\n", { headers });
    if (status !== 200) return new Response("{}\n", { status, headers });

    const stream = new ReadableStream({
      async start(c) {
        c.enqueue(enc.encode(JSON.stringify({ proceed: 1 }) + "\n"));
        try {
          await settleCapped(tracker);
          c.enqueue(enc.encode(JSON.stringify(ctx.redirect ? { redirect: ctx.redirect.url } : extractNav(document)) + "\n"));
          c.close();
        } finally {
          disposeRender(ctx);
        }
      },
    });
    return new Response(stream, { headers });
  }

  const hit = pageCache.get(key);
  if (hit) {
    const buf = (hit.buf ??= Buffer.from(hit.html));
    const ae = request.headers.get("accept-encoding") || "";
    const [encoding, body] = await encodeFor(ae, buf, hit, { html: true });
    const headers: Record<string, string> = { ...HTML_HEADERS };
    if (encoding) headers["content-encoding"] = encoding;
    return new Response(body as unknown as BodyInit, { status: hit.status, headers });
  }
  const status = matchRoute(pathname) ? 200 : 404;
  const out = await renderHtml(key, status, request);
  const headers = withResHeaders(HTML_HEADERS, out.res);
  if (out.kind === "redirect") {
    headers.set("location", out.redirect.url);
    return new Response(null, { status: out.redirect.status, headers });
  }
  if (out.kind === "html") return new Response(out.html, { status, headers });
  return new Response(out.stream, { status, headers });
});

async function fetch(request: Request, env: any): Promise<Response | undefined> {
  if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
    const { pathname } = new URL(request.url);
    if (pathname === "/api" || pathname.startsWith("/api/")) {
      return (await handleApi(request)) ?? Response.json({ error: "not found" }, { status: 404 });
    }
    return app.fetch(request);
  }
  const route = await socketRoute(request);
  if (!route) return new Response("no socket route", { status: 404 });
  const runtime = env?.upgradeWebSocket ? env : (globalThis as any).Deno;
  if (runtime?.upgradeWebSocket) {
    const { socket, response } = runtime.upgradeWebSocket(request);
    attachSocket(socket, route);
    return response;
  }
  if (env?.upgrade?.(request, { data: route })) return;
  return new Response("WebSocket upgrade failed", { status: 400 });
}

type BunSocket = { data: SocketRoute };
const websocket = {
  open(ws: BunSocket) { ws.data.module.open?.(ws, ws.data.ctx); },
  message(ws: BunSocket, data: unknown) { ws.data.module.message?.(ws, data, ws.data.ctx); },
  close(ws: BunSocket) { ws.data.module.close?.(ws, ws.data.ctx); },
};

const runtimeTag = (() => {
  const g = globalThis as any;
  if (g.Ant?.version) return `ant ${g.Ant.version}`;
  if (g.Bun?.version) return `bun ${g.Bun.version}`;
  if (g.Deno?.version?.deno) return `deno ${g.Deno.version.deno}`;
  return `node ${process.versions.node}`;
})();

console.log(brand("start", `http://localhost:${PORT}`).replace(/\n$/, "") + c.dim(`  (${runtimeTag})`));
export { socketRoute };
export default { fetch, port: PORT, websocket };
