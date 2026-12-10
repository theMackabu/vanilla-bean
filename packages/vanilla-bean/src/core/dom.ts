import { createOwner, dispose, effect, onCleanup, runWithOwner, trackServer, type Owner } from "./reactive.ts";
import { __formAction } from "./actions.ts";
import type { Ctx } from "./ctx.ts";

export type Child = Node | string | number | boolean | null | undefined | Child[] | (() => Child);
export type Children = Child;
export type Props = Record<string, any> & { children?: Children };

export type Component = {
  (ctx: Ctx, props: Props): unknown;
  __mode?: string;
  __key?: string;
  fallback?: (ctx: Ctx, p: Props) => unknown;
};

const EMPTY_PROPS: Props = {};

type Thunk = { (): unknown; dyn?: boolean };

const SVG_NS = "http://www.w3.org/2000/svg";

const isEventProp = (key: string): boolean => /^on[A-Z]/.test(key);
export const __dyn = (fn: Thunk): Thunk => ((fn.dyn = true), fn);

// Marks a getter the compiler wrapped around a component prop expression, so
// reading the prop can tell it apart from a function the caller passed.
export const __prop = (fn: Thunk & { prop?: boolean }): Thunk => ((fn.prop = true), fn);

export const __read = (value: any): any => {
  while (typeof value === "function" && value.prop) value = value();
  return value;
};

export const __use = (ctx: Ctx, comp: any): any =>
  comp && comp.__vbctx ? (...args: unknown[]) => comp(ctx, ...(args as [Props])) : comp;

export const __call = (ctx: Ctx, fn: any, ...args: unknown[]): unknown =>
  fn && fn.__vbctx ? fn(ctx, ...args) : fn(...args);

export function withCursor<T>(ctx: Ctx, first: Node | null, fn: () => T): T {
  const savedCursor = ctx.cursor;
  const savedHydrating = ctx.hydrating;
  ctx.cursor = first;
  if (first) ctx.hydrating = true;
  try {
    return fn();
  } finally {
    ctx.cursor = savedCursor;
    ctx.hydrating = savedHydrating;
  }
}

export function claim(ctx: Ctx, tag: string): Element | null {
  return ctx.cursor ? adoptEl(ctx, tag) : null;
}

function adoptEl(ctx: Ctx, tag: string): Element | null {
  const n = ctx.cursor;
  if (n && n.nodeType === 1 && (n as Element).tagName.toLowerCase() === tag.toLowerCase()) {
    ctx.cursor = n.nextSibling;
    return n as Element;
  }
  if (n)
    console.error(
      `[hydrate] mismatch: expected <${tag}>, found ${n.nodeName.toLowerCase()}, rebuilding from the client`,
    );
  return null;
}

export function __mark(comp: Component, mode: string, key: string): Component {
  comp.__mode = mode;
  comp.__key = key;
  (comp as any).__vbctx = 1;
  return comp;
}

export function collectAdopt(ctx: Ctx): void {
  ctx.adoptMap.clear();
  if (!ctx.doc) return;
  for (const n of ctx.doc.querySelectorAll('island[data-mode="static"]')) {
    const k = n.getAttribute("data-key");
    if (k) ctx.adoptMap.set(k, n);
  }
}

function islandWrapper(ctx: Ctx, mode: string, key?: string): HTMLElement {
  const d = ctx.doc.createElement("island") as HTMLElement;
  d.setAttribute("data-mode", mode);
  if (key) d.setAttribute("data-key", key);
  d.style.display = "contents";
  return d;
}

function withNs<T>(ctx: Ctx, ns: string | null, fn: () => T): T {
  const saved = ctx.ns;
  ctx.ns = ns;
  try {
    return fn();
  } finally {
    ctx.ns = saved;
  }
}

export function buildFresh<T>(ctx: Ctx, fn: () => T): T {
  const savedCursor = ctx.cursor;
  const savedHydrating = ctx.hydrating;
  ctx.cursor = null;
  ctx.hydrating = false;
  try {
    return fn();
  } finally {
    ctx.cursor = savedCursor;
    ctx.hydrating = savedHydrating;
  }
}

