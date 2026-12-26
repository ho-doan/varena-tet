import { strict as assert } from 'node:assert';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import test from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { enterLobby, testKey, unlock } from './welcome.ts';
import { GAME_META, GAME_LIST, canCoverPhomEaten, canEatForPhom, findValidTienLenPlays } from '../src/game/engines.ts';
import { activeEaten } from '../src/game/engines/phom.ts';
import { canPlayCate } from '../src/game/engines/cate.ts';
import { suggestSam } from '../src/game/engines/sam.ts';
import { isViewer, type OnlineState } from '../src/game/gameTypes.ts';
import { selectXiDachActions } from '../src/game/table/selectors.ts';
import type { GameId } from '../src/game/engines/meta.ts';

const output = 'build/playwright';
const record = process.env.ARENA_RECORD === '1';
const viewport = { width: 1440, height: 960 };
const names = ['An', 'Bình', 'Chi', 'Dũng', 'Hà', 'Nam', 'Loan', 'Phúc', 'Trang'];

interface Snapshot {
  room: { code: string; deal: number; players: { id: string; position: number | null; ready: boolean; autoReady: boolean }[] };
  gameState: OnlineState | null;
}

class Client {
  page: Page;
  state?: Snapshot;
  errors: string[] = [];
  pending?: (state: Snapshot) => void;

  constructor(page: Page) {
    this.page = page;
    page.setDefaultTimeout(6000);
    page.on('pageerror', error => this.errors.push(error.message));
    page.on('websocket', socket => socket.on('framereceived', ({ payload }) => {
      const data = JSON.parse(String(payload));
      if (data.type === 'error') this.errors.push(data.error);
      if (data.type === 'room:state') {
        this.state = data;
        this.pending?.(data);
      }
    }));
  }

  nextState(accept?: (state: Snapshot) => boolean) {
    return new Promise<Snapshot>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Missing room update: ' + this.errors.join(', '))), 8000);
      this.pending = state => {
        if (accept && !accept(state)) return;
        clearTimeout(timer);
        this.pending = undefined;
        resolve(state);
      };
    });
  }

  async connect(url: string, seat: number) {
    await enterLobby(this.page, url, names[seat]);
    await this.page.locator('.ws-dot.is-online').waitFor();
    await this.page.locator('#ws-name').fill(names[seat]);
  }
}

async function update(clients: Client[], click: () => Promise<void>, accept?: (state: Snapshot) => boolean) {
  const [states] = await Promise.all([Promise.all(clients.map(c => c.nextState(accept))), click()]);
  return states;
}

async function create(client: Client, game: GameId, seat = 0) {
  const { page } = client;
  const [room] = await update([client], () => page.getByRole('button', { name: 'Tạo bàn', exact: true }).click());
  await page.locator('.seat-open').first().waitFor();
  assert.equal(room.room.players[0].position, 0);
  assert.equal(room.room.players[0].ready, true);
  assert.equal(await page.locator('#btn-ready, #auto-ready').count(), 0);
  if (seat !== 0) {
    await update([client], () => page.locator('#btn-stand-up').click());
    await page.locator('#btn-room-settings').waitFor({ state: 'detached' });
    await update([client], () => page.locator(`[data-position="${seat}"]`).click());
  }
  await page.locator('#btn-room-settings').waitFor();
  await page.locator('.room-info').waitFor();
  assert.equal(await page.locator('dialog[open]').count(), 0);
  if (game !== 'tienlen') {
    await page.locator('#btn-room-settings').click();
    await update([client], async () => { await page.locator('#room-change-game').selectOption(game); });
    await closeSettings(page);
  }
  return room;
}

async function closeSettings(page: Page) {
  await page.getByRole('dialog', { name: 'Cài đặt bàn' }).getByRole('button', { name: 'Xong' }).click();
}

async function localRoom(page: Page, game: GameId) {
  await page.locator('#open-local').check();
  await page.locator('#open-table').click();
  await page.locator('#btn-start-online').waitFor();
  assert.equal(await page.locator('dialog[open], [data-position="0"]').count(), 0);
  await page.locator('#btn-room-settings').click();
  await page.locator('#room-change-game').selectOption(game);
}

async function launchBots(page: Page, count: number) {
  await closeSettings(page);
  for (let seat = 1; seat <= count; seat++) await page.locator(`[data-position="${seat}"]`).click();
  assert.equal(await page.locator('#btn-ready, #auto-ready').count(), 0);
  if (count >= 5) {
    const original = page.viewportSize()!;
    await page.setViewportSize({ width: 568, height: 320 });
    await checkClockwiseSeats(page, '.room-felt', '.room-member', count + 1);
    await page.setViewportSize(original);
  }
  await page.locator('#btn-start-online').click();
}

async function checkClockwiseSeats(page: Page, layer: string, selector: string, count: number) {
  const seats = await page.locator(layer).evaluate((table, selector) => {
    const bounds = table.getBoundingClientRect();
    return Array.from(table.querySelectorAll(selector), seat => {
      const box = seat.getBoundingClientRect();
      const x = box.left + box.width / 2 - (bounds.left + bounds.width / 2);
      const y = box.top + box.height / 2 - (bounds.top + bounds.height / 2);
      const angle = Math.atan2(-x, y);
      return { box: box.toJSON(), angle: angle < -.01 ? angle + 2 * Math.PI : angle };
    });
  }, selector);
  assert.equal(seats.length, count);
  for (const [i, { box, angle }] of seats.entries()) {
    if (i) assert.ok(angle > seats[i - 1].angle, 'Seats must run clockwise from the bottom');
    for (const { box: other } of seats.slice(i + 1)) assert.ok(box.right <= other.left || other.right <= box.left ||
      box.bottom <= other.top || other.bottom <= box.top, 'Seats must not overlap');
  }
}

async function seatPlayers(clients: Client[]) {
  for (const [i, client] of clients.entries()) {
    if (i === 0) {
      assert.equal(client.state!.room.players[i].position, 0);
      continue;
    }
    assert.equal(client.state!.room.players[i].position, null);
    await update(clients, () => client.page.locator(`[data-position="${i}"]`).click());
    await update(clients, () => client.page.locator('#auto-ready').click());
    await client.page.locator('#auto-ready:checked').waitFor();
  }
}

