import assert from 'node:assert/strict';
import test from 'node:test';
import { parseHTML } from 'linkedom';
import { makeCtx } from '../src/core/ctx.ts';
import { For, Fragment, __dyn, h, withCursor } from '../src/core/dom.ts';
import { createOwner, derived, dispose, effect, flushSync, isTransitioning, makeSignal,
  onCleanup, runWithOwner, startTransition, useTransition } from '../src/core/reactive.ts';

function context() {
  const { document, Node } = parseHTML('<html><head></head><body></body></html>');
  return makeCtx(document, Node);
}

test('a dynamic fragment updates after its nodes move into the document', () => {
  const ctx = context();
  const value = makeSignal(false);
  const text = makeSignal('first');
  const root = h(ctx, Fragment, null, __dyn(() => value(ctx) ? h(ctx, 'b', null, __dyn(() => text(ctx))) : null));
  ctx.doc.body.append(root);
  value(ctx, true);
  flushSync();
  text(ctx, 'updated');
  flushSync();
  assert.equal(ctx.doc.body.querySelector('b').textContent, 'updated');
  value(ctx, false);
  flushSync();
  assert.equal(ctx.doc.body.textContent, '');
});

test('nested effects release their previous branch on rerun and disposal', () => {
  const ctx = context();
  const branch = makeSignal(true), number = makeSignal(1);
  const doubled = derived(ctx, () => number(ctx) * 2);
  const seen = [];
  const root = effect(ctx, () => {
    if (branch(ctx)) effect(ctx, () => seen.push(doubled()));
  });
  branch(ctx, false);
  flushSync();
  number(ctx, 2);
  flushSync();
  branch(ctx, true);
  flushSync();
  dispose(root);
  number(ctx, 3);
  flushSync();
  assert.deepEqual(seen, [2, 4]);
});

test('overlapping transitions stay pending until the last operation settles', async () => {
  const ctx = context();
  const [pending, start] = useTransition(ctx);
  let a, b;
  start(() => new Promise(resolve => { a = resolve; }));
  start(() => new Promise(resolve => { b = resolve; }));
  a();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(pending(ctx), true);
  assert.equal(isTransitioning(context()), false);
  b();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(pending(ctx), false);
  assert.throws(() => startTransition(ctx, () => { throw new Error('interrupted'); }));
  assert.equal(isTransitioning(ctx), false);
});
