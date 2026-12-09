export function withResHeaders(base: Record<string, string>, res: Headers | null): Headers {
  const h = new Headers(base);
  if (res) {
    for (const cookie of res.getSetCookie?.() ?? []) h.append("set-cookie", cookie);
    for (const [k, v] of res) if (k !== "set-cookie") h.set(k, v);
  }
  return h;
}

const JSON_HEADERS = { "content-type": "application/json" };

type Runtime = Pick<typeof import("vanilla-bean"), "hasAction" | "runAction" | "isRedirect" | "makeCtx">;

export async function handleAction({ hasAction, runAction, isRedirect, makeCtx }: Runtime, id: string, request: Request): Promise<Response> {
  if (!hasAction(id)) {
    return Response.json({ error: "unknown action" }, { status: 404 });
  }
  const ct = request.headers.get("content-type") || "";
  const isJson = ct.includes("application/json");
  const wantsJson = isJson || (request.headers.get("accept") || "").includes("application/json");

  let args: unknown[];
  try {
    if (isJson) {
      const data = await request.json();
      args = data.args ?? [];
      if (!Array.isArray(args)) throw new TypeError();
    } else {
      args = [await request.formData()];
    }
  } catch {
    return Response.json({ error: "invalid action arguments" }, { status: 400 });
  }

  const ctx = makeCtx(null, null, { url: new URL(request.url), request });
  const back = request.headers.get("referer") || "/";

  try {
    const result = await runAction(ctx, id, args);
    if (wantsJson)
      return new Response(JSON.stringify(result ?? null), { headers: withResHeaders(JSON_HEADERS, ctx.resHeaders) });
    return new Response(null, { status: 303, headers: withResHeaders({ location: back }, ctx.resHeaders) });
  } catch (e: any) {
    if (isRedirect(e)) {
      if (wantsJson)
        return new Response(JSON.stringify({ __redirect: e.redirect.url }), {
          headers: withResHeaders(JSON_HEADERS, ctx.resHeaders),
        });
      return new Response(null, { status: 303, headers: withResHeaders({ location: e.redirect.url }, ctx.resHeaders) });
    }
    return new Response(JSON.stringify({ error: String(e?.message ?? e) }), { status: 500, headers: JSON_HEADERS });
  }
}