async function runRoom(browser: Browser, url: string, id: GameId, count: number) {
  const tag = `${id}-${count}`;
  const clients: Client[] = [];
  const events: string[] = [];
  try {
    for (let i = 0; i < count; i++) {
      const page = await browser.newPage({
        viewport, locale: 'vi-VN', reducedMotion: 'no-preference',
        recordVideo: record && !i ? { dir: output, size: viewport } : undefined,
      });
      clients.push(new Client(page));
    }
    await Promise.all(clients.map((c, i) => c.connect(url, i)));
    const host = clients[0].page;
    const initial = await create(clients[0], id);
    const felt = await host.locator('#felt-table').elementHandle();
    assert.ok(felt);
    for (let i = 1; i < count; i++) {
      const guest = clients[i].page;
      await guest.locator('#ws-join-code').fill(initial.room.code);
      await update(clients.slice(0, i + 1), () => guest.locator('#form-join-room button').click());
      assert.equal(await guest.locator('#btn-start-online').count(), 0);
    }
    await seatPlayers(clients);
    if (count === 4 && GAME_META[id].maxPlayers === 4) {
      const extra = new Client(await browser.newPage({ viewport, reducedMotion: 'no-preference' }));
      try {
        await extra.connect(url, 4);
        await extra.page.locator('#ws-join-code').fill(initial.room.code);
        await extra.page.locator('#form-join-room button').click();
        await extra.page.getByText(/Bàn đã đủ ghế/).waitFor();
        assert.deepEqual(extra.errors, []);
        await update(clients, () => extra.page.locator('#btn-leave-room').click());
      } finally {
        await extra.page.context().close();
      }
    }
    const isPhom = id === 'phom' || id === 'tala';
    if (id === 'sam' || isPhom) {
      await Promise.all(clients.map(c => c.page.locator('#btn-room-settings').click()));
    } else if (count >= 5) await host.locator('#btn-room-settings').click();
    if (count >= 5) {
      assert.ok(await host.locator('#room-change-game option[value="tienlen"]').evaluate(option => option.matches(':disabled')));
    }
    if (id === 'sam') {
      const option = { name: 'Sâm Lốc · Tới trắng' };
      assert.ok(await clients[1].page.getByRole('checkbox', option).isDisabled());
      await update(clients, () => host.getByRole('checkbox', option).click());
      await Promise.all(clients.map(c => c.page.getByRole('checkbox', { ...option, checked: false }).waitFor()));
    }
    if (isPhom) {
      if (id === 'tala') assert.equal(await host.getByRole('checkbox', { name: 'Tính cá' }).count(), 0);
      for (const name of id === 'phom' ? ['Tính cá', 'Ăn tăng dần'] : ['Ăn tăng dần']) {
        assert.ok(await clients[1].page.getByRole('checkbox', { name }).isDisabled());
        await update(clients, () => host.getByRole('checkbox', { name }).click());
        await Promise.all(clients.map(c => c.page.getByRole('checkbox', { name, checked: true }).waitFor()));
      }
    }
    if (id === 'sam' || isPhom || count >= 5) await closeSettings(host);
    let states = await update(clients, () => host.locator('#btn-start-online').click());
    assert.ok(await felt.evaluate(node => node === document.getElementById('felt-table')));
    await Promise.all(clients.map(c => c.page.locator(`#felt-table[data-game-id="${id}"][data-player-count="${count}"]`).waitFor()));
    if (id === 'xidach') {
      const game = states[0].gameState!;
      assert.equal(game.players[game.dealerIndex!].id, states[0].room.players[0].id);
      assert.equal(game.currentTurn, (game.dealerIndex! + 1) % count);
    }
    if (id === 'binh') {
      const deadline = states[0].gameState!.turnEndsAt!;
      assert.ok(deadline - Date.now() > 40000);
      assert.ok(states.every(s => s.gameState!.turnEndsAt === deadline));
      assert.ok(parseInt(await host.locator('#turn-clock').innerText()) > 40);
    }
    if (isPhom) {
      assert.ok(states.every(s => s.gameState?.phomProgressive));
      if (id === 'tala' && count > 2) {
        const next = states[0].gameState!.players[1];
        const anchor = await host.locator(`[data-seat-id="${next.id}"]`).getAttribute('data-anchor');
        assert.equal(anchor, count === 4 ? 'left' : 'left-high');
      }
      const fish = states[0].gameState?.fishCard;
      if (id === 'phom') {
        assert.ok(fish);
        assert.equal(await host.locator('#phom-fish-card').getAttribute('data-card-id'), fish.id);
      } else assert.equal(fish, undefined);
    }
    await host.screenshot({ path: `${output}/${tag}-deal.png` });
    if (id === 'cate') await host.setViewportSize({ width: 375, height: 740 });
    if (id === 'sam') {
      assert.ok(states.every(s => s.gameState?.phase === 'declaring' && s.gameState.samInstantWin === false));
      assert.ok(states[0].gameState!.players.every(p => p.hand.length === 10));
    }
    while (true) {
      const game = states[0].gameState!;
      checkViews(states, count);
      if (id === 'cate' && game.phase === 'playing') {
        const tricks = game.cateTricks!;
        const current = tricks.at(-1)!;
        const shown = current.length ? current : tricks.at(-2) ?? [];
        const row = host.locator('.cate-cards');
        if (shown.length) {
          await row.locator(':scope > .card').nth(shown.length - 1).waitFor();
          const faces = shown.flatMap(p => !p.down && 'id' in p.card ? [p.card.id] : []);
          assert.deepEqual(await row.locator('[data-card-id]').evaluateAll(cards =>
            cards.map(c => c.getAttribute('data-card-id'))), faces);
          const boxes = await row.locator('.card').evaluateAll(cards => cards.map(c => c.getBoundingClientRect().toJSON()));
          for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) {
            assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, 'Overlapping Cát Tê cards');
          }
          if (tricks.length === 5 && current.length) {
            assert.equal(await row.locator('.cate-reserve .card-back').count(), 1);
            await host.screenshot({ path: `${output}/${tag}-chung.png` });
          }
          if (!current.length && tricks.length === 2) await host.screenshot({ path: `${output}/${tag}-trick.png` });
        }
      }
      if (id === 'poker' && game.street === 3 && !events.includes('river')) {
        events.push('river');
        await host.locator('#poker-board [data-card-id]').nth(4).evaluate(el =>
          Promise.all(el.getAnimations().map(animation => animation.finished)).then(() => true));
        await host.screenshot({ path: `${output}/${tag}-river.png` });
      }
      if (game.phase === 'gameover') break;
      assert.ok(events.length < 200, 'Round did not finish');
      const i = id === 'cao' ? game.players.findIndex(p => !p.done)
        : id === 'binh' ? game.players.findIndex(p => !p.submitted) : game.currentTurn;
      const action = await selectMove(clients[i].page, states[i].gameState!, i, events);
      events.push(`${i + 1} ${action}`);
      states = await update(clients, () => clients[i].page.locator(action).click());
    }
    const results = states[0].gameState!.results!;
    if (id === 'phom') {
      await host.locator('#fish-reveal').waitFor();
      assert.equal(await host.locator('[data-fish-seat]').count(), count);
      await host.locator('#fish-reveal').click();
    }
    assert.equal(results.length, count);
    assert.equal(results.reduce((sum, row) => sum + row.delta, 0), 0);
    await Promise.all(clients.map(async ({ page, errors }) => {
      const table = page.locator('#felt-table #round-result');
      await table.waitFor();
      assert.equal(await page.locator('dialog[open]').count(), 0);
      assert.equal(await table.locator('[data-result-seat]').count(), count);
      for (const row of results) {
        const seat = table.locator(`[data-result-seat="${row.playerId}"]`);
        assert.equal(Number(await seat.locator('[data-payout]').getAttribute('data-payout')), row.delta);
      }
      if (results.some(r => r.delta > 0)) assert.ok(await table.locator('[data-crown]').count());
      const last = states[0].gameState!.cateTricks?.[5];
      if (last) {
        assert.equal(await table.locator('.card').count(), last.length);
        for (const { seat, card } of last) {
          assert.ok('id' in card);
          const player = states[0].gameState!.players[seat];
          assert.equal(await table.locator(`[data-result-seat="${player.id}"] [data-card-id]`).getAttribute('data-card-id'), card.id);
        }
      }
      assert.deepEqual(errors, []);
    }));
    await host.screenshot({ path: `${output}/${tag}-result.png` });
    if (id === 'binh') {
      for (const [width, height] of [[320, 568], [375, 812], [812, 375]]) {
        await host.setViewportSize({ width, height });
        const seats = await host.locator('[data-result-seat]').evaluateAll(nodes => nodes.map(seat => {
          const rows = Array.from(seat.querySelectorAll('.binh-result > div'));
          return {
            lengths: rows.map(row => row.children.length),
            stacked: rows[0].getBoundingClientRect().bottom <= rows[1].getBoundingClientRect().top,
            clipped: rows.some(row => row.scrollWidth > row.clientWidth + 1),
            cardWidth: rows[0].children[0].getBoundingClientRect().width,
          };
        }));
        assert.equal(seats.length, count);
        for (const seat of seats) {
          assert.deepEqual(seat.lengths, [3, 5, 5]);
          if (width < height && count === 4) assert.ok(seat.stacked);
          if (width === 812 && count === 4) assert.ok(seat.cardWidth >= 24);
          assert.ok(!seat.clipped);
        }
      }
      await host.setViewportSize(viewport);
    }
    await host.locator('#btn-show-summary').click();
    await host.locator('#round-breakdown').waitFor();
    assert.equal(await host.locator('dialog[open]').count(), 0);
    assert.equal(await host.locator('.result-row').count(), count);
    if (id === 'binh') {
      const left = host.getByLabel('Người tính chi', { exact: true });
      const right = host.getByLabel('Đối thủ', { exact: true });
      const net = host.locator('.binh-duel [role=status] strong');
      for (const pair of states[0].gameState!.binhPairs!) {
        await left.selectOption(pair.first);
        await right.selectOption(pair.second);
        const units = (n: number) => (n > 0 ? '+' : '') + n + ' chi';
        assert.equal(await net.textContent(), units(pair.units));
        await left.selectOption(pair.second);
        assert.equal(await right.inputValue(), pair.first);
        assert.equal(await net.textContent(), units(-pair.units));
      }
    }
    if (isPhom) {
      const fish = host.locator('.round-settlements').getByText(/^Cá /);
      if (id === 'phom') await fish.waitFor();
      else assert.equal(await fish.count(), 0);
    }
    await host.getByRole('button', { name: 'Xem bài', exact: true }).click();
    await host.locator('#round-result').waitFor();
    await Promise.all(clients.map(c => c.page.locator('#btn-bar-redeal').click()));
    assert.ok(await felt.evaluate(node => node === document.getElementById('felt-table')));
    assert.equal(await clients[1].page.locator('#btn-start-online').count(), 0);
    assert.equal(await host.locator('#auto-ready, #btn-ready').count(), 0);
    // A player's review acknowledgement can still arrive after the start click.
    const replay = await update(clients, () => host.locator('#btn-start-online').click(),
      state => state.room.deal > states[0].room.deal);
    checkViews(replay, count);
    if (isPhom) {
      assert.equal(!!replay[0].gameState?.fishCard, id === 'phom');
      assert.ok(replay[0].gameState?.phomProgressive);
    }
    if (id === 'sam') {
      const next = replay[0].gameState!;
      assert.equal(next.phase, 'declaring');
      assert.equal(next.samInstantWin, false);
      assert.equal(next.players[next.currentTurn].id, results[0].playerId);
    }
    if (id === 'cate' && replay[0].gameState?.phase === 'playing') {
      const next = replay[0].gameState;
      assert.equal(next.players[next.currentTurn].id, results[0].playerId);
    }
    if (id === 'tienlen' && replay[0].gameState?.phase === 'playing') {
      const next = replay[0].gameState;
      assert.equal(next.players[next.currentTurn].id, results[0].playerId);
      assert.equal(next.mustIncludeCardId, null);
    }
    if (replay[0].gameState?.phase !== 'gameover') {
      await Promise.all(clients.map(c => c.page.locator('#round-result').waitFor({ state: 'detached' })));
    }
    await writeFile(`${output}/${tag}.json`, JSON.stringify({ id, count, events, results }, null, 2));
    console.log('PASS', tag, events.length, 'moves');
  } catch (error) {
    console.error(tag, events.slice(-4), clients.map(c => c.errors));
    await Promise.allSettled(clients.map((c, i) => c.page.screenshot({ path: `${output}/${tag}-failure-${i}.png` })));
    throw error;
  } finally {
    const video = clients[0]?.page.video();
    await Promise.all(clients.map(c => c.page.context().close()));
    if (video) {
      await video.saveAs(`${output}/${tag}.webm`);
      await video.delete();
    }
  }
}

