import assert from 'node:assert/strict';
import { once } from 'node:events';
import { chromium, type Frame } from 'playwright-core';
import { enterLobby } from './welcome.ts';
import { GAME_LIST } from '../src/game/engines/meta.ts';

// Resize the actual game viewport without repainting the browser window 1,296
// times per screen. Measure a single deal before turns or animations advance.
async function sweep(frame: Frame, screen: string) {
  const { checked, errors } = await frame.evaluate(async () => {
    await document.fonts.ready;
    const viewport = window.frameElement as HTMLIFrameElement;
    const table = document.querySelector('#felt-table');
    const controls = document.querySelectorAll('.topbar button, .table-hud button, .action-bar button');
    const seats = document.querySelectorAll('.seat-open, .room-member, .room-felt-mark, .seat-box, #poker-board');
    const cards = document.querySelectorAll('.player-hand > *, .binh-chi-cards > *');
    const errors: string[] = [];
    let checked = 0;
    const initial = [viewport.width, viewport.height];
    viewport.style.opacity = '0';
    for (let width = 250; width <= 2000; width += 50) {
      viewport.width = String(width);
      for (let height = 250; height <= 2000; height += 50) {
        viewport.height = String(height);
        viewport.getBoundingClientRect();
        checked++;
        const fail = (reason: string) => {
          if (errors.length < 10) errors.push(`${width}×${height} ${reason}`);
        };
        if (innerWidth !== width || innerHeight !== height) fail('wrong viewport');
        if (document.documentElement.scrollWidth > width) fail('horizontal overflow');
        for (const button of controls) {
          const box = button.getBoundingClientRect();
          if (box.left < -1 || box.right > width + 1 || box.top < -1 || (table && box.bottom > height + 1)) {
            fail('control outside viewport ' + (button.id || button.getAttribute('aria-label')));
          }
        }
        if (!table) continue;
        const felt = table.getBoundingClientRect();
        const boxes = Array.from(seats, el => el.getBoundingClientRect());
        for (const [i, a] of boxes.entries()) {
          for (const b of boxes.slice(i + 1)) {
            if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
                Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) fail('overlapping seats or board');
          }
        }
        for (const card of cards) {
          const box = card.getBoundingClientRect();
          if (!box.width || box.left < felt.left || box.right > felt.right || box.top < felt.top || box.bottom > felt.bottom) {
            fail('clipped card');
          } else if (!card.contains(document.elementFromPoint(box.x + box.width * .16, box.y + box.height * .35))) {
            fail('covered card');
          }
        }
      }
    }
    [viewport.width, viewport.height] = initial;
    viewport.style.opacity = '';
    return { checked, errors };
  });
  console.log(screen, checked, errors);
  assert.equal(checked, 1296);
  assert.deepEqual(errors, [], screen);
}

process.env.HOST = '127.0.0.1';
process.env.PORT = '0';
const { server } = await import('../server.ts');
try {
  if (!server.listening) await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const url = `http://127.0.0.1:${address.port}`;
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    await enterLobby(page, url, 'Nguyễn Hoàng Long');
    await page.route(url + '/responsive', route => route.fulfill({
      contentType: 'text/html',
      body: '<iframe name="game" src="/" width="1200" height="720" style="border:0"></iframe>',
    }));
    await page.goto(url + '/responsive');
    const frame = page.frame('game')!;
    await frame.locator('#lobby-view').waitFor();
    await sweep(frame, 'lobby');
    for (const game of GAME_LIST) {
      await frame.locator('#open-local').check();
      await frame.locator('#open-table').click();
      await frame.locator('#btn-room-settings').click();
      await frame.locator('#room-change-game').selectOption(game.id);
      await page.keyboard.press('Escape');
      if (game.id === 'poker') await sweep(frame, 'waiting');
      for (let i = 1; i < game.maxPlayers; i++) await frame.locator(`[data-position="${i}"]`).click();
      if (game.id === 'poker') await sweep(frame, 'full table');
      await frame.locator('#btn-start-online').click();
      await frame.locator('#player-cards-stage').waitFor();
      await sweep(frame, game.id);
      await frame.locator('#btn-back-lobby').click();
    }
  } finally {
    await browser.close();
  }
} finally {
  server.close();
}
