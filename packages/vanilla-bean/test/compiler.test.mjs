import assert from 'node:assert/strict';
import test from 'node:test';
import { transformSync } from '@babel/core';
import { parseHTML } from 'linkedom';
import { compilerPlugins } from '../src/build/babel/scan.ts';
import { makeCtx } from '../src/core/ctx.ts';
import * as dom from '../src/core/dom.ts';
import { flushSync, makeSignal } from '../src/core/reactive.ts';

function compile(source) {
  const filename = '/app/src/pages/index.jsx';
  const { code } = transformSync(source, { filename, babelrc: false, configFile: false, plugins: compilerPlugins(filename, 'b') });
  const body = code.replace(/^import .*$/gm, '').replace('export default', 'return');
  return new Function('runtime', `const { ${Object.keys(dom).join(', ')}, signal } = runtime;\n${body}`)({ ...dom, signal: makeSignal });
}

test('component props read as plain values in attributes, text and logic, and stay reactive', () => {
  const Page = compile(`
    import { signal } from "vanilla-bean";
    function Badge({ label, tone, active = false, format, ...rest }) {
      const state = active ? "on" : "off";
      return <b class={"badge " + tone} data-state={state} {...rest}>{format(label)}</b>;
    }
    const Row = (props) => <p title={props.title}><Badge label={props.title} tone={props.tone} format={props.format} /></p>;
    export default function Page({ count }) {
      const shout = (text) => text + "!";
      return <Row title={"n" + count} tone={count > 1 ? "hot" : "cold"} format={shout} />;
    }
  `);
  const { document, Node } = parseHTML('<html><head></head><body></body></html>');
  const ctx = makeCtx(document, Node);
  const count = makeSignal(1);
  document.body.append(Page(ctx, { count: dom.__prop(() => count(ctx)) }));
  const badge = document.querySelector('b');
  assert.equal(document.querySelector('p').getAttribute('title'), 'n1');
  assert.equal(badge.className, 'badge cold');
  assert.equal(badge.getAttribute('data-state'), 'off');
  assert.equal(badge.textContent, 'n1!');
  count(ctx, 2);
  flushSync();
  assert.equal(badge.className, 'badge hot');
  assert.equal(badge.textContent, 'n2!');
});
