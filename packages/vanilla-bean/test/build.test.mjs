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
  await source('pages/uncached.tsx', `
    'use server';
    export const cache = false;
    let n = 0;
    export default () => <p>{++n}</p>;
  `);
  const run = promisify(execFile);
  await run(process.execPath, [path.join(framework, 'dist/cli.js'), 'build'], { cwd: root, timeout: 60000 });
  const tsc = path.join(framework, 'node_modules/typescript/bin/tsc');
  await run(process.execPath, [tsc, '--project', path.join(root, 'tsconfig.json')], { cwd: root });
  const { default: app } = await import(pathToFileURL(path.join(root, '.vanilla/index.js')));
  const request = (url, init) => app.fetch(new Request('http://localhost' + url, init), {});

  await t.test('a server page can opt out of caching', async () => {
    for (const expected of ['1', '2']) {
      const html = await (await request('/uncached')).text();
      assert.equal(parseHTML(html).document.querySelector('p').textContent, expected);
    }
  });
});
