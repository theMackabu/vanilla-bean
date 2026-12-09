import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { scaffold } from '../lib/scaffold.js';

for (const ts of [true, false]) {
  for (const tailwind of [true, false]) {
    for (const alias of [true, false]) {
      test(`scaffold ${ts ? 'TS' : 'JS'} with tailwind=${tailwind} alias=${alias}`, t => {
        const dest = mkdtempSync(path.join(tmpdir(), 'vanilla-project-'));
        t.after(() => rmSync(dest, { recursive: true, force: true }));
        scaffold({ dest, ts, tailwind, features: alias ? ['path-alias'] : [], vanillaBeanVersion: '1.2.3' });
        const pkg = JSON.parse(readFileSync(path.join(dest, 'package.json')));
        assert.equal(pkg.dependencies['vanilla-bean'], '1.2.3');
        assert.ok(pkg.scripts.build);
        const ext = ts ? 'ts' : 'js';
        const files = readdirSync(dest, { recursive: true });
        assert.ok(files.includes('src/pages/index.' + ext + 'x'));
        const config = readFileSync(path.join(dest, 'vanilla-bean.config.' + ext), 'utf8');
        assert.equal(config.includes('tailwindcss()'), tailwind);
        assert.equal(Boolean(pkg.devDependencies?.tailwindcss), tailwind);
        assert.equal(files.includes('src/assets/index.css'), tailwind);
        assert.equal(config.includes('alias:'), alias);
        if (ts) {
          const options = JSON.parse(readFileSync(path.join(dest, 'tsconfig.json'))).compilerOptions;
          assert.equal(Boolean(options.paths?.['@/*']), alias);
        }
      });
    }
  }
}