export function h(ctx: Ctx, tag: string | Component, props: Props | null, ...children: Child[]): any {
  if (typeof tag === "function") {
    const mode = tag.__mode;
    const child: Children = children.length <= 1 ? children[0] : children;

    const p = children.length ? { ...props, children: child } : props ?? EMPTY_PROPS;

    const call = () => tag(ctx, p);

    if (ctx.hydrating && (mode === "static" || mode === "server" || mode === "client")) {
      const slot = claim(ctx, "island");
      if (mode === "static" || mode === "server") return slot || buildFresh(ctx, call);
      const real = buildFresh(ctx, call);
      if (slot) (slot as Element).replaceWith(real as Node);
      return real;
    }

    if (!import.meta.env?.SSR && mode === "static" && tag.__key && ctx.adoptMap.has(tag.__key)) {
      const n = ctx.adoptMap.get(tag.__key)!;
      ctx.adoptMap.delete(tag.__key);
      return n;
    }

    if (!import.meta.env?.SSR && mode === "server") {
      return islandWrapper(ctx, "server", tag.__key);
    }

    if (import.meta.env?.SSR && mode === "client") {
      const w = islandWrapper(ctx, "client", tag.__key);
      if (typeof tag.fallback === "function") appendChild(ctx, w, tag.fallback(ctx, p));
      return w;
    }

    if (import.meta.env?.SSR && mode === "server") {
      const w = islandWrapper(ctx, "server", tag.__key);
      const out: unknown = call();
      if (out && typeof (out as Promise<unknown>).then === "function") {
        w.setAttribute("data-fb", "");
        trackServer(
          ctx,
          Promise.resolve(out).then((node) => {
            appendChild(ctx, w, node);
            w.removeAttribute("data-fb");
          }),
        );
      } else {
        appendChild(ctx, w, out);
      }
      return w;
    }

    const node = call();
    if (import.meta.env?.SSR && mode === "static") {
      const w = islandWrapper(ctx, "static", tag.__key);
      appendChild(ctx, w, node);
      return w;
    }
    return node;
  }

  const found = ctx.cursor ? adoptEl(ctx, tag) : null;
  const ns = tag === "svg" ? SVG_NS : ctx.ns;
  const el = (found as HTMLElement) || (ns ? (ctx.doc.createElementNS(ns, tag) as HTMLElement) : ctx.doc.createElement(tag));
  const parentNext = ctx.cursor;

  if (props) {
    for (const key in props) {
      const value = props[key];
      const action = key === "action" && typeof value === "function" ? (value.__actionId ? value : value()) : null;
      if (action && action.__actionId) {
        const url = "/_vanilla/actions/" + encodeURIComponent(action.__actionId);
        el.setAttribute("action", url);
        if (!props.method) el.setAttribute("method", "post");
        if (!import.meta.env?.SSR) el.addEventListener("submit", (e: any) => __formAction(ctx, url, e));
      } else if (isEventProp(key)) el.addEventListener(key.slice(2).toLowerCase(), value);
      else if (typeof value === "function") effect(ctx, () => setProp(el, key, value()));
      else if (!found) setProp(el, key, value);
    }
  }

  ctx.cursor = found ? el.firstChild : null;
  withNs(ctx, tag === "foreignObject" ? null : ns, () => appendChild(ctx, el, children));
  ctx.cursor = parentNext;
  return el;
}

function setProp(el: any, key: string, value: any): void {
  if (key === "children" || key === "key") return;
  const svg = el.namespaceURI === SVG_NS;
  if (svg && key === "className") key = "class";
  if (!svg && (key === "class" || key === "className")) {
    el.className = value == null ? "" : value;
  } else if (key === "style" && value && typeof value === "object") {
    Object.assign(el.style, value);
  } else if (!svg && key in el) {
    try {
      el[key] = value;
    } catch {
      el.setAttribute(key, value);
    }
  } else if (value == null || value === false) {
    el.removeAttribute(key);
  } else {
    el.setAttribute(key, value === true ? "" : value);
  }
}

function appendChild(ctx: Ctx, parent: Node, child: unknown): void {
  if (child == null || child === false || child === true) return;
  if (Array.isArray(child)) {
    for (const c of child) appendChild(ctx, parent, c);
  } else if (typeof child === "function") {
    if ((child as Thunk).dyn) insertDynamic(ctx, parent, child as Thunk);
    else appendChild(ctx, parent, (child as Thunk)());
  } else if (child instanceof ctx.Node) {
    if (ctx.hydrating && (child as Node).parentNode) return;
    parent.appendChild(child as Node);
  } else {
    const s = String(child);
    if (ctx.cursor && ctx.cursor.nodeType === 3) {
      const n = ctx.cursor as Text;
      if (n.data === s) {
        ctx.cursor = n.nextSibling;
        return;
      }
      if (n.data.startsWith(s)) {
        const rest = ctx.doc.createTextNode(n.data.slice(s.length));
        n.data = s;
        n.parentNode!.insertBefore(rest, n.nextSibling);
        ctx.cursor = rest;
        return;
      }
      n.data = s;
      ctx.cursor = n.nextSibling;
      return;
    }
    parent.appendChild(ctx.doc.createTextNode(s));
  }
}