test('Playwright lobby and multiplayer tables', { skip: process.env.ARENA_E2E !== '1' }, async t => {
  await mkdir(output, { recursive: true });
  process.env.PORT = '0';
  process.env.HOST = '127.0.0.1';
  const { server } = await import('../server.ts');
  t.after(() => { server.close(); });
  if (!server.listening) await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
  t.after(() => browser.close());
  const url = `http://127.0.0.1:${address.port}`;
  await t.test('Lì xì gates the lobby, remembers local accounts and carries the character into play', async t => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 780 } });
    t.after(() => page.close());
    page.setDefaultTimeout(8000);
    const sockets: string[] = [];
    page.on('websocket', socket => sockets.push(socket.url()));
    const shot = async (name: string) => {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({ path: output + '/' + name + '.png', animations: 'disabled', fullPage: true });
    };
    await page.goto(url);
    const envelope = page.getByRole('button', { name: 'Chạm để mở lì xì' });
    await envelope.waitFor();
    assert.equal(await page.locator('#lobby-view, #invite-key').count(), 0);
    await shot('welcome');
    await page.setViewportSize({ width: 320, height: 568 });
    await shot('welcome-small');
    await page.setViewportSize({ width: 375, height: 740 });
    await shot('welcome-mobile');
    await envelope.click();
    const key = page.getByLabel('Nhập key lì xì');
    await shot('welcome-invite');
    await key.fill(testKey + 'x');
    await key.press('Enter');
    await page.getByRole('alert').waitFor();
    await shot('welcome-key');
    await key.fill(testKey);
    await key.press('Enter');
    const account = page.getByLabel('Tên tài khoản');
    const password = page.getByLabel('Mật khẩu');
    const register = page.getByRole('button', { name: 'Đăng ký', exact: true });
    await shot('welcome-login');
    await register.click();
    await page.getByRole('radio', { name: 'Bảo Ngọc' }).check();
    await shot('welcome-register');
    assert.deepEqual(sockets, []);
    const secret = crypto.randomUUID();
    await account.fill('Mai');
    await password.fill(secret);
    await password.press('Enter');
    const portrait = page.getByAltText('Nhân vật của bạn');
    await portrait.waitFor();
    assert.equal(await portrait.getAttribute('src'), '/images/avatars/bot2.jpg');
    assert.ok(!await page.evaluate(value => JSON.stringify(localStorage).includes(value), secret));
    await page.locator('#ws-name').fill('Mai Xuân');
    await page.locator('#ws-name').blur();
    await page.reload();
    await portrait.waitFor();
    assert.equal(await page.locator('#ws-name').inputValue(), 'Mai Xuân');
    assert.equal(await portrait.getAttribute('src'), '/images/avatars/bot2.jpg');
    const logout = page.getByRole('button', { name: 'Đăng xuất' });
    await logout.click();
    await unlock(page);
    await account.fill('mai');
    await password.fill(secret + 'x');
    await password.press('Enter');
    await page.getByRole('alert').waitFor();
    assert.equal(await page.locator('#lobby-view').count(), 0);
    await password.fill(secret);
    await page.getByRole('radio', { name: 'Thảo Vy' }).check();
    await password.press('Enter');
    await portrait.waitFor();
    assert.equal(await portrait.getAttribute('src'), '/images/avatars/bot4.jpg');
    await localRoom(page, 'tienlen');
    await launchBots(page, 1);
    await page.locator('.mini-avatar[src="/images/avatars/bot4.jpg"]').waitFor();
  });
  await t.test('The first account inherits old progress and a second account starts fresh', async t => {
    const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
    t.after(() => page.close());
    page.setDefaultTimeout(8000);
    await page.goto(url);
    await page.evaluate(() => {
      localStorage.setItem('songbai52_profile_v1', JSON.stringify({ name: 'Bạn', chips: 3800 }));
      localStorage.setItem('songbai52_history_v1', JSON.stringify([{
        ts: 100, gameName: 'Phỏm', mode: 'bot', winner: 'Bạn', summary: 'Ván cũ', delta: 100,
      }]));
    });
    const secret = crypto.randomUUID();
    const account = page.getByLabel('Tên tài khoản');
    const password = page.getByLabel('Mật khẩu');
    const logout = page.getByRole('button', { name: 'Đăng xuất' });
    const checkProgress = async (rows: number) => {
      assert.equal(await page.locator('#header-chips').count(), 0);
      await page.getByRole('button', { name: 'Lịch sử', exact: true }).click();
      await page.getByRole('dialog').waitFor();
      assert.equal(await page.locator('#btn-refill-chips').count(), 0);
      assert.equal(await page.locator('.data-table tbody tr').count(), rows);
      await page.keyboard.press('Escape');
    };
    for (const name of ['An', 'Bình']) {
      await unlock(page);
      await page.getByRole('button', { name: 'Đăng ký', exact: true }).click();
      await account.fill(name);
      await password.fill(secret);
      await password.press('Enter');
      await checkProgress(name === 'An' ? 1 : 0);
      await logout.click();
    }
    await unlock(page);
    await account.fill('An');
    await password.fill(secret);
    await password.press('Enter');
    await checkProgress(1);
  });
  await t.test('Spring lobby shows seats and online players, opens dialogs and joins as a spectator', async t => {
    const host = new Client(await browser.newPage({ viewport, reducedMotion: 'no-preference' }));
    const guest = new Client(await browser.newPage({ viewport, reducedMotion: 'no-preference' }));
    const clients = [host, guest];
    t.after(() => Promise.all(clients.map(c => c.page.close())));
    await Promise.all(clients.map((c, i) => c.connect(url, i)));
    const page = guest.page;
    await page.locator('#ws-name').blur();
    assert.ok((await page.title()).includes('Tết Tụ Tập'));
    assert.equal(await page.locator('.topnav, .games-grid, [data-view="online"]').count(), 0);
    for (const name of ['Luật chơi', 'Lịch sử']) {
      await page.getByRole('button', { name, exact: true }).click();
      await page.getByRole('dialog', { name }).waitFor();
      await page.keyboard.press('Escape');
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
    }
    await page.screenshot({ path: output + '/spring-empty.png' });
    const created = await create(host, 'tienlen', 1);
    const card = page.locator(`[data-join-code="${created.room.code}"]`);
    const avatar = host.page.locator('[data-mine="true"] .room-avatar');
    assert.equal(await avatar.locator('img').getAttribute('src'), '/images/avatars/bot3.jpg');
    assert.equal(await avatar.locator('.seat-ready').count(), 0);
    await avatar.locator('img').click();
    await host.page.getByRole('dialog', { name: 'Chat nhanh' }).waitFor();
    await host.page.keyboard.press('Escape');
    await host.page.getByRole('button', { name: 'Cài đặt bàn', exact: true }).click();
    await host.page.getByRole('dialog', { name: 'Cài đặt bàn' }).waitFor();
    await update([host], async () => { await host.page.locator('#room-change-game').selectOption('poker'); });
    await card.locator('[data-position-number="9"]').waitFor();
    await page.screenshot({ path: output + '/spring-nine.png' });
    for (const width of [320, 375, 840, 1280]) {
      await page.setViewportSize({ width, height: 740 });
      const box = await card.boundingBox();
      assert.ok(box && box.width <= (width <= 375 ? width / 2 : 250) && box.height <= 200);
      const seats = await card.locator('[data-position-number]').evaluateAll(nodes =>
        nodes.map(node => node.getBoundingClientRect().toJSON()));
      assert.equal(seats.length, 9);
      for (const [i, seat] of seats.entries()) {
        for (const other of seats.slice(i + 1)) assert.ok(seat.right <= other.left || other.right <= seat.left ||
          seat.bottom <= other.top || other.bottom <= seat.top, `Overlapping preview seats at ${width}`);
      }
    }
    await page.setViewportSize(viewport);
    await update([host], async () => { await host.page.locator('#room-change-game').selectOption('phom'); });
    await host.page.getByRole('button', { name: 'Xong' }).click();
    await update([host], () => host.page.locator('[data-position="3"]').click());
    await card.locator('[data-position-number="4"][data-state="bot"]').waitFor();
    await card.locator('[data-position-number="2"][data-state="ready"]').waitFor();
    assert.match(await card.locator('[data-position-number="2"]').innerText(), /An/);
    assert.equal(await card.locator('[data-state="empty"]').filter({ hasText: 'Trống' }).count(), 2);
    await page.screenshot({ path: output + '/spring-lobby.png' });
    await page.setViewportSize({ width: 375, height: 740 });
    await page.screenshot({ path: output + '/spring-mobile.png', fullPage: true });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const [, joined] = await update(clients, () => page.locator('.spring-person').filter({ hasText: created.room.code }).click());
    assert.equal(joined.room.players.at(-1)?.position, null);
    assert.equal(await page.locator('#btn-room-settings, #btn-ready, .chat-messages').count(), 0);
    await page.getByRole('button', { name: 'Chat nhanh' }).click();
    await update(clients, () => page.getByText('Nhẹ tay, người nhà cả!').click());
    const fromGuest = host.page.locator('.chat-bubble').filter({ hasText: 'Nhẹ tay' });
    await fromGuest.waitFor();
    assert.equal(await fromGuest.getAttribute('data-sender'), joined.room.players.at(-1)?.id);
    await host.page.getByRole('button', { name: 'Lịch sử chat' }).click();
    await host.page.getByRole('dialog', { name: 'Lịch sử chat' }).getByText(/Nhẹ tay/).waitFor();
    await host.page.keyboard.press('Escape');
    assert.equal(await host.page.locator('#btn-ready, #auto-ready, .quick-chat-toggle').count(), 0);
    await update(clients, () => host.page.locator('#btn-start-online').click());
    await page.locator('#watch-table').waitFor();
    assert.equal(await page.locator(`[data-chat-avatar="${created.room.players[0].id}"]`).getAttribute('src'), '/images/avatars/bot3.jpg');
    await host.page.locator('.mini-avatar').click();
    await update(clients, () => host.page.getByText('Thần tài gõ cửa!').click());
    const bubble = page.locator('.chat-bubble').filter({ hasText: 'Thần tài' });
    await bubble.waitFor();
    const bubbleRect = await bubble.boundingBox();
    const senderRect = await page.locator(`[data-chat-avatar="${created.room.players[0].id}"]`).boundingBox();
    assert.ok(bubbleRect && senderRect && bubbleRect.y + bubbleRect.height <= senderRect.y);
    await host.page.locator('.chat-bubble').filter({ hasText: 'Thần tài' }).waitFor();
    await page.screenshot({ path: output + '/chat-bubble.png' });
    await host.page.getByRole('button', { name: 'Lịch sử chat' }).click();
    await host.page.getByRole('log').getByText('Thần tài gõ cửa!').waitFor();
    await host.page.keyboard.press('Escape');
    await update([host], () => page.locator('#btn-leave-room').click());
    await card.getByText('Đang chơi').waitFor();
    await update(clients, () => card.click());
    await page.locator('#watch-table').waitFor();
    assert.deepEqual(clients.flatMap(c => c.errors), []);
  });
  await t.test('Local host starts without ready controls and keeps table scores between deals', async t => {
    const page = await browser.newPage({ viewport: { width: 375, height: 740 }, reducedMotion: 'no-preference' });
    t.after(() => page.close());
    page.setDefaultTimeout(7000);
    await page.routeWebSocket('**/ws', socket => socket.close());
    await enterLobby(page, url);
    await page.locator('.spring-status').filter({ hasText: 'Mất kết nối' }).waitFor();
    await page.locator('#open-table').click();
    const felt = await page.locator('#felt-table').elementHandle();
    assert.ok(felt);
    await page.locator('#btn-stand-up').click();
    await page.locator('[data-position="2"]').click();
    assert.equal(await page.locator('dialog[open], #room-settings').count(), 0);
    await page.locator('#btn-room-settings').click();
    await page.locator('#room-change-game').selectOption('cao');
    await page.locator('#room-bet').selectOption('50');
    await page.getByRole('button', { name: 'Xong' }).click();
    await page.locator('[data-position="0"]').click();
    assert.equal(await page.locator('#btn-ready, #auto-ready').count(), 0);
    assert.deepEqual(await page.locator('.seat-caption small').allTextContents(), ['Bot · 0 lộc', 'Bạn · 0 lộc']);
    await page.locator('#btn-start-online').click();
    await page.locator('#btn-cao-reveal').click();
    const compare = page.locator('#hand-reveal[data-round-stage=showdown]');
    await compare.waitFor();
    assert.equal(await compare.locator('[data-card-id]').count(), 6);
    assert.equal(await compare.locator('[data-crown], [data-coin], [data-payout]:visible').count(), 0);
    await page.locator('#round-result').waitFor();
    assert.equal(await page.locator('#round-result').getAttribute('data-round-stage'), 'settlement');
    assert.equal(await page.locator('#round-result [data-card-id]').count(), 6);
    assert.equal(await page.locator('[data-winner=true] [data-crown]').count(), 1);
    assert.equal(await page.locator('dialog[open]').count(), 0);
    assert.ok(await page.locator('[data-coin]').count() > 0);
    await page.locator('#btn-bar-redeal').click();
    await page.locator('#btn-start-online').waitFor();
    const scores = await page.locator('.seat-caption small').allTextContents();
    assert.ok(scores.some(text => text.includes('+50 lộc')) && scores.some(text => text.includes('-50 lộc')));
    assert.ok(await felt.evaluate(node => node === document.getElementById('felt-table')));
    await page.locator('#btn-room-settings').click();
    assert.equal(await page.locator('#room-change-game').inputValue(), 'cao');
    assert.equal(await page.locator('#room-bet').inputValue(), '50');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.seat-grid .room-member').count(), 2);
    assert.ok(await page.locator('#btn-start-online').isEnabled());
    await page.locator('#btn-start-online').click();
    await page.locator('#btn-cao-reveal').click();
    await page.locator('#btn-bar-redeal').click();
    await page.locator('#btn-start-online').waitFor();
  });
  await t.test('A full hand stays visible and tappable when the table resizes', async t => {
    const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
    t.after(() => page.close());
    await page.addInitScript(() => {
      localStorage.setItem('songbai52_tienlen_v1', JSON.stringify({ allowInstantWin: false }));
    });
    await enterLobby(page, url);
    await localRoom(page, 'tienlen');
    await launchBots(page, 2);
    await page.locator('.player-hand > .card').nth(12).waitFor();
    for (const [width, height] of [[681, 850], [768, 1024], [320, 568], [375, 740], [844, 390], [1024, 600], [1280, 720], [1366, 768], [1440, 960], [1920, 1080]]) {
      await page.setViewportSize({ width, height });
      assert.equal(await page.locator('.topbar').count(), 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight &&
        document.querySelector('#table-action-bar')!.getBoundingClientRect().bottom <= innerHeight), `Table height at ${width}×${height}`);
      const visible = await page.locator('.player-hand').evaluate(hand => {
        const table = hand.closest('.felt-table')!.getBoundingClientRect();
        return Array.from(hand.children).filter(card => {
          const box = card.getBoundingClientRect();
          return box.left >= table.left && box.right <= table.right && box.bottom <= table.bottom &&
            card.contains(document.elementFromPoint(box.left + 10, box.top + 15));
        }).length;
      });
      assert.equal(visible, 13, `Cards reachable at ${width}×${height}`);
    }
  });
  await t.test('Xì Dách starts the human as dealer against bots and allows switching roles', async t => {
    const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
    t.after(() => page.close());
    await enterLobby(page, url);
    await localRoom(page, 'xidach');
    await launchBots(page, 2);
    const dealer = page.locator('#btn-toggle-dealer');
    await page.locator('#player-info-strip').getByText(/\(Cái\)/).waitFor();
    await dealer.click();
    await page.locator('.seat-dealer-badge').waitFor();
    assert.equal(await page.locator('#player-info-strip').getByText(/\(Cái\)/).count(), 0);
  });
  await t.test('Binh keeps 13 readable touch targets on rotation and 45 seconds per local player', async t => {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
    t.after(() => page.close());
    await page.clock.install();
    await enterLobby(page, url);
    await localRoom(page, 'binh');
    await closeSettings(page);
    await page.locator('#start-pair').click();
    await page.locator('#btn-unlock-veil').tap();
    const clock = page.locator('#turn-clock');
    assert.ok(parseInt(await clock.innerText()) > 40);
    await page.clock.fastForward(16000);
    const first = page.locator('[data-binh-idx="0"]');
    const last = page.locator('[data-binh-idx="12"]');
    const cardId = await first.getAttribute('data-card-id');
    await first.tap();
    for (const [width, height] of [[812, 375], [844, 320], [568, 320], [320, 568], [375, 812]]) {
      await page.setViewportSize({ width, height });
      const readable = await page.locator('[data-binh-idx]').evaluateAll(cards => cards.filter(card => {
        const box = card.getBoundingClientRect();
        const suit = card.querySelector('.card-suit svg')!.getBoundingClientRect();
        const rank = card.querySelector('.card-rank')!.getBoundingClientRect();
        return box.width >= 32 && rank.height >= 17 && suit.height >= 20 &&
          suit.top >= rank.bottom - 1 && suit.bottom <= box.bottom &&
          card.contains(document.elementFromPoint(suit.x + suit.width / 2, suit.y + suit.height / 2));
      }).length);
      assert.equal(readable, 13, `Binh cards at ${width}×${height}`);
    }
    await last.tap();
    assert.equal(await last.getAttribute('data-card-id'), cardId);
    const auto = page.locator('#btn-binh-auto');
    await first.tap();
    await auto.tap();
    assert.equal(await page.locator('[data-binh-idx].is-selected').count(), 0);
    const order = () => page.locator('[data-binh-idx]').evaluateAll(cards => cards.map(c => c.getAttribute('data-card-id')));
    const arranged = await order();
    assert.match(await auto.innerText(), /\d+\/\d+/);
    if (await auto.isEnabled()) {
      await auto.tap();
      assert.notDeepEqual(await order(), arranged);
    }
    assert.ok(parseInt(await clock.innerText()) <= 29);
    await page.clock.fastForward(30000);
    await page.locator('#btn-unlock-veil').waitFor();
    assert.ok(parseInt(await clock.innerText()) > 40);
  });
  await t.test('Tapping the exposed bottom of a card selects it under a raised neighbour', async t => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    t.after(() => page.close());
    await page.addInitScript(() => localStorage.setItem('songbai52_tienlen_v1', JSON.stringify({ allowInstantWin: false })));
    await enterLobby(page, url);
    await localRoom(page, 'tienlen');
    await closeSettings(page);
    await page.locator('#start-pair').tap();
    await page.locator('#btn-unlock-veil').tap();
    const cards = page.locator('.player-hand button');
    const second = cards.nth(1);
    await second.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
    const box = (await second.boundingBox())!;
    await second.tap({ position: { x: 10, y: 20 } });
    await page.touchscreen.tap(box.x + 6, box.y + box.height - 6);
    assert.equal(await cards.first().getAttribute('aria-pressed'), 'true');
    assert.equal(await second.getAttribute('aria-pressed'), 'true');
  });
  for (const id of ['tienlen', 'sam'] as const) {
    await t.test(`${id} cycles distinct suggestions and keeps the selection across sorting`, async t => {
      const page = await browser.newPage({ viewport: { width: 812, height: 375 }, hasTouch: true, reducedMotion: 'reduce' });
      t.after(() => page.close());
      await page.addInitScript(() => {
        localStorage.setItem('songbai52_tienlen_v1', JSON.stringify({ allowInstantWin: false, threeSpades: true }));
      });
      await enterLobby(page, url);
      await localRoom(page, id);
      if (id === 'sam') await page.getByRole('checkbox', { name: 'Sâm Lốc · Tới trắng' }).uncheck();
      await closeSettings(page);
      await page.locator('#start-pair').tap();
      await page.locator('#btn-unlock-veil').tap();
      if (id === 'sam') await page.locator('#btn-sam-declare').tap();
      const hint = page.locator('#btn-tl-hint');
      const picked = () => page.locator('.player-hand .is-selected').evaluateAll(cards =>
        cards.map(c => c.getAttribute('data-card-id')).sort().join(','));
      const seen = new Set<string>();
      for (let i = 1; i <= 3; i++) {
        await hint.tap();
        const ids = await picked();
        assert.ok(ids && !seen.has(ids));
        seen.add(ids);
        assert.ok((await hint.innerText()).includes(i + '/'));
        await page.locator('#btn-tl-sort').tap();
        assert.equal(await picked(), ids);
      }
      await page.locator('#btn-tl-play').tap();
      await page.locator('#btn-unlock-veil').waitFor();
    });
  }
  await t.test('Poker seats eight opponents and fits the board and controls on mobile', async t => {
    const page = await browser.newPage({ viewport: { width: 375, height: 740 }, reducedMotion: 'no-preference' });
    t.after(() => page.close());
    await enterLobby(page, url);
    await localRoom(page, 'poker');
    await launchBots(page, 8);
    const board = page.locator('#poker-board');
    await board.waitFor();
    await checkClockwiseSeats(page, '#table-seats-layer', '.seat-box', 8);
    assert.equal(await board.locator('.poker-slot').count(), 5);
    await page.screenshot({ path: output + '/poker-mobile.png' });
    const boxes = await page.locator('.seat-box, #poker-board, #player-cards-stage, #btn-bet-call').evaluateAll(nodes =>
      nodes.map(node => node.getBoundingClientRect().toJSON()));
    assert.equal(boxes.length, 11);
    for (const [i, box] of boxes.entries()) {
      assert.ok(box.left >= 0 && box.right <= 375 && box.top >= 0 && box.bottom <= 740);
      for (const other of boxes.slice(i + 1)) assert.ok(box.right <= other.left || other.right <= box.left ||
        box.bottom <= other.top || other.bottom <= box.top, 'Overlapping Poker controls');
    }
    await page.setViewportSize(viewport);
    await checkClockwiseSeats(page, '#table-seats-layer', '.seat-box', 8);
    await page.screenshot({ path: output + '/poker-nine.png' });
  });
  await t.test('Poker results keep names, payouts and cards readable on narrow seats', async t => {
    const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
    t.after(() => page.close());
    await enterLobby(page, url, 'demo1');
    await localRoom(page, 'poker');
    await launchBots(page, 5);
    const result = page.locator('#round-result');
    for (let turn = 0; turn < 30; turn++) {
      await page.locator('#btn-bet-call:enabled, #round-result').waitFor();
      if (await result.isVisible()) break;
      await page.locator('#btn-bet-call').click();
    }
    assert.equal(await result.locator('[data-result-seat]').count(), 6);
    for (const [width, height] of [[550, 980], [375, 740], [844, 390], [1024, 768]]) {
      await page.setViewportSize({ width, height });
      const errors = await result.evaluate(table => {
        const errors: string[] = [];
        const board = table.querySelector('[role=status]')!.getBoundingClientRect();
        const lines = (node: Element) => node.clientHeight / parseFloat(getComputedStyle(node).lineHeight);
        for (const seat of table.querySelectorAll('[data-result-seat]')) {
          const badge = seat.querySelector('.result-badge')!;
          const name = badge.querySelector('.result-name')!;
          const payout = badge.querySelector('[data-payout]')!;
          const label = badge.querySelector('.result-hand')!;
          if (lines(name) > 1.1 || lines(label) > 2.1) errors.push('wrapped text: ' + name.textContent);
          if (payout.scrollWidth > payout.clientWidth || badge.scrollWidth > badge.clientWidth + 1) errors.push('clipped score');
          const bounds = seat.getBoundingClientRect();
          if (bounds.left < board.right && bounds.right > board.left &&
              bounds.top < board.bottom && bounds.bottom > board.top) errors.push('seat overlaps community cards');
          const box = badge.getBoundingClientRect();
          if (box.top < bounds.top - 1 || box.bottom > bounds.bottom + 1) errors.push('badge outside seat');
          if (seat.querySelector('.card')!.getBoundingClientRect().height < 1) errors.push('missing cards');
        }
        return errors;
      });
      await page.screenshot({ path: `${output}/poker-result-${width}.png` });
      assert.deepEqual(errors, [], `poker at ${width}×${height}: ${errors.join(', ')}`);
    }
  });
  await t.test('Spectator host deals to ready seats in position order and can kick and readmit after a hand', async t => {
    const clients = await Promise.all([0, 1, 2].map(async i => new Client(await browser.newPage({
      viewport: i === 0 ? { width: 375, height: 800 } : viewport, reducedMotion: 'no-preference',
    }))));
    t.after(() => Promise.all(clients.map(c => c.page.close())));
    const [host, b, c] = clients;
    await Promise.all(clients.map((client, i) => client.connect(url, i)));
    const created = await create(host, 'cao', 1);
    await update([host], () => host.page.locator('#btn-stand-up').click());
    for (const [i, client] of [b, c].entries()) {
      await client.page.locator('#ws-join-code').fill(created.room.code);
      await update(clients.slice(0, i + 2), () => client.page.locator('#form-join-room button').click());
    }
    await update(clients, () => c.page.locator('[data-position="0"]').click());
    await update(clients, () => b.page.locator('[data-position="2"]').click());
    await update(clients, () => b.page.locator('#auto-ready').click());
    assert.ok(await host.page.locator('#btn-start-online').isDisabled());
    await update(clients, () => c.page.locator('#auto-ready').click());
    await update(clients, () => c.page.locator('#btn-stand-up').click());
    await c.page.locator('#btn-room-settings').waitFor({ state: 'detached' });
    assert.ok(await host.page.locator('#btn-start-online').isDisabled());
    await update(clients, () => c.page.locator('[data-position="0"]').click());
    assert.equal(await c.page.locator('#auto-ready').isChecked(), false);
    await update(clients, () => c.page.locator('#btn-ready').click());
    await host.page.screenshot({ path: output + '/room-seats.png', fullPage: true });
    const [start] = await update(clients, () => host.page.locator('#btn-start-online').click());
    assert.deepEqual(start.gameState!.players.map(p => p.id), [start.room.players[2].id, start.room.players[1].id]);
    assert.ok(start.gameState!.players.every(p => p.hand.every(card => 'hidden' in card)));
    await host.page.locator('#watch-table').waitFor();
    assert.equal(await host.page.locator('.seat-kick, #player-cards-stage').count(), 0);
    await host.page.screenshot({ path: output + '/room-watch.png', fullPage: true });
    for (const client of [b, c]) await update(clients, () => client.page.locator('#btn-cao-reveal').click());
    await host.page.locator('#round-result').waitFor();
    assert.equal(await host.page.locator('#round-result [data-card-id]').count(), 6);
    await host.page.locator('#btn-return-room').click();
    await host.page.locator('.waiting-results').waitFor();
    await host.page.locator('.waiting-results + .chat-history-toggle').waitFor();
    assert.ok(await host.page.locator('#btn-start-online').isDisabled());
    await update([host, c], () => host.page.getByRole('button', { name: 'Đuổi Bình' }).click());
    await b.page.locator('#ws-join-code').fill(created.room.code);
    const [again] = await update(clients, () => b.page.locator('#form-join-room button').click());
    const returned = again.room.players.at(-1)!;
    assert.equal(returned.position, null);
    assert.equal(returned.ready || returned.autoReady, false);
    await b.page.getByText(/Bạn đang đứng xem/).waitFor();
    assert.deepEqual(clients.flatMap(client => client.errors), []);
  });
  await t.test('Timed Phỏm: reconnect to the same private seat, then draw and discard once on expiry', async t => {
    const host = new Client(await browser.newPage({ viewport, reducedMotion: 'no-preference' }));
    const guest = new Client(await browser.newPage({ viewport: { width: 375, height: 740 }, reducedMotion: 'no-preference' }));
    t.after(() => Promise.all([host.page.close(), guest.page.close()]));
    await guest.page.addInitScript(() => {
      window.WebSocket = class extends WebSocket {
        constructor(url: string | URL, protocols?: string | string[]) {
          super(url, protocols);
          window.addEventListener('test-drop-connection', () => this.close(), { once: true });
        }
      };
    });
    await Promise.all([host.connect(url, 0), guest.connect(url, 1)]);
    const created = await create(host, 'phom');
    await guest.page.locator('#ws-join-code').fill(created.room.code);
    const clients = [host, guest];
    await update(clients, () => guest.page.locator('#form-join-room button').click());
    await seatPlayers(clients);
    const [, start] = await update(clients, () => host.page.locator('#btn-start-online').click());
    const original = start.gameState!;
    await guest.page.locator('#turn-clock').waitFor();
    assert.equal(await guest.page.locator('#player-cards-stage button[data-card-id]').count(), 0);
    await guest.page.evaluate(() => window.dispatchEvent(new Event('test-drop-connection')));
    await host.page.locator('.seat-box .player-presence[data-online="false"]').waitFor();
    await host.page.screenshot({ path: output + '/phom-afk.png' });
    await guest.page.getByText(/Đang giữ ghế/).waitFor();
    await guest.page.locator('#player-cards-stage[inert]').waitFor();
    await guest.page.locator('.player-info-strip .player-presence[data-online="true"]').waitFor({ timeout: 9000 });
    await host.page.locator('.seat-box .player-presence[data-online="true"]').waitFor();
    assert.deepEqual(guest.state!.gameState!.players[1].hand, original.players[1].hand);
    assert.equal(guest.state!.gameState!.turnEndsAt, original.turnEndsAt);
    await guest.page.locator('#player-cards-stage:not([inert])').waitFor();
    await host.page.locator('#player-cards-stage [data-card-id]').first().click();
    const [next] = await update(clients, () => host.page.locator('#btn-phom-discard').click());
    assert.equal(next.gameState!.currentTurn, 1);
    await guest.page.screenshot({ path: output + '/phom-reconnected.png' });
    await host.page.locator('.seat-box .player-presence[data-online="false"]').waitFor({ timeout: 18000 });
    const after = host.state!.gameState!;
    assert.equal(after.stockCount, original.stockCount - 1);
    assert.equal(after.players[1].discards?.length, 1);
    assert.equal(after.players[1].hand.length, 9);
    assert.equal(after.currentTurn, 0);
    assert.match(after.log, /hết giờ/);
    assert.ok(after.turnEndsAt! - next.gameState!.turnEndsAt! >= 15000);
    assert.deepEqual([...host.errors, ...guest.errors], []);
  });
  await t.test('Local two-player countdown expires inside the privacy veil without revealing a hand', async t => {
    const page = await browser.newPage({ viewport: { width: 375, height: 740 }, reducedMotion: 'no-preference' });
    t.after(() => page.close());
    await page.clock.install();
    await enterLobby(page, url);
    await localRoom(page, 'tala');
    await closeSettings(page);
    await page.locator('#start-pair').click();
    await page.locator('#btn-unlock-veil').waitFor();
    await page.clock.fastForward(16000);
    await page.locator('#privacy-veil').getByText(/Người chơi 2/).waitFor();
    assert.equal(await page.locator('#player-cards-stage').count(), 0);
    await page.locator('#btn-unlock-veil').click();
    await page.locator('#btn-phom-draw').click();
    await page.clock.fastForward(16000);
    await page.locator('#privacy-veil').getByText(/Người chơi 1/).waitFor();
    await page.locator('#btn-unlock-veil').click();
    assert.equal(await page.locator('#phom-stock-label').innerText(), 'Nọc (32 lá)');
  });
  await t.test('First review closes automatically, replay stays open without locking the next deal', async t => {
    const clients = await Promise.all([0, 1].map(async () => new Client(await browser.newPage({ viewport }))));
    t.after(() => Promise.all(clients.map(c => c.page.close())));
    const [host, guest] = clients;
    await Promise.all(clients.map((client, i) => client.connect(url, i)));
    const created = await create(host, 'cao');
    await guest.page.locator('#ws-join-code').fill(created.room.code);
    await update(clients, () => guest.page.locator('#form-join-room button').click());
    await seatPlayers(clients);
    await update(clients, () => host.page.locator('#btn-start-online').click());
    for (const c of clients) await update(clients, () => c.page.locator('#btn-cao-reveal').click());
    await guest.page.locator('#round-result').waitFor();
    await update(clients, () => guest.page.locator('#btn-replay-result').click());
    await guest.page.locator('#hand-reveal').waitFor();
    await host.page.locator('#btn-start-online:enabled').waitFor({ timeout: 11000 });
    await host.page.locator('.waiting-results').click();
    await host.page.locator('#round-result').waitFor();
    await host.page.locator('#btn-return-room').click();
    await guest.page.waitForTimeout(2200);
    assert.ok(await guest.page.locator('#round-result').isVisible());
    assert.ok(await host.page.locator('#btn-start-online').isEnabled());
    await update(clients, () => host.page.locator('#btn-start-online').click(), s => s.room.deal === 2);
    await guest.page.locator('#btn-cao-reveal').waitFor();
    assert.equal(await guest.page.locator('#round-result').count(), 0);
  });

  await t.test('Local review can be reopened and replayed past eight seconds', async t => {
    const page = await browser.newPage({ viewport: { width: 375, height: 740 } });
    t.after(() => page.close());
    await enterLobby(page, url);
    await localRoom(page, 'cao');
    await launchBots(page, 1);
    await page.locator('#btn-cao-reveal').click();
    await page.locator('#round-result').waitFor();
    await page.locator('#btn-start-online').waitFor({ timeout: 11000 });
    await page.locator('.waiting-results').click();
    await page.locator('#round-result').waitFor();
    await page.locator('#btn-replay-result').click();
    await page.locator('#hand-reveal').waitFor();
    await page.waitForTimeout(8200);
    assert.ok(await page.locator('#round-result').isVisible());
    await page.locator('#btn-return-room').click();
    assert.ok(await page.locator('#btn-start-online').isEnabled());
  });

  await t.test('Off-turn selection is private, cancellable and executes once on a valid lead', async t => {
    const clients = await Promise.all([0, 1].map(async () => new Client(await browser.newPage({ viewport, reducedMotion: 'no-preference' }))));
    t.after(() => Promise.all(clients.map(c => c.page.close())));
    const [host, guest] = clients;
    await Promise.all(clients.map((client, i) => client.connect(url, i)));
    const created = await create(host, 'sam');
    await guest.page.locator('#ws-join-code').fill(created.room.code);
    await update(clients, () => guest.page.locator('#form-join-room button').click());
    await host.page.locator('#btn-room-settings').click();
    await update(clients, () => host.page.getByRole('checkbox', { name: 'Sâm Lốc · Tới trắng' }).click());
    await closeSettings(host.page);
    await seatPlayers(clients);
    let [snap] = await update(clients, () => host.page.locator('#btn-start-online').click());
    for (let i = 0; i < 2; i++) {
      [snap] = await update(clients, () => clients[snap.gameState!.currentTurn].page.locator('#btn-sam-skip').click());
    }
    const first = snap.gameState!.currentTurn;
    const leader = clients[first];
    const follower = clients[1 - first];
    const card = follower.page.locator('#player-cards-stage [data-card-id]').last();
    const id = await card.getAttribute('data-card-id');
    await update([follower], () => card.click());
    assert.deepEqual(follower.state!.gameState!.players[1 - first].queuedCardIds, [id]);
    assert.equal(leader.state!.gameState!.players[1 - first].queuedCardIds, undefined);
    await follower.page.screenshot({ path: output + '/sam-queued.png' });
    await update([follower], () => follower.page.locator('#btn-cancel-queue').click());
    assert.equal(follower.state!.gameState!.players[1 - first].queuedCardIds, undefined);
    await update([follower], () => card.click());
    await leader.page.locator('#player-cards-stage [data-card-id]').first().click();
    const [result] = await update(clients, () => leader.page.locator('#btn-tl-play').click());
    assert.equal(result.gameState!.currentTurn, first);
    assert.equal(result.gameState!.lastCombo?.cards[0].id, id);
    assert.ok(result.gameState!.players.every(p => p.hand.length === 9));
    await leader.page.locator('.trick-previous .card').waitFor();
    await leader.page.locator('.trick-current .card').evaluate(el =>
      Promise.all(el.getAnimations().map(a => a.finished)));
    const before = await leader.page.locator('.trick-previous .card').boundingBox();
    const after = await leader.page.locator('.trick-current .card').boundingBox();
    assert.ok(before && after && before.y < after.y && before.y + before.height > after.y);
    await leader.page.setViewportSize({ width: 812, height: 375 });
    const suit = await leader.page.locator('.trick-previous .card-corner-tl .card-suit').boundingBox();
    const front = await leader.page.locator('.trick-current .card').boundingBox();
    assert.ok(suit && front && suit.y + suit.height <= front.y);
    for (const [width, height] of [[812, 375], [844, 320], [375, 812]]) {
      await leader.page.setViewportSize({ width, height });
      const visible = await leader.page.locator('.trick-current .card').evaluate(card => {
        const rank = card.querySelector('.card-rank')!.getBoundingClientRect();
        const suit = card.querySelector('.card-suit svg')!.getBoundingClientRect();
        return rank.height >= 15 && suit.height >= 17 && [rank, suit].every(rect =>
          card.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)));
      });
      assert.ok(visible, `Last play at ${width}×${height}`);
    }
  });
  await t.test('Sâm Lốc settings persist, two players can declare, sort, use hints and catch', async t => {
    const page = await browser.newPage({ viewport: { width: 375, height: 740 }, reducedMotion: 'no-preference' });
    t.after(() => page.close());
    page.setDefaultTimeout(6000);
    await enterLobby(page, url);
    await localRoom(page, 'sam');
    const option = page.getByRole('checkbox', { name: 'Sâm Lốc · Tới trắng' });
    await option.uncheck();
    await page.reload();
    await localRoom(page, 'sam');
    assert.ok(!await option.isChecked());
    await closeSettings(page);
    await page.locator('#start-pair').click();
    await page.locator('#btn-unlock-veil').click();
    await page.locator('#btn-sam-declare').waitFor();
    await page.locator('#player-cards-stage').evaluate(el =>
      Promise.all(el.getAnimations({ subtree: true }).filter(a => a.effect?.getTiming().iterations !== Infinity).map(a => a.finished)));
    await page.screenshot({ path: output + '/sam-mobile-declare.png' });
    await page.locator('#btn-sam-declare').click();
    await page.locator('#btn-tl-sort').click();
    await page.locator('#btn-tl-hint').click();
    await page.locator('#btn-tl-play').click();
    await page.locator('#btn-unlock-veil').click();
    await page.locator('#btn-tl-play').getByText(/Bắt Sâm/).filter({ visible: true }).waitFor();
    await page.locator('#table-center .card').first().evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
    await page.screenshot({ path: output + '/sam-mobile-catch.png' });
  });
  await t.test('Cát Tê supports five bots and a private two-player handoff on mobile', async t => {
    const page = await browser.newPage({ viewport: { width: 375, height: 740 }, reducedMotion: 'reduce' });
    t.after(() => page.close());
    page.setDefaultTimeout(6000);
    await enterLobby(page, url);
    await localRoom(page, 'cate');
    await launchBots(page, 5);
    await page.locator('#felt-table[data-player-count="6"] .seat-box').nth(4).waitFor();
    await page.screenshot({ path: output + '/cate-mobile-six.png' });
    await page.locator('#btn-back-lobby').click();
    await localRoom(page, 'cate');
    await closeSettings(page);
    await page.locator('#start-pair').click();
    await page.locator('#btn-unlock-veil, #btn-bar-redeal').first().waitFor();
    // A rare instant win ends a deal before there is a handoff.
    if (await page.locator('#round-result').count()) await page.locator('#btn-bar-redeal').click();
    await page.locator('#btn-unlock-veil').click();
    await page.locator('#player-cards-stage [data-card-id]').first().click();
    assert.ok(await page.locator('#btn-cate-down').isDisabled());
    await page.locator('#btn-cate-play').click();
    await page.locator('#privacy-veil').waitFor();
    assert.equal(await page.locator('#player-cards-stage').count(), 0);
    await page.locator('#btn-unlock-veil').click();
    await page.locator('#player-cards-stage [data-card-id]').first().click();
    assert.ok(await page.locator('#btn-cate-down').isEnabled());
    await page.locator('#btn-cate-down').click();
    await page.locator('#privacy-veil').waitFor();
  });
  await t.test('Phỏm fish is optional, persists locally and is visible on a mobile table', async t => {
    const page = await browser.newPage({ viewport: { width: 375, height: 740 }, reducedMotion: 'no-preference' });
    t.after(() => page.close());
    page.setDefaultTimeout(6000);
    await enterLobby(page, url);
    await localRoom(page, 'phom');
    const option = page.getByRole('checkbox', { name: 'Tính cá' });
    const progressive = page.getByRole('checkbox', { name: 'Ăn tăng dần' });
    assert.equal(await progressive.isChecked(), false);
    await progressive.check();
    assert.equal(await option.isChecked(), false);
    await option.check();
    await page.reload();
    await localRoom(page, 'phom');
    await page.locator('.phom-fish-option input:checked').waitFor();
    assert.ok(await progressive.isChecked());
    await launchBots(page, 3);
    await page.locator('#phom-fish-card').waitFor();
    assert.equal(await page.locator('#phom-stock-label').innerText(), 'Nọc (15 lá)');
    await page.screenshot({ path: output + '/phom-mobile-fish.png' });
    await page.locator('#btn-back-lobby').click();
    await localRoom(page, 'tala');
    assert.equal(await option.count(), 0);
    await launchBots(page, 3);
    await page.locator('#center-draw-stock').waitFor();
    assert.equal(await page.locator('#phom-fish-card').count(), 0);
  });
  await t.test('Tiến Lên settings persist and only the host can edit room rules', async t => {
    const host = new Client(await browser.newPage({ viewport: { width: 375, height: 740 }, reducedMotion: 'no-preference' }));
    const guest = new Client(await browser.newPage({ viewport, reducedMotion: 'no-preference' }));
    t.after(() => Promise.all([host.page.close(), guest.page.close()]));
    const page = host.page;
    await enterLobby(page, url);
    await localRoom(page, 'tienlen');
    const settings = page.getByRole('region', { name: 'Luật Tiến Lên' });
    await settings.getByLabel('Nhất ăn tất').check();
    assert.equal(await settings.getByLabel('Đếm lá').isChecked(), false);
    await settings.getByLabel('Đếm lá').check();
    await settings.getByLabel('Nhất ăn tất').uncheck();
    assert.equal(await settings.getByLabel('Đếm lá').isChecked(), false);
    await settings.getByLabel('Đếm lá').check();
    assert.ok(await settings.getByLabel('Nhất ăn tất').isChecked());
    await settings.getByLabel('Cho phép tới trắng').uncheck();
    await settings.getByLabel('Chặt đôi heo chồng').check();
    assert.equal(await settings.getByLabel('Cấm về heo').isChecked(), false);
    assert.equal(await settings.getByLabel('Bắt thúi heo').isChecked(), false);
    await settings.getByLabel('Cấm về heo').check();
    await settings.getByLabel('Tính khạp').check();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: output + '/tienlen-settings.png', fullPage: true });
    await settings.getByRole('button', { name: 'Lưu luật' }).click();
    await Promise.all([host.connect(url, 0), guest.connect(url, 1)]);
    const created = await create(host, 'tienlen');
    await guest.page.locator('#ws-join-code').fill(created.room.code);
    await update([host, guest], () => guest.page.locator('#form-join-room button').click());
    await seatPlayers([host, guest]);
    await guest.page.locator('#btn-room-settings').click();
    assert.ok(await guest.page.locator('#room-change-game').isDisabled());
    const instant = guest.page.getByLabel('Cho phép tới trắng');
    assert.ok(await instant.isDisabled());
    assert.equal(await instant.isChecked(), false);
    assert.ok(await guest.page.getByLabel('Cấm về heo').isChecked());
    assert.ok(await guest.page.getByLabel('Nhất ăn tất').isChecked());
    assert.ok(await guest.page.getByLabel('Đếm lá').isChecked());
    await page.locator('#btn-room-settings').click();
    await settings.getByLabel('Tới 3 bích').check();
    await settings.getByLabel('Thúi heo (tự khai)').check();
    await settings.getByLabel('Bắt thúi heo').check();
    assert.equal(await settings.getByLabel('Thúi heo (tự khai)').isChecked(), false);
    await settings.getByLabel('Thúi heo (tự khai)').check();
    assert.equal(await settings.getByLabel('Bắt thúi heo').isChecked(), false);
    await settings.getByLabel('Bắt thúi heo').check();
    await update([host, guest], () => settings.getByRole('button', { name: 'Lưu luật' }).click());
    await guest.page.getByRole('button', { name: 'Đóng' }).click();
    const snapshots = await update([host, guest], () => page.locator('#btn-start-online').click());
    for (const { gameState } of snapshots) {
      assert.equal(gameState?.tienLenRules?.threeSpades, true);
      assert.equal(gameState?.tienLenRules?.doublePigChop, true);
      assert.equal(gameState?.tienLenRules?.forbidLastPig, true);
      assert.equal(gameState?.tienLenRules?.countKhap, true);
      assert.equal(gameState?.tienLenRules?.payout, 'cards');
      assert.equal(gameState?.tienLenRules?.declarePigs, false);
      assert.equal(gameState?.tienLenRules?.catchPigs, true);
      assert.equal(gameState?.mustIncludeCardId, null);
    }
    const clients = [host, guest];
    for (const client of clients) assert.equal(await client.page.locator('.seat-count-badge').count(), 0);
    let game = snapshots[0].gameState!;
    for (let step = 0; game.phase !== 'gameover'; step++) {
      assert.ok(step < 90);
      const actor = clients[game.currentTurn];
      const own = actor.state!.gameState!;
      let button = '#btn-tl-skip';
      if (game.phase === 'playing') {
        const me = own.players[game.currentTurn];
        assert.ok(isViewer(me));
        const plays = findValidTienLenPlays(me.hand, game.lastCombo ?? null, null, game.tienLenRules);
        if (plays.length) await actor.page.locator('#btn-tl-hint').click();
        button = plays.length ? '#btn-tl-play' : '#btn-tl-pass';
      } else if (game.phase === 'catching') {
        await actor.page.locator('#turn-clock').waitFor();
        assert.equal(await actor.page.locator('#round-result, dialog[open]').count(), 0);
        assert.ok(game.turnEndsAt && game.turnEndsAt > Date.now());
        await actor.page.locator('[data-pig]').first().click();
        button = '[data-catch]';
      }
      const [next] = await update(clients, () => actor.page.locator(button).click());
      game = next.gameState!;
    }
    assert.equal(game.results!.reduce((sum, r) => sum + r.delta, 0), 0);
    assert.ok(game.settlements?.some(s => /Bắt thúi heo|Đền bắt sai|Cóng ×3/.test(s)));
    await page.getByRole('region', { name: 'Kết quả ván Tiến Lên' }).waitFor();
    assert.deepEqual([...host.errors, ...guest.errors], []);
  });
  await t.test('Motion follows system changes without an automatic prompt', async t => {
    const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
    t.after(() => page.close());
    await enterLobby(page, url);
    const logo = page.locator('.brand-blossom');
    const petal = page.locator('.tet-petal').first();
    const checkReduced = async () => {
      await petal.waitFor({ state: 'detached' });
      assert.equal(await logo.evaluate(el => el.getAnimations().length), 0);
    };
    const prompt = page.getByRole('dialog');
    await page.locator('.ws-dot.is-online').waitFor();
    assert.equal(await prompt.count(), 0);
    await checkReduced();
    await page.reload();
    await page.getByRole('button', { name: 'Cài đặt hiệu ứng' }).click();
    await page.getByRole('button', { name: 'Xong' }).click();
    await checkReduced();

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await petal.waitFor({ state: 'attached' });
    assert.equal(await logo.evaluate(el => getComputedStyle(el).animationDuration), '42s');
    const endTransform = await petal.evaluate(el => {
      const effect = el.getAnimations()[0]?.effect;
      return effect instanceof KeyframeEffect ? effect.getKeyframes().at(-1)?.transform : undefined;
    });
    assert.match(String(endTransform), /rotate\(80deg\)/);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await checkReduced();
    assert.equal(await prompt.count(), 0);
  });

  await t.test('Game motion can override the system, persist and reset on mobile', async t => {
    const page = await browser.newPage({ viewport: { width: 375, height: 740 }, reducedMotion: 'reduce' });
    t.after(() => page.close());
    await enterLobby(page, url);
    const petal = page.locator('.tet-petal').first();
    const settings = page.getByRole('button', { name: 'Cài đặt hiệu ứng' });
    const mode = page.getByRole('combobox', { name: 'Chế độ chuyển động' });
    await settings.click();
    await mode.selectOption('full');
    await page.getByRole('button', { name: 'Xong' }).click();
    await petal.waitFor({ state: 'attached' });
    await page.reload();
    await petal.waitFor({ state: 'attached' });
    assert.equal(await page.getByRole('dialog').count(), 0);
    assert.equal(await page.locator('.brand-blossom').evaluate(el => el.getAnimations().length), 1);
    await settings.click();
    assert.equal(await mode.inputValue(), 'full');
    await mode.selectOption('system');
    await petal.waitFor({ state: 'detached' });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await petal.waitFor({ state: 'attached' });
    await mode.selectOption('reduce');
    await petal.waitFor({ state: 'detached' });
    await page.keyboard.press('Escape');
    await page.reload();
    await settings.click();
    assert.equal(await mode.inputValue(), 'reduce');
    assert.equal(await petal.count(), 0);
  });

  for (const game of GAME_LIST) {
    if (process.env.ARENA_GAMES && !process.env.ARENA_GAMES.split(',').includes(game.id)) continue;
    for (let n = 2; n <= game.maxPlayers; n++) {
      if (process.env.ARENA_SEATS && n !== Number(process.env.ARENA_SEATS)) continue;
      await t.test(`${game.id} × ${n}`, () => runRoom(browser, url, game.id, n));
    }
  }
});

