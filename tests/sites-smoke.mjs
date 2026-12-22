// Run after npm run build. Without an origin this serves the bundled Worker locally.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { enterLobby } from './welcome.ts';

async function preview() {
  const worker = (await import('../dist/server/index.js')).default;
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync('drizzle/0000_arena.sql', 'utf8'));
  const DB = { prepare(sql) {
    const stmt = sqlite.prepare(sql);
    let args = [];
    return {
      bind(...values) { args = values; return this; },
      async first() { return stmt.get(...args); },
      async run() { return { meta: stmt.run(...args) }; },
    };
  } };
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const request = new Request('http://127.0.0.1' + req.url, {
      method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined,
    });
    const response = await worker.fetch(request, { DB });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { origin: 'http://127.0.0.1:' + server.address().port, close() { server.close(); sqlite.close(); } };
}

const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
const site = process.argv[2] ? { origin: process.argv[2], close() {} } : await preview();
const pages = [];
const errors = [];
try {
  const health = await (await browser.newContext()).request.get(site.origin + '/api/health');
  assert.equal(health.status(), 200);
  assert.equal((await health.json()).ok, true);
  const players = ['QA An', 'QA Bình'];
  const [host, guest] = await Promise.all(players.map(async (name, i) => {
    const page = await browser.newPage({ viewport: i ? { width: 375, height: 740 } : { width: 1280, height: 800 } });
    pages.push(page);
    page.setDefaultTimeout(18000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => {
      const url = new URL(r.url());
      if (url.origin === site.origin && !r.ok() && !url.pathname.startsWith('/cdn-cgi/')) {
        errors.push(url.pathname + ' HTTP ' + r.status());
      }
    });
    page.on('requestfailed', r => {
      if (r.url().startsWith(site.origin)) errors.push(new URL(r.url()).pathname + ' ' + r.failure()?.errorText);
    });
    page.on('console', msg => { if (msg.type() === 'error') console.error(msg.text().slice(0, 160)); });
    await enterLobby(page, site.origin, name);
    await page.locator('.ws-dot.is-online').waitFor();
    return page;
  }));
  await host.getByRole('button', { name: 'Tạo bàn', exact: true }).click();
  const code = await host.locator('#btn-copy-room .room-code').textContent();
  assert.match(code, /^[A-Z0-9]{6}$/);
  await host.locator('#btn-room-settings').click();
  await host.locator('#room-change-game').selectOption('cao');
  await host.getByRole('button', { name: 'Xong' }).click();
  await guest.locator('[data-join-code="' + code + '"]').click();
  await guest.locator('[data-position="1"]').click();
  await Promise.all(pages.map(p => p.locator('#btn-ready').click()));
  await host.locator('#btn-start-online').click();
  await Promise.all(pages.map(p => p.locator('#btn-cao-reveal').click()));
  await Promise.all(pages.map(p => p.locator('#modal-play-again').waitFor()));
  console.log('Joined, seated and completed Bài Cào on both clients', site.origin);
  for (const page of pages) {
    await page.locator('#modal-play-again').click();
    await page.locator('#btn-leave-room').click();
    await page.locator('#lobby-view').waitFor();
    await page.getByRole('button', { name: 'Đăng xuất' }).click();
  }
  assert.deepEqual(errors, []);
} catch (err) {
  console.error('Browser errors', errors);
  for (const page of pages) {
    if (await page.locator('#btn-leave-room').isVisible()) await page.locator('#btn-leave-room').click({ timeout: 1200 }).catch(() => {});
  }
  throw err;
} finally {
  await browser.close();
  site.close();
}