function insertDynamic(ctx: Ctx, parent: Node, thunk: Thunk): void {
  let anchor: Node;
  let current: Node[] = [];
  if (ctx.cursor) {
    while (ctx.cursor && ctx.cursor.nodeType !== 8) {
      current.push(ctx.cursor);
      ctx.cursor = ctx.cursor.nextSibling;
    }
    if (ctx.cursor) {
      anchor = ctx.cursor;
      ctx.cursor = ctx.cursor.nextSibling;
    } else {
      anchor = ctx.doc.createComment("");
      parent.appendChild(anchor);
    }
  } else {
    anchor = ctx.doc.createComment("");
    parent.appendChild(anchor);
  }

  const ns = ctx.ns;
  effect(ctx, () => withNs(ctx, ns, () => {
    let value = buildFresh(ctx, thunk);
    if (value && (value as any).__vbsignal) value = (value as any)(ctx);
    if (
      (typeof value === "string" || typeof value === "number") &&
      current.length === 1 &&
      current[0]!.nodeType === 3
    ) {
      (current[0] as Text).data = String(value);
      return;
    }
    const frag = ctx.doc.createDocumentFragment();
    buildFresh(ctx, () => appendChild(ctx, frag, value));
    const next = [...frag.childNodes];
    for (const n of current) (n as ChildNode).remove();
    anchor.parentNode!.insertBefore(frag, anchor);
    current = next;
  }));
}

function applyProps(ctx: Ctx, el: HTMLElement, props: Props): void {
  for (const key in props) {
    const value = props[key];
    if (key === "children") continue;
    if (isEventProp(key)) el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (typeof value === "function") effect(ctx, () => setProp(el, key, value()));
    else setProp(el, key, value);
  }
}

