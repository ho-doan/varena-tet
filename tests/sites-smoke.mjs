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
let switchingGuestTab = false;
try {
  const health = await (await browser.newContext()).request.get(site.origin + '/api/health');
  assert.equal(health.status(), 200);
  assert.equal((await health.json()).ok, true);
  const players = ['QA An', 'QA Bình'];
  const [host, guest] = await Promise.all(players.map(async (name, i) => {
    // The guest opens a second tab in the same session during the handoff test.
    const context = await browser.newContext({ viewport: i ? { width: 375, height: 740 } : { width: 1280, height: 800 } });
    const page = await context.newPage();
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
      if (i === 1 && switchingGuestTab && r.url() === site.origin + '/api/arena' &&
          r.failure()?.errorText === 'net::ERR_ABORTED') return;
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
  const myId = page => page.locator('[data-mine=true] [data-chat-avatar]').getAttribute('data-chat-avatar');
  const id = await myId(guest);
  await guest.locator('.seat-interact').click();
  await guest.locator('[data-seat-react="tomato"]').click();
  await Promise.all(pages.map(p => p.locator('.fx-impact-tag', { hasText: 'BẸT!' }).waitFor()));
  const other = await guest.context().newPage();
  switchingGuestTab = true;
  await other.goto(site.origin);
  await other.locator('#btn-ready').waitFor();
  assert.equal(await myId(other), id);
  await guest.getByRole('button', { name: 'Chơi ở tab này' }).click();
  await guest.locator('#btn-ready').waitFor();
  await other.getByRole('button', { name: 'Chơi ở tab này' }).waitFor();
  await other.close();
  switchingGuestTab = false;
  assert.equal(await myId(guest), id);
  assert.equal(await guest.locator('.seat-grid .room-member').count(), 2);
  await guest.locator('#auto-ready').click();
  await guest.locator('#auto-ready:checked').waitFor();
  await host.locator('#btn-start-online').click();
  await guest.locator('#btn-cao-reveal').waitFor();
  switchingGuestTab = true;
  await guest.goto('about:blank');
  switchingGuestTab = false;
  await guest.goto(site.origin);
  await guest.locator('#btn-cao-reveal').waitFor();
  assert.equal(await guest.locator('.player-presence[data-online=false]').count(), 0);
  await Promise.all(pages.map(p => p.locator('#btn-cao-reveal').click()));
  await Promise.all(pages.map(p => p.locator('#round-result').waitFor()));
  assert.equal(await guest.locator('dialog[open]').count(), 0);
  const history = () => guest.evaluate(() => localStorage.getItem('songbai52_history_v1'));
  const recorded = await history();
  assert.equal(JSON.parse(recorded).length, 1);
  switchingGuestTab = true;
  await guest.reload();
  switchingGuestTab = false;
  await guest.locator('#round-result').waitFor();
  assert.equal(await history(), recorded);
  assert.equal(await guest.locator('#round-result [data-card-id]').count(), 6);
  if (!process.argv[2]) await guest.screenshot({ path: 'build/playwright/compare-mobile.png' });
  assert.equal(await guest.locator('#round-result [data-crown]').count(), 1);
  await guest.locator('#btn-show-summary').click();
  assert.ok(await guest.locator('.round-scroll').evaluate(el => el.scrollWidth <= el.clientWidth));
  assert.equal(await guest.locator('.compare-cards span').count(), 6);
  assert.equal(await guest.locator('.score-detail', { hasText: 'đã góp' }).count(), 2);
  if (!process.argv[2]) await guest.screenshot({ path: 'build/playwright/scores-mobile.png' });
  await Promise.all(pages.map(p => p.locator('#btn-bar-redeal').waitFor()));
  console.log('Joined, seated and completed Bài Cào on both clients', site.origin);
  await host.locator('#btn-bar-redeal').click();
  await host.getByText('Còn 1 người xem kết quả').waitFor();
  assert.ok(await host.locator('#btn-start-online').isDisabled());
  await guest.locator('#btn-bar-redeal').click();
  await host.getByText('Bắt đầu · 2').waitFor();
  for (const page of pages) {
    await page.locator('#btn-leave-room').click();
    await page.locator('#lobby-view').waitFor();
    assert.equal(await page.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('arena_seat_v1:'))), false);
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