function checkViews(states: Snapshot[], count: number) {
  const first = states[0].gameState!;
  const ids: string[] = [];
  for (const [i, snapshot] of states.entries()) {
    const game = snapshot.gameState!;
    assert.equal(game.players.length, count);
    assert.equal(game.phase, first.phase);
    assert.equal(game.currentTurn, first.currentTurn);
    assert.deepEqual(game.results, first.results);
    assert.deepEqual(game.fishCard, first.fishCard);
    assert.deepEqual(game.settlements, first.settlements);
    assert.ok(!('stock' in game) && !('deck' in game));
    if (game.gameId === 'sam') {
      assert.ok(!('samLiable' in game) && !('playedCards' in game));
      assert.equal(game.samCaller, first.samCaller);
    }
    for (const play of game.cateTricks?.flat() ?? []) {
      if (play.down && play.seat !== i && game.phase !== 'gameover') assert.deepEqual(play.card, { hidden: true });
      else assert.ok(!('hidden' in play.card));
    }
    for (const [j, player] of game.players.entries()) {
      assert.equal(player.id, snapshot.room.players[j].id);
      if (game.phase !== 'gameover' && i !== j && game.gameId === 'xidach') {
        assert.doesNotMatch(player.statusText, /điểm|Xì Bàng|Xì Dách|Ngũ Linh|Quắc/);
      }
      for (const [k, card] of player.hand.entries()) {
        const showAtEnd = !['poker', 'to', 'lieng'].includes(game.gameId) ||
          (!player.folded && game.players.filter(p => !p.folded).length > 1);
        const visible = i === j || (game.phase === 'gameover' && showAtEnd) ||
          (game.gameId === 'to' && k > 0) || (game.gameId === 'cao' && !!player.revealed?.[k]);
        assert.equal('hidden' in card, !visible);
        if (!visible) assert.deepEqual(card, { hidden: true });
        if (i === j && !('hidden' in card)) ids.push(card.id);
      }
    }
  }
  assert.equal(new Set(ids).size, ids.length, 'Duplicate card in play');
}

