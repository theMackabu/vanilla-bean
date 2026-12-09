export type SocketRoute = {
  module: {
    open?(socket: any, ctx: SocketRoute["ctx"]): void;
    message?(socket: any, data: unknown, ctx: SocketRoute["ctx"]): void;
    close?(socket: any, ctx: SocketRoute["ctx"]): void;
    error?(socket: any, ctx: SocketRoute["ctx"], event: Event): void;
  };
  ctx: { params: Record<string, unknown>; query: Record<string, string>; url: URL; request: Request };
};

export function attachSocket(socket: WebSocket, { module, ctx }: SocketRoute): void {
  socket.addEventListener("message", e => module.message?.(socket, e.data, ctx));
  socket.addEventListener("close", () => module.close?.(socket, ctx));
  socket.addEventListener("error", e => module.error?.(socket, ctx, e));
  if (socket.readyState === 1) module.open?.(socket, ctx);
  else socket.addEventListener("open", () => module.open?.(socket, ctx), { once: true });
}
