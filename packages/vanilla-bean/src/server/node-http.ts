import { WebSocketServer } from "ws";
import { attachSocket, type SocketRoute } from "./socket.ts";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { IncomingMessage, Server, ServerResponse } from "node:http";

export function nodeToRequest(req: IncomingMessage, url: URL): Request {
  const method = req.method || "GET";
  const headers = new Headers();
  for (let i = 0; i < req.rawHeaders.length; i += 2) headers.append(req.rawHeaders[i], req.rawHeaders[i + 1]);
  const init: RequestInit & { duplex?: "half" } = { method, headers };
  if (method !== "GET" && method !== "HEAD") {
    init.body = Readable.toWeb(req) as ReadableStream<Uint8Array>;
    init.duplex = "half";
  }
  return new Request(url, init);
}

export async function sendResponse(res: ServerResponse, web: Response): Promise<void> {
  if (res.destroyed || res.writableEnded) {
    await web.body?.cancel().catch(() => {});
    return;
  }
  
  res.statusCode = web.status;
  web.headers.forEach((value, key) => {
    if (key !== "set-cookie") res.setHeader(key, value);
  });
  
  const cookies = web.headers.getSetCookie();
  if (cookies.length) res.setHeader("set-cookie", cookies);
  if (!web.body) {
    res.end();
    return;
  }
  
  try {
    await pipeline(Readable.from(web.body as any), res);
  } catch (e: any) {
    if (e?.code !== "ERR_STREAM_UNABLE_TO_PIPE" && e?.code !== "ERR_STREAM_PREMATURE_CLOSE") throw e;
  }
}

export function serveSockets(server: Server, resolve: (req: Request) => Promise<SocketRoute | null>, apiOnly = false): void {
  const sockets = new WebSocketServer({ noServer: true });
  server.on("upgrade", async (req, socket, head) => {
    try {
      const url = new URL(req.url || "/", "http://" + (req.headers.host || "localhost"));
      if (apiOnly && url.pathname !== "/api" && !url.pathname.startsWith("/api/")) return;
      const route = await resolve(nodeToRequest(req, url));
      if (!route) {
        socket.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
        return;
      }
      sockets.handleUpgrade(req, socket, head, ws => attachSocket(ws as unknown as WebSocket, route));
    } catch {
      socket.destroy();
    }
  });
  server.on("close", () => {
    for (const ws of sockets.clients) ws.terminate();
    sockets.close();
  });
}