async function selectMove(page: Page, game: OnlineState, seat: number, events: string[]) {
  const me = game.players[seat];
  assert.ok(isViewer(me));
  const card = (id: string) => page.locator(`#player-cards-stage [data-card-id="${id}"]`);
  switch (game.gameId) {
    case 'sam': {
      if (game.phase === 'declaring') {
        return game.players.length === 3 && events.length === 1 ? '#btn-sam-declare' : '#btn-sam-skip';
      }
      const play = suggestSam(game, me);
      if (!play) return '#btn-tl-pass';
      await page.locator('#btn-tl-hint').click();
      assert.equal(await page.locator('#player-cards-stage .is-selected').count(), play.length);
      return '#btn-tl-play';
    }
    case 'tienlen': {
      const plays = findValidTienLenPlays(me.hand, game.lastCombo ?? null, game.mustIncludeCardId, game.tienLenRules);
      if (!plays.length) return '#btn-tl-pass';
      if (!events.length) {
        await page.locator('#btn-tl-hint').click();
      } else {
        const best = plays.sort((a, b) => b.length - a.length || a.highVal - b.highVal)[0];
        for (const c of best.cards) await card(c.id).click();
      }
      return '#btn-tl-play';
    }
    case 'cate': {
      const trick = game.cateTricks!.at(-1)!;
      const legal = me.hand.find(c => canPlayCate(trick, c));
      await card((legal ?? me.hand[0]).id).click();
      return legal ? '#btn-cate-play' : '#btn-cate-down';
    }
    case 'phom': case 'tala': {
      if (game.turnStep === 'send') return '[data-send-card] >> nth=0';
      const eaten = activeEaten(me);
      if (game.turnStep === 'draw_or_eat') {
        return canEatForPhom(me.hand, game.lastDiscard?.card ?? null, eaten) ? '#btn-phom-eat' : '#btn-phom-draw';
      }
      const choice = me.hand.find(c => !eaten.some(e => e.id === c.id) &&
        canCoverPhomEaten(me.hand.filter(x => x.id !== c.id), eaten));
      assert.ok(choice);
      await card(choice.id).click();
      return '#btn-phom-discard';
    }
    case 'binh': {
      if (!events.length) {
        await page.locator('[data-binh-idx="0"]').click();
        return '[data-binh-idx="1"]';
      }
      return events.at(-1) === `${seat + 1} #btn-binh-auto` ? '#btn-binh-submit' : '#btn-binh-auto';
    }
    case 'cao': return !events.length ? '#player-cards-stage [data-cao-flip="0"]' : '#btn-cao-reveal';
    case 'lieng':
    case 'poker':
    case 'to':
      if (!events.length) return '#btn-bet-raise';
      if (events.length === 1 && game.players.length >= 4) return '#btn-bet-fold';
      if (game.gameId === 'lieng' && events.length === 2) return '#btn-bet-allin';
      return '#btn-bet-call';
    case 'xidach': return selectXiDachActions(me, true).canStand ? '#btn-xd-stand' : '#btn-xd-hit';
  }
}
