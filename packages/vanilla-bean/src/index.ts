import type { Ctx } from './core/ctx.ts';
import * as reactive from './core/reactive.ts';
import * as request from './core/request.ts';
import { useLocation as locationWithCtx } from './core/router.ts';

// The JSX compiler supplies the first argument. Keep both signatures for hand-written runtime calls.
type Compiled<F> = F extends (ctx: Ctx, ...args: infer A) => infer R ? F & ((...args: A) => R) : never;
export const onCleanup = reactive.onCleanup as Compiled<typeof reactive.onCleanup>;
export const derived = reactive.derived as typeof reactive.derived & (<T>(fn: () => T) => () => T);
export const useTransition = reactive.useTransition as Compiled<typeof reactive.useTransition>;
export const startTransition = reactive.startTransition as Compiled<typeof reactive.startTransition>;
export const isTransitioning = reactive.isTransitioning as Compiled<typeof reactive.isTransitioning>;
export const useLocation = locationWithCtx as Compiled<typeof locationWithCtx>;
export const getRequest = request.getRequest as Compiled<typeof request.getRequest>;
export const cookies = request.cookies as Compiled<typeof request.cookies>;
export const headers = request.headers as Compiled<typeof request.headers>;
export const setHeader = request.setHeader as Compiled<typeof request.setHeader>;

declare global {
  namespace JSX {
    type Element = any;
    interface ElementChildrenAttribute {
      children: {};
    }
    interface IntrinsicAttributes {
      key?: unknown;
    }
    interface IntrinsicElements {
      [el: string]: any;
    }
  }

  const Fragment: any;

  interface ImportMeta {
    env?: { SSR?: boolean; [k: string]: unknown };
    glob(pattern: string): Record<string, () => Promise<any>>;
  }
}

export type { Signal } from './core/reactive.ts';
export type { Ctx, Loc } from './core/ctx.ts';
export type { Child, Children, Props } from './core/dom.ts';

export { makeCtx } from './core/ctx.ts';
export { Suspense, ErrorBoundary } from './core/suspense.ts';
export { __action, __register, runAction, hasAction } from './core/actions.ts';
export { h, Fragment, Head, For, __mark, __dyn, __prop, __read, __use, __call } from './core/dom.ts';
export { signal, makeSignal, effect, trackAsync, settle, untrackAsync } from './core/reactive.ts';
export { redirect } from './core/request.ts';
export { getResponseHeaders, getRedirect, isRedirect } from './core/request.ts';
export { installTimerGuard } from './core/guard.ts';

export {
  start,
  routes,
  navigate,
  revalidate,
  matchRoute,
  renderRouteToDocument,
  disposeRender,
  __static,
  setStaticData,
  preloadAll,
  collectStatics
} from './core/router.ts';
