// Run after npm run build with node --experimental-strip-types --env-file-if-exists=.env.qa tests/record-duel.mjs
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as pause } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { enterLobby } from './welcome.ts';
import { findValidTienLenPlays } from '../src/game/engines.ts';

const out = 'build/playwright/duel';
await mkdir(out, { recursive: true });
process.env.PORT = '0';
process.env.HOST = '127.0.0.1';
const { server } = await import('../server.ts');
if (!server.listening) await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;
const viewport = { width: 540, height: 960 };
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
const names = ['An', 'Bình'];
const start = Date.now();
const clients = [], events = [], errors = [];
const mark = (event, detail = '') => {
  const seconds = +((Date.now() - start) / 1000).toFixed(3);
  console.log(seconds, event, detail);
  events.push({ seconds, event, detail });
};

async function open(name, index) {
  const context = await browser.newContext({
    viewport, hasTouch: true, reducedMotion: 'no-preference', locale: 'vi-VN',
    recordVideo: { dir: out, size: viewport },
  });
  const page = await context.newPage();
  const client = { name, page, context, video: page.video(), version: 0, reactions: [] };
  clients[index] = client;
  page.setDefaultTimeout(5500);
  page.on('pageerror', e => errors.push(e.message));
  page.on('websocket', ws => ws.on('framereceived', ({ payload }) => {
    const msg = JSON.parse(String(payload));
    if (msg.type === 'room:state') {
      client.state = msg;
      client.version++;
    }
    if (msg.type === 'room:reaction') client.reactions.push(msg);
    if (msg.type === 'error') errors.push(msg.error);
  }));
  // Record only game audio from the first perspective and make touch points visible.
  await page.addInitScript(captureAudio => {
    document.addEventListener('pointerdown', e => {
      const dot = document.createElement('div');
      dot.style.cssText = 'position:fixed;pointer-events:none;z-index:999999;width:32px;height:32px;border-radius:50%;border:3px solid #ffec96;background:#ffdb803b;left:' + (e.clientX - 16) + 'px;top:' + (e.clientY - 16) + 'px';
      (document.querySelector('dialog[open]') || document.body).appendChild(dot);
      dot.animate([{ transform:'scale(.5)' }, { transform:'scale(1.5)', opacity:0 }], 390).onfinish = () => dot.remove();
    }, true);
    if (!captureAudio) return;
    const connect = AudioNode.prototype.connect;
    let stream;
    AudioNode.prototype.connect = function (...args) {
      if (args[0] === this.context.destination) {
        if (!stream) {
          stream = this.context.createMediaStreamDestination();
          const rec = new MediaRecorder(stream.stream, { mimeType:'audio/webm;codecs=opus' });
          const chunks = [];
          rec.ondataavailable = e => chunks.push(e.data);
          window.finishAudio = () => new Promise(resolve => {
            rec.onstop = () => {
              const reader = new FileReader();
              reader.onload = () => resolve({ start: window.audioStart, data: reader.result.split(',')[1] });
              reader.readAsDataURL(new Blob(chunks));
            };
            rec.stop();
          });
          window.audioStart = Date.now();
          rec.start();
        }
        connect.call(this, stream);
      }
      return connect.apply(this, args);
    };
  }, index === 0);
  await enterLobby(page, url, name);
  await page.locator('.ws-dot.is-online').waitFor();
  await page.locator('#ws-name').fill(name);
  await page.locator('#ws-name').blur();
  await page.evaluate(() => document.fonts.ready);
}

async function both(fn) {
  await Promise.all(clients.map(({page}, i) => fn(page, i)));
}

async function change(fn) {
  const before = clients.map(c => c.version);
  await fn();
  for (let n = 0; n < 250; n++) {
    assert.deepEqual(errors, []);
    if (clients.every((c,i) => c.version > before[i])) return;
    await pause(20);
  }
  throw Error('Both browsers did not receive the update');
}

async function chat(i, phrase) {
  const { page, name } = clients[i];
  await page.getByRole('button', { name: 'Chat nhanh' }).tap();
  await pause(680);
  await change(() => page.locator('.quick-phrases').getByText(phrase, { exact:true }).tap());
  const sender = clients[i].state.room.players[i].id;
  await both(async p => {
    const bubble = p.locator('.chat-bubble').filter({ hasText:phrase });
    await bubble.waitFor();
    assert.equal(await bubble.getAttribute('data-sender'), sender);
    assert.equal(await bubble.getAttribute('data-floating'), 'false');
  });
  mark('chat', name + ' · ' + phrase);
  await pause(1000);
}

async function throwSlipper(i) {
  const { page, name } = clients[i];
  await page.locator('.seat-box').tap();
  await page.locator('[data-seat-react=slipper]').waitFor();
  await pause(880);
  const flight = both(p => p.locator('.fx-projectile.is-bonk').filter({ hasText:'🩴' }).waitFor());
  await Promise.all([flight, page.locator('[data-seat-react=slipper]').tap()]);
  mark('slipper', name + ' → ' + names[1-i]);
  await both(p => p.locator('.fx-impact-tag').filter({hasText:'CHÁT!'}).waitFor());
  for(const c of clients) {
    const hit = c.reactions.at(-1);
    assert.equal(hit.reactionId, 'slipper');
    assert.equal(hit.fromId, c.state.room.players[i].id);
    assert.equal(hit.targetId, c.state.room.players[1-i].id);
  }
  await pause(1350);
  await both(p => p.locator('.fx-impact-tag').waitFor({ state: 'detached' }));
}

