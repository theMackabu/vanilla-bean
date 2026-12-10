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

test('keyed rows preserve identity, update replacements, and release removed subscriptions', () => {
  const ctx = context();
  const items = makeSignal([{ id: 1, name: 'a' }, { id: 2, name: 'b' }]);
  const owner = createOwner();
  const closed = [];
  const list = runWithOwner(ctx, owner, () => For(ctx, {
    each: () => items(ctx), key: item => item.id,
    children: item => {
      onCleanup(ctx, () => closed.push(item.name));
      return h(ctx, Fragment, null, h(ctx, 'b', null, item.name), ' ');
    }
  }));
  ctx.doc.body.append(list);
  const b = ctx.doc.body.querySelectorAll('b')[1];
  items(ctx, [...items(ctx)].reverse());
  flushSync();
  assert.equal(ctx.doc.body.querySelector('b'), b);
  items(ctx, [{ id: 2, name: 'changed' }]);
  flushSync();
  assert.equal(ctx.doc.body.textContent, 'changed ');
  assert.deepEqual(closed.sort(), ['a', 'b']);
  dispose(owner);
  assert.equal(closed.at(-1), 'changed');
});

test('hydrating a list preserves its elements and the following sibling', () => {
  const server = context();
  const render = (ctx, values) => h(ctx, 'main', null,
    () => For(ctx, { each: () => values(ctx), children: x => h(ctx, 'b', null, x) }),
    () => h(ctx, 'footer', null, 'end'));
  server.doc.body.append(render(server, makeSignal(['a', 'a', 'b'])));
  const ctx = context();
  ctx.doc.body.innerHTML = server.doc.body.innerHTML;
  const first = ctx.doc.querySelector('b');
  const footer = ctx.doc.querySelector('footer');
  const values = makeSignal(['a', 'a', 'b']);
  withCursor(ctx, ctx.doc.body.firstChild, () => render(ctx, values));
  values(ctx, ['b', 'a']);
  flushSync();
  assert.equal(ctx.doc.querySelectorAll('b')[1], first);
  assert.equal(ctx.doc.querySelector('footer'), footer);
  assert.equal(ctx.doc.body.textContent, 'baend');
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

test('svg children are created in the svg namespace, including ones rendered later', () => {
  const ctx = context();
  const SVG = 'http://www.w3.org/2000/svg';
  const show = makeSignal(false);
  const svg = h(ctx, 'div', null,
    () => h(ctx, 'svg', { viewBox: '0 0 10 10', class: 'chart' },
      () => h(ctx, 'linearGradient', { id: 'fade' }),
      __dyn(() => show(ctx) ? h(ctx, 'circle', { r: 2 }) : null),
      () => h(ctx, 'foreignObject', null, () => h(ctx, 'p', null, 'label'))),
    () => h(ctx, 'span', null, 'after')).firstChild;
  ctx.doc.body.append(svg.parentNode);
  show(ctx, true);
  flushSync();
  assert.equal(svg.namespaceURI, SVG);
  assert.equal(svg.getAttribute('viewBox'), '0 0 10 10');
  assert.equal(svg.getAttribute('class'), 'chart');
  assert.equal(svg.querySelector('linearGradient').namespaceURI, SVG);
  assert.equal(svg.querySelector('circle').namespaceURI, SVG);
  assert.equal(svg.querySelector('circle').getAttribute('r'), '2');
  assert.notEqual(svg.querySelector('p').namespaceURI, SVG);
  assert.notEqual(ctx.doc.body.querySelector('span').namespaceURI, SVG);
});
