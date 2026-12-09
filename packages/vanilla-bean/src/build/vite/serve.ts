import { handleAction, withResHeaders } from '../../server/action-response.ts';
import { NAV_MIME, extractNav } from '../../server/nav.ts';
import path from 'node:path';
import { nodeToRequest, sendResponse, serveSockets } from '../../server/node-http.ts';
import { c } from '../../log.ts';
import { buildShell } from './shell.ts';
import type { Ctx } from './index.ts';

async function collectDevCss(server: any): Promise<string> {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const mod of server.moduleGraph.idToModuleMap.values()) {
    const id: string = mod.id || '';
    if (!/\.(css|scss|sass|less|styl|pcss)(\?|$)/.test(id) || id.includes('?direct')) continue;
    const base = id.split('?')[0];
    if (seen.has(base)) continue;
    seen.add(base);
    try {
      const r = await server.transformRequest(base + '?direct');
      if (r?.code) out.push(r.code);
    } catch {}
  }
  return out.length ? `<style data-vanilla-dev-css>${out.join('\n')}</style>` : '';
}

function logRequests(server: any): void {
  server.middlewares.use((req: any, res: any, next: any) => {
    const url = (req.url || '/').split('?')[0];
    const nav = (req.headers.accept || '').includes('text/html') && !/\.[a-z0-9]+$/i.test(url);
    if (!nav) return next();
    const start = Date.now();
    res.once('finish', () => {
      const code = res.statusCode;
      const tint = code >= 500 ? c.red : code >= 400 ? c.yellow : code >= 300 ? c.cyan : c.green;
      console.log(
        `  ${c.dim(new Date().toLocaleTimeString())}  ${c.cyan(req.method)} ${c.bold(url)} ` + `${tint(code)} ${c.gray(Date.now() - start + 'ms')}`
      );
    });
    next();
  });
}

export function devPlugin(ctx: Ctx): any {
  if (ctx.ssrBuild) return false;
  let devTemplate: string | null = null;
  return {
    name: 'framework:shell',
    configurePreviewServer(server: any) {
      logRequests(server);
      server.middlewares.use((req: any, _res: any, next: any) => {
        const [pathname, query = ''] = (req.url || '/').split('?');
        if (!path.extname(pathname)) {
          req.url = pathname.replace(/\/$/, '') + '/index.html' + (query ? '?' + query : '');
        }
        next();
      });
    },
    configureServer(server: any) {
      if (server.httpServer) serveSockets(server.httpServer, async req => {
        const routes = await server.ssrLoadModule(ctx.apiRoutesPath);
        return routes.socketRoute(req);
      }, true);
      logRequests(server);
      server.middlewares.use(async (req: any, res: any, next: any) => {
        const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
        if (req.method !== 'POST' || !url.pathname.startsWith('/_vanilla/actions/')) return next();
        try {
          const fw = await server.ssrLoadModule('vanilla-bean');
          await fw.preloadAll?.();
          const request = nodeToRequest(req, url);
          const id = decodeURIComponent(url.pathname.slice('/_vanilla/actions/'.length));
          await sendResponse(res, await handleAction(fw, id, request));
        } catch (e) {
          next(e);
        }
      });
      server.middlewares.use(async (req: any, res: any, next: any) => {
        const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
        if (url.pathname !== '/api' && !url.pathname.startsWith('/api/')) return next();
        try {
          const { handleApi } = await server.ssrLoadModule(ctx.apiRoutesPath);
          const web =
            (await handleApi(nodeToRequest(req, url))) ??
            new Response('{"error":"not found"}', {
              status: 404,
              headers: { 'content-type': 'application/json' }
            });
          await sendResponse(res, web);
        } catch (e) {
          next(e);
        }
      });
      server.middlewares.use(async (req: any, res: any, next: any) => {
        if (req.method !== 'GET') return next();
        const nav = (req.headers.accept || '').includes(NAV_MIME);
        if (!nav && !(req.headers.accept || '').includes('text/html')) return next();
        const url = (req.url || '/').split('?')[0];

        try {
          const { renderRoute, resolveStatics } = await import('../ssr.ts');
          const fw = await server.ssrLoadModule('vanilla-bean');
          if (/\.[a-zA-Z0-9]+$/.test(url) && !fw.matchRoute(url)) return next();
          fw.installTimerGuard?.('error');
          if (devTemplate === null) devTemplate = await resolveStatics(fw, buildShell(ctx.meta, { entry: ctx.devEntry }));
          const origin = 'http://' + (req.headers.host || 'localhost');
          const request = nodeToRequest(req, new URL(req.url, origin));
          const result = await renderRoute(fw, devTemplate, request);
          const headers = withResHeaders({ 'content-type': nav ? NAV_MIME : 'text/html' }, result.headers);
          const status = fw.matchRoute(url) ? 200 : 404;
          if (result.redirect) {
            if (nav) return sendResponse(res, new Response(JSON.stringify({ redirect: result.redirect.url }) + '\n', { headers }));
            headers.set('location', result.redirect.url);
            return sendResponse(res, new Response(null, { status: result.redirect.status, headers }));
          }
          if (nav) {
            const body = JSON.stringify({ proceed: 1 }) + '\n' + JSON.stringify(extractNav(result.document)) + '\n';
            return sendResponse(res, new Response(body, { status, headers }));
          }
          const css = await collectDevCss(server);
          const html = '<!doctype html>\n' + result.document.documentElement.outerHTML.replace('</head>', () => css + '</head>');
          await sendResponse(res, new Response(await server.transformIndexHtml(req.url, html), { status, headers }));
        } catch (e) {
          next(e);
        }
      });
    },
    generateBundle(_: any, bundle: any) {
      const entry = Object.values(bundle).find((cc: any) => cc.type === 'chunk' && cc.isEntry) as any;
      const cssHrefs = Object.values(bundle)
        .filter((a: any) => a.type === 'asset' && a.fileName.endsWith('.css'))
        .map((a: any) => '/' + a.fileName);
      const shellHtml = buildShell(ctx.meta, { entry: entry ? '/' + entry.fileName : ctx.devEntry, cssHrefs });
      (this as any).emitFile({ type: 'asset', fileName: 'index.html', source: shellHtml });
    }
  };
}
