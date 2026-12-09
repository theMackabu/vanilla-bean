import { defineConfig } from '@playwright/test';

const port = '19454';
const baseURL = 'http://127.0.0.1:' + port;

export default defineConfig({
  testDir: './tests/browser',
  use: { baseURL },
  webServer: {
    command: 'node ../../packages/vanilla-bean/dist/cli.js start',
    cwd: './examples/demo',
    env: { PORT: port, VANILLA_RUNTIME: process.env.VANILLA_RUNTIME || 'node' },
    url: baseURL + '/api/hello'
  }
});