export function For(props: Props): any;
export function For(ctx: Ctx, props: Props): any;
export function For(ctxOrProps: Ctx | Props, props: Props = EMPTY_PROPS): any {
  const ctx = ctxOrProps as Ctx;
  const each = props.each as unknown[] | (() => unknown[]);
  const render = props.children as (item: unknown, index: number) => Node;
  const keyOf = (__read(props.key) as (item: unknown, index: number) => unknown) || ((item: unknown) => item);
  const as = __read(props.as) as string | Component | undefined;

  type Row = { item: unknown; index: number; start: Comment; end: Comment; owner: Owner };
  let byKey = new Map<unknown, Row[]>();
  onCleanup(ctx, () => {
    for (const bucket of byKey.values()) for (const row of bucket) dispose(row.owner);
  });

  const tag = typeof as === "string" ? as : "div";
  const box = as == null ? ctx.doc.createDocumentFragment() : claim(ctx, tag) ?? ctx.doc.createElement(tag);
  if (as != null && typeof as !== "string") (box as HTMLElement).style.display = "contents";
  const marker = (node: Node | null, name: string): node is Comment =>
    node?.nodeType === 8 && (node as Comment).data === name;
  let cursor = as == null ? ctx.cursor : box.firstChild;
  const adopting = ctx.hydrating && marker(cursor, "for");
  const start = adopting ? cursor! : ctx.doc.createComment("for");
  if (adopting) {
    cursor = start.nextSibling;
  } else {
    box.appendChild(start);
    box.appendChild(ctx.doc.createComment("/for"));
  }

  const detachRow = (row: Row, target?: DocumentFragment) => {
    if (!target) dispose(row.owner);
    let next: Node | null;
    for (let n: Node | null = row.start; n; n = next) {
      next = n.nextSibling;
      if (target) target.appendChild(n);
      else n.parentNode!.removeChild(n);
      if (n === row.end) break;
    }
  };

  let first = true;
  const ns = ctx.ns;
  effect(ctx, () => withNs(ctx, ns, () => {
    const items = (typeof each === "function" ? each() : each) ?? [];
    const nextKeys = new Map<unknown, Row[]>();
    const counts = new Map<unknown, number>();
    let previous = start;
    const parent = start.parentNode!;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const key = keyOf(item, i);
      const count = counts.get(key) ?? 0;
      counts.set(key, count + 1);
      let row = byKey.get(key)?.[count];
      if (row && (!Object.is(row.item, item) || (render.length > 1 && row.index !== i))) {
        detachRow(row);
        row = undefined;
      }
      if (!row) {
        const owner = createOwner();
        const draw = () => runWithOwner(ctx, owner, () => render(item, i));
        if (first && adopting && marker(cursor, "row")) {
          const begin = cursor;
          withCursor(ctx, begin.nextSibling, () => {
            appendChild(ctx, parent, draw());
            cursor = ctx.cursor;
          });
          if (!marker(cursor, "/row")) throw new Error("Incomplete hydrated list row");
          row = { item, index: i, start: begin, end: cursor, owner };
          cursor = cursor.nextSibling;
        } else {
          const fragment = ctx.doc.createDocumentFragment();
          const begin = ctx.doc.createComment("row");
          const finish = ctx.doc.createComment("/row");
          fragment.appendChild(begin);
          buildFresh(ctx, () => appendChild(ctx, fragment, draw()));
          fragment.appendChild(finish);
          parent.insertBefore(fragment, previous.nextSibling);
          row = { item, index: i, start: begin, end: finish, owner };
        }
      } else if (previous.nextSibling !== row.start) {
        const fragment = ctx.doc.createDocumentFragment();
        detachRow(row, fragment);
        parent.insertBefore(fragment, previous.nextSibling);
      }
      previous = row.end;
      const bucket = nextKeys.get(key);
      if (bucket) bucket.push(row);
      else nextKeys.set(key, [row]);
    }
    for (const [key, bucket] of byKey) {
      for (const row of bucket.slice(counts.get(key) ?? 0)) detachRow(row);
    }
    if (first && adopting) {
      // Drop surplus server rows when client data changed before hydration.
      while (cursor && !marker(cursor, "/for")) {
        const next: Node | null = cursor.nextSibling;
        parent.removeChild(cursor);
        cursor = next;
      }
      if (as == null) ctx.cursor = cursor?.nextSibling ?? null;
    }
    first = false;
    byKey = nextKeys;
  }));

  if (as == null) return box;
  const { each: _e, children: _c, key: _k, as: _a, ...rest } = props;
  if (typeof as === "string") {
    applyProps(ctx, box as HTMLElement, rest);
    return box;
  }
  return h(ctx, as, rest, box);
}

export function Fragment(props: Props): DocumentFragment;
export function Fragment(ctx: Ctx, props: Props): DocumentFragment;
export function Fragment(ctxOrProps: Ctx | Props, props: Props = EMPTY_PROPS): DocumentFragment {
  const ctx = ctxOrProps as Ctx;
  const frag = ctx.doc.createDocumentFragment();
  appendChild(ctx, frag, props.children);
  return frag;
}

export function Head(props: Props): DocumentFragment;
export function Head(ctx: Ctx, props: Props): DocumentFragment;
export function Head(ctxOrProps: Ctx | Props, props: Props = EMPTY_PROPS): DocumentFragment {
  const ctx = ctxOrProps as Ctx;
  const frag = ctx.doc.createDocumentFragment();
  buildFresh(ctx, () => appendChild(ctx, frag, props.children));
  for (const node of [...frag.childNodes]) if (node.nodeType === 1) ctx.pendingHead.push(node as Element);
  return ctx.doc.createDocumentFragment();
}

export function clearHead(ctx: Ctx): void {
  ctx.pendingHead = [];
  for (const n of ctx.doc.head.querySelectorAll("[data-head]")) n.remove();
}

export function flushHead(ctx: Ctx): void {
  for (let i = 0; i < ctx.layoutHead.length; i++) applyHead(ctx, ctx.layoutHead[i]!);
  for (let i = 0; i < ctx.pendingHead.length; i++) applyHead(ctx, ctx.pendingHead[i]!);
  ctx.pendingHead = [];
}

function applyHead(ctx: Ctx, node: Element): void {
  if (node.tagName === "TITLE") {
    ctx.doc.title = node.textContent || "";
    return;
  }
  const key = node.getAttribute?.("name") || node.getAttribute?.("property");
  if (key) {
    const attr = node.getAttribute("name") ? "name" : "property";
    ctx.doc.head.querySelector(`meta[${attr}="${key}"]`)?.remove();
  }
  node.setAttribute("data-head", "");
  ctx.doc.head.appendChild(node);
}