try {
  await Promise.all(names.map(open));
  const [a,b] = clients.map(c => c.page);
  mark('lobby');
  await pause(1100);
  await a.locator('#open-table').tap();
  const code = await a.locator('#btn-copy-room .room-code').innerText();
  await b.locator('.spring-table').filter({ hasText:code }).waitFor();
  assert.equal(clients[0].state.room.players[0].position, 0);
  await pause(1100);
  await change(() => b.locator('.spring-table').filter({ hasText:code }).tap());
  assert.equal(clients[1].state.room.players[1].position, null);
  mark('spectator',code);
  await pause(1200);
  await change(() => b.locator('[data-position="2"]').tap());
  await pause(750);
  await change(() => b.locator('#btn-ready').tap());
  await pause(650);
  await pause(1100);
  const table = await a.locator('#felt-table').elementHandle();
  await change(() => a.locator('#btn-start-online').tap());
  await both(p => p.locator('#player-cards-stage').waitFor());
  assert.ok(await table.evaluate(el => el === document.getElementById('felt-table')));
  mark('dealt');
  await pause(1450);
  await chat(1,'Nhẹ tay, người nhà cả!');
  let moves = 0;
  const played = [0,0];
  while (clients[0].state.gameState.phase !== 'gameover') {
    assert.ok(moves < 80);
    const i = clients[0].state.gameState.currentTurn;
    const { page, state, name } = clients[i];
    const game = state.gameState;
    assert.equal(game.currentTurn, i);
    assert.ok(game.players[1-i].hand.every(c => c.hidden));
    if (moves === 1) await chat(0,'Thần tài gõ cửa!');
    if (moves === 2) await throwSlipper(0);
    if (moves === 4) await throwSlipper(1);
    const hand = game.players[i].hand;
    const plays = findValidTienLenPlays(hand, game.lastCombo ?? null, game.mustIncludeCardId, game.tienLenRules);
    const best = plays.sort((a,b) => b.length - a.length || a.highVal - b.highVal)[0];
    await pause(500);
    if (best) {
      for (const card of best.cards) {
        await page.locator('#player-cards-stage [data-card-id="' + card.id + '"]').tap();
        await pause(110);
      }
      assert.equal(await page.locator('#player-cards-stage .is-selected').count(), best.cards.length);
      await pause(340);
      await change(() => page.locator('#btn-tl-play').tap());
      played[i]++;
    } else {
      await pause(320);
      await change(() => page.locator('#btn-tl-pass').tap());
    }
    mark('move', name + ' · ' + clients[0].state.gameState.log);
    moves++;
    await pause(410);
  }
  assert.ok(played.every(n => n > 0));
  await both(p => p.locator('#modal-play-again').waitFor());
  const results = clients[0].state.gameState.results;
  assert.equal(results.length, 2);
  assert.equal(results[0].delta + results[1].delta, 0);
  for(const c of clients) assert.equal(c.reactions.length,2);
  mark('results',results.map(r => r.name + ' ' + r.delta).join(' · '));
  await pause(3500);
  await both(p => p.locator('#modal-play-again').tap());
  await a.locator('#btn-start-online').waitFor();
  await b.locator('#btn-ready').waitFor();
  assert.ok(await table.evaluate(el => el === document.getElementById('felt-table')));
  await pause(620);
  await both(p => p.locator('.chat-history-toggle').tap());
  await both(async p => {
    const log = p.getByRole('log');
    await log.getByText('Thần tài gõ cửa!').waitFor();
    await log.getByText('Nhẹ tay, người nhà cả!').waitFor();
  });
  mark('chat-history');
  await pause(1700);
  await both(p => p.keyboard.press('Escape'));
  await pause(650);
  await b.locator('#btn-leave-room').tap();
  await b.locator('#open-table').waitFor();
  await pause(880);
  await a.locator('#btn-leave-room').tap();
  await both(async p => {
    await p.locator('#lobby-view').waitFor();
    await p.locator('.spring-table').filter({ hasText:code }).waitFor({state:'detached'});
  });
  mark('both-in-lobby');
  await pause(1900);
  assert.deepEqual(errors,[]);
  const audio = await a.evaluate(() => window.finishAudio?.());
  if(audio) await writeFile(out + '/audio.webm',Buffer.from(audio.data,'base64'));
  await writeFile(out + '/report.json',JSON.stringify({code, moves, played, events, audioStart:audio?.start - start, end:Date.now()-start},null,2));
} catch(e) {
  console.error(errors);
  await Promise.allSettled(clients.map((c,i) => c.page.screenshot({path:out+'/error-'+i+'.png'})));
  throw e;
} finally {
  await Promise.all(clients.map(c=>c.context.close()));
  await Promise.all(clients.map(async (c,i)=> {
    await c.video.saveAs(out+'/'+i+'.webm');
    await c.video.delete();
  }));
  await browser.close();
  server.close();
}
