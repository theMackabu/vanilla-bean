import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { parseHTML } from 'linkedom';
import { scaffold } from '../../create-vanilla-bean/lib/scaffold.js';

test('a scaffolded application builds and serves through its production entry point', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'vanilla-build-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const framework = fileURLToPath(new URL('../', import.meta.url));
  scaffold({ dest: root, ts: true, features: ['path-alias'], vanillaBeanVersion: 'latest' });
  await mkdir(path.join(root, 'node_modules'));
  await symlink(framework, path.join(root, 'node_modules/vanilla-bean'), 'junction');
  async function source(file, text) {
    const target = path.join(root, 'src', file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, text);
  }
  await source('message.ts', "export const message = 'hello & goodbye';");
  await source('pages/writes.jsx', `
    import { signal as state } from 'vanilla-bean';
    import { message } from '@/message';
    function staticMessage() { 'use static'; return message; }
    export default () => {
      let n = state('2'), off = state(false), calls = 0;
      const values = [n++, ++n, n += 2, off &&= ++calls, off ||= ++calls, off ??= ++calls, calls];
      return <p>{staticMessage()} {values.join(',')}</p>;
    };
  `);
  await source('pages/users/[name].js', `
    import { headers, useLocation } from 'vanilla-bean';
    export default ({params}) => [params.name, useLocation().query.lang, headers().get('x-user')].join('/');
  `);
  await source('pages/headers.jsx', `
    import { cookies, setHeader } from 'vanilla-bean';
    export default function Page() {
      const jar = cookies();
      jar.set('one', 'first'); jar.set('two', 'second'); setHeader('x-custom', 'ok');
      return <p>{jar.get('read') ?? 'absent'}</p>;
    }
  `);
  await source('actions.ts', `
    'use server';
    import { cookies } from 'vanilla-bean';
    export function submit(form: FormData) {
      cookies().set('saved', 'yes');
      return { tags: form.getAll('tag'), filename: (form.get('file') as File).name };
    }
  `);
  await source('pages/form.tsx', `
    import { submit } from '../actions';
    import { derived, headers, useLocation, signal } from 'vanilla-bean';
    export default function Form() {
      const n = signal(2);
      const doubled = derived(() => n * 2);
      return <form action={submit} title={useLocation().path + headers().get('x-user')}>{doubled()}</form>;
    }
  `);
  await source('pages/uncached.tsx', `
    'use server';
    export const cache = false;
    let n = 0;
    export default () => <p>{++n}</p>;
  `);
  await source('pages/deferred.jsx', `
    async function Card({name}) {
      'use server';
      await new Promise(resolve => setTimeout(resolve, 5));
      return <strong>{name}</strong>;
    }
    export default () => <main><Card name="red"/><Card name="blue"/></main>;
  `);
  await source('gate.js', "export let release; export const gate = new Promise(r => release = r);");
  await source('api/release.js', "import {release} from '../gate'; export const POST = () => { release(); };");
  await source('pages/stream.jsx', `
    import { gate } from '../gate';
    async function Slow() { 'use server'; await gate; return <p>slow result</p>; }
    async function Fast() { 'use server'; await new Promise(r => setTimeout(r, 10)); return <p>fast result</p>; }
    export default () => <main><Slow/><Fast/></main>;
  `);
  await source('api/[...rest].js', "export const GET = (_, {params}) => params.rest;");
  await source('api/[id].js', "export const GET = (_, {params}) => ({id:params.id});");
  await source('api/hello.js', "export default () => 'hi'; export const POST = async req => req.json(); export const OPTIONS = () => new Response(null, { status: 204 });");
  const run = promisify(execFile);
  await run(process.execPath, [path.join(framework, 'dist/cli.js'), 'build'], { cwd: root, timeout: 60000 });
  const tsc = path.join(framework, 'node_modules/typescript/bin/tsc');
  await run(process.execPath, [tsc, '--project', path.join(root, 'tsconfig.json')], { cwd: root });
  const { default: app } = await import(pathToFileURL(path.join(root, '.vanilla/index.js')));
  const request = (url, init) => app.fetch(new Request('http://localhost' + url, init), {});

  await t.test('compiled updates preserve numeric coercion, return values and short-circuiting', async () => {
    const staticHTML = await readFile(path.join(root, '.vanilla/dist/writes/index.html'), 'utf8');
    const html = await (await request('/writes/')).text();
    for (const body of [html, staticHTML]) {
      const doc = parseHTML(body).document;
      assert.equal(doc.querySelector('p').textContent, 'hello & goodbye 2,4,6,false,1,1,1');
      assert.ok(Object.values(JSON.parse(doc.querySelector('#_vanilla_static').textContent)).includes('hello & goodbye'));
    }
  });
  await t.test('concurrent requests keep dotted path parameters, query strings and headers separate', async () => {
    await Promise.all(Array.from({ length: 32 }, async (_, i) => {
      const res = await request('/users/a.b?lang=' + i, { headers: { 'x-user': 'user' + i } });
      assert.equal(res.status, 200);
      assert.equal(parseHTML(await res.text()).document.querySelector('main').textContent, 'a.b/' + i + '/user' + i);
    }));
  });
  await t.test('multiple cookies survive and unrelated malformed cookie values are isolated', async () => {
    const res = await request('/headers', { headers: { cookie: 'broken=%; read=one%20two' } });
    assert.equal(res.headers.getSetCookie().length, 2);
    assert.equal(res.headers.get('x-custom'), 'ok');
    assert.equal(parseHTML(await res.text()).document.querySelector('p').textContent, 'one two');
  });
  await t.test('server islands with the same component key retain both results', async () => {
    const res = await request('/deferred', { headers: { accept: 'application/vnd.vanilla-bean.nav+json' } });
    const [, content] = (await res.text()).trim().split('\n').map(JSON.parse);
    const values = Object.values(content.islands).flat().map(html => parseHTML(html).document.querySelector('strong').textContent);
    assert.deepEqual(values, ['red', 'blue']);
  });
  await t.test('a server page can opt out of caching', async () => {
    for (const expected of ['1', '2']) {
      const html = await (await request('/uncached')).text();
      assert.equal(parseHTML(html).document.querySelector('p').textContent, expected);
    }
  });
  await t.test('a real form action accepts repeated fields and files, and rejects malformed arguments', async () => {
    const html = await (await request('/form')).text();
    const action = parseHTML(html).document.querySelector('form').getAttribute('action');
    const form = new FormData();
    form.append('tag', 'first');
    form.append('tag', 'second');
    form.append('file', new Blob(['content']), 'notes.txt');
    const res = await request(action, { method: 'POST', headers: { accept: 'application/json' }, body: form });
    assert.deepEqual(await res.json(), { tags: ['first', 'second'], filename: 'notes.txt' });
    assert.match(res.headers.get('set-cookie'), /saved=yes/);
    const invalid = await request(action, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"args":"wrong"}' });
    assert.equal(invalid.status, 400);
  });
  await t.test('a fast stream boundary reaches the reader while its sibling is still pending', async () => {
    const response = await request('/stream');
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    assert.match((await reader.read()).value, /<!doctype html>/i);
    try {
      assert.match((await reader.read()).value, /fast result/);
    } finally {
      await request('/api/release', { method: 'POST' });
    }
    assert.match((await reader.read()).value, /slow result/);
    while (!(await reader.read()).done) {}
  });
  await t.test('API routes preserve specificity, verb dispatch and request bodies', async () => {
    assert.equal(await (await request('/api/hello')).text(), 'hi');
    assert.deepEqual(await (await request('/api/a%20b')).json(), {id:'a b'});
    assert.deepEqual(await (await request('/api/a/b')).json(), ['a','b']);
    const post = await request('/api/hello', { method:'POST', headers:{'content-type':'application/json'}, body:'{"value":3}' });
    assert.deepEqual(await post.json(), {value:3});
    assert.equal((await request('/api/hello', {method:'OPTIONS'})).status, 204);
    assert.equal((await request('/api/hello', {method:'DELETE'})).status, 405);
    assert.equal((await request('/missing')).status, 404);
  });
});
