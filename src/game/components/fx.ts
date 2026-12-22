/**
 * Shared visual FX, Tết blossoms, fireworks, audio dispatcher, and toast notifications.
 */

import type { TableState } from '../gameTypes';
import type { TableSession } from '../table/TableSession';
import type { RealtimeClient } from '../network';
import { audio } from '../audio.ts';
import { BLOSSOM_PETAL_SVG } from './icons.ts';
import { REACTION_MAP } from './constants.ts';
import { formatChips } from './utils.ts';

interface FxElements {
  rootEl: HTMLElement;
  petalsLayerEl: HTMLElement | null;
  fxLayerEl: HTMLElement | null;
  toastLayerEl: HTMLElement | null;
}

let rootEl: HTMLElement | null = null;
let petalsLayerEl: HTMLElement | null = null;
let fxLayerEl: HTMLElement | null = null;
let toastLayerEl: HTMLElement | null = null;

export function initFx(elements: FxElements) {
  rootEl = elements.rootEl;
  petalsLayerEl = elements.petalsLayerEl;
  fxLayerEl = elements.fxLayerEl;
  toastLayerEl = elements.toastLayerEl;
}

export function playSound(name: string, arg?: boolean | string) {
  switch (name) {
    case 'deal': audio.playDeal(); break;
    case 'select': audio.playCardSelect(arg !== false); break;
    case 'play': audio.playCardPlay(); break;
    case 'flip': audio.playFlip(); break;
    case 'chip': audio.playChip(); break;
    case 'pass': audio.playPass(); break;
    case 'bomb': audio.playBomb(); break;
    case 'turn': audio.playTurn(); break;
    case 'win': audio.playWin(); break;
    case 'lose': audio.playLose(); break;
    case 'error': audio.playError(); break;
    case 'reaction': if (typeof arg === 'string') audio.playReaction(arg); break;
    default: break;
  }
}

export function fxCallout(text: string, tone = 'gold') {
  if (!fxLayerEl) return;
  const el = document.createElement('div');
  el.className = `combo-callout ${tone === 'win' ? 'is-win' : tone === 'danger' ? 'is-danger' : ''}`;
  el.textContent = text;
  fxLayerEl.appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

export function fxShake() {
  const table = rootEl?.querySelector<HTMLElement>('.felt-table');
  if (!table) return;
  table.classList.remove('is-shaking');
  void table.offsetWidth;
  table.classList.add('is-shaking');
  setTimeout(() => table.classList.remove('is-shaking'), 450);
}

export function fxChipFloat(amount: number, anchorEl: Element | null = null) {
  if (!fxLayerEl || !amount) return;
  const el = document.createElement('div');
  el.className = `chip-floater ${amount > 0 ? 'is-plus' : 'is-minus'}`;
  el.textContent = `${amount > 0 ? '+' : ''}${formatChips(amount)}`;
  let x = window.innerWidth / 2;
  let y = window.innerHeight * 0.48;
  if (anchorEl) {
    const r = anchorEl.getBoundingClientRect();
    x = r.left + r.width / 2;
    y = r.top;
  }
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  fxLayerEl.appendChild(el);
  setTimeout(() => el.remove(), 1150);
}

export function fxEmote(emoji: string, anchorEl: Element | null = null) {
  if (!fxLayerEl) return;
  const el = document.createElement('div');
  el.className = 'emote-floater';
  el.textContent = emoji;
  let x = window.innerWidth / 2;
  let y = window.innerHeight * 0.72;
  if (anchorEl) {
    const r = anchorEl.getBoundingClientRect();
    x = r.left + r.width / 2;
    y = r.top;
  }
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  fxLayerEl.appendChild(el);
  setTimeout(() => el.remove(), 1450);
}

const TOMATO_SPLAT_SVG = `<svg viewBox="0 0 80 80" aria-hidden="true">
  <path d="M40 12c6 0 8 10 15 9 8-1 14 7 9 14-4 6 6 12 3 19-3 8-13 5-17 11-4 6-12 7-17 1-5-6-15-1-17-9-2-8 7-12 2-19-5-7 3-17 11-14 7 2 5-12 11-12z" fill="#dc2626" opacity="0.92"/>
  <circle cx="24" cy="20" r="3.5" fill="#ef4444"/>
  <circle cx="62" cy="54" r="3" fill="#dc2626"/>
  <circle cx="15" cy="56" r="2.6" fill="#b91c1c"/>
  <ellipse cx="35" cy="30" rx="6" ry="3.5" fill="#fca5a5" opacity="0.45" transform="rotate(-24 35 30)"/>
</svg>`;

function spawnReactionImpact(item: typeof REACTION_MAP[string], x: number, y: number) {
  if (!fxLayerEl) return;

  if (item.kind === 'splat') {
    const splat = document.createElement('div');
    splat.className = 'fx-splat-decal';
    splat.innerHTML = TOMATO_SPLAT_SVG;
    splat.style.left = `${x}px`;
    splat.style.top = `${y}px`;
    fxLayerEl.appendChild(splat);
    setTimeout(() => splat.remove(), 1500);
  }

  if (item.kind === 'boom') {
    const burst = document.createElement('div');
    burst.className = 'firework-burst is-mini';
    burst.style.left = `${x}px`;
    burst.style.top = `${y}px`;
    for (let i = 0; i < 12; i++) {
      const sp = document.createElement('span');
      sp.className = 'firework-spark';
      sp.style.background = i % 2 === 0 ? '#fde047' : '#ef4444';
      sp.style.setProperty('--ang', `${(i / 12) * 360}deg`);
      sp.style.setProperty('--dist', `${36 + (i % 3) * 14}px`);
      burst.appendChild(sp);
    }
    fxLayerEl.appendChild(burst);
    setTimeout(() => burst.remove(), 950);
  }

  if (item.kind === 'lixi' || item.kind === 'petal' || item.kind === 'heart' || item.kind === 'cheer' || item.kind === 'bonk') {
    const glyphs = item.kind === 'lixi'
      ? ['🪙', '✨', '💰', '🧧', '✨']
      : item.kind === 'petal'
        ? ['🌼', '🌸', '✨', '🌼', '✨']
        : item.kind === 'heart'
          ? ['💖', '💕', '✨', '❤️', '💗']
          : item.kind === 'cheer'
            ? ['✨', '🫧', '💛', '✨', '🍺']
            : ['💫', '✨', '💥'];
    const count = item.kind === 'bonk' ? 5 : 8;
    for (let i = 0; i < count; i++) {
      const p = document.createElement('span');
      p.className = 'fx-impact-particle';
      p.textContent = glyphs[i % glyphs.length];
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const dist = 34 + Math.random() * 34;
      p.style.left = `${x}px`;
      p.style.top = `${y}px`;
      p.style.setProperty('--tx', `${Math.cos(ang) * dist}px`);
      p.style.setProperty('--ty', `${Math.sin(ang) * dist - 14}px`);
      fxLayerEl.appendChild(p);
      setTimeout(() => p.remove(), 820);
    }
  }

  const ring = document.createElement('div');
  ring.className = `fx-impact-ring is-${item.tone}`;
  ring.style.left = `${x}px`;
  ring.style.top = `${y}px`;
  fxLayerEl.appendChild(ring);
  setTimeout(() => ring.remove(), 580);

  const tag = document.createElement('div');
  tag.className = `fx-impact-tag is-${item.tone}`;
  tag.textContent = item.hitText;
  tag.style.left = `${x}px`;
  tag.style.top = `${y - 26}px`;
  fxLayerEl.appendChild(tag);
  setTimeout(() => tag.remove(), 1100);
}

export function fxThrowReaction(reactionId: string, fromEl: Element | null = null, toEl: Element | null = null) {
  if (!fxLayerEl) return;
  const item = REACTION_MAP[reactionId];
  if (!item) {
    fxEmote(reactionId, toEl || fromEl);
    playSound('select', true);
    return;
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const fr = fromEl ? fromEl.getBoundingClientRect() : null;
  const tr = toEl ? toEl.getBoundingClientRect() : null;
  const sx = fr ? fr.left + fr.width / 2 : vw * 0.5;
  const sy = fr ? fr.top + fr.height / 2 : vh * 0.78;
  const ex = tr ? tr.left + tr.width / 2 : vw * 0.5;
  const ey = tr ? tr.top + tr.height / 2 : vh * 0.24;

  const dist = Math.hypot(ex - sx, ey - sy);
  const arcLift = Math.min(130, Math.max(46, dist * 0.28));
  const mx = (sx + ex) / 2;
  const my = Math.min(sy, ey) - arcLift;

  const proj = document.createElement('div');
  proj.className = `fx-projectile is-${item.kind}`;
  proj.textContent = item.icon;
  proj.style.left = `${sx}px`;
  proj.style.top = `${sy}px`;
  fxLayerEl.appendChild(proj);

  const spin = item.kind === 'slipper' ? 720 : item.kind === 'ball' ? 540 : item.kind === 'tomato' ? 320 : item.kind === 'firecracker' ? 240 : 22;
  const dur = Math.min(640, Math.max(420, Math.round(320 + dist * 0.42)));

  const onArrive = () => {
    proj.remove();
    playSound('reaction', reactionId);
    spawnReactionImpact(item, ex, ey);
    if (item.kind === 'boom') fxShake();
    if (toEl) {
      const cls = item.tone === 'lucky' ? 'is-blessed-glow' : 'is-hit-wobble';
      toEl.classList.remove('is-hit-wobble', 'is-blessed-glow');
      toEl.getBoundingClientRect();
      toEl.classList.add(cls);
      setTimeout(() => toEl.classList.remove(cls), 750);
    }
  };

  if (typeof proj.animate === 'function' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    const anim = proj.animate([
      { transform: 'translate(-50%, -50%) translate(0px, 0px) scale(0.75) rotate(0deg)', opacity: 1 },
      { transform: `translate(-50%, -50%) translate(${mx - sx}px, ${my - sy}px) scale(1.22) rotate(${spin * 0.5}deg)`, opacity: 1, offset: 0.48 },
      { transform: `translate(-50%, -50%) translate(${ex - sx}px, ${ey - sy}px) scale(1.05) rotate(${spin}deg)`, opacity: 1 },
    ], {
      duration: dur,
      easing: 'cubic-bezier(0.22, 0.72, 0.32, 1)',
      fill: 'forwards',
    });
    anim.onfinish = onArrive;
  } else {
    setTimeout(onArrive, 120);
  }
}

export function initTetPetals() {
  if (!petalsLayerEl || petalsLayerEl.childElementCount > 0) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const count = 14;
  for (let i = 0; i < count; i++) {
    const p = document.createElement('span');
    const isPeach = i % 3 === 1;
    p.className = `tet-petal ${isPeach ? 'is-dao' : 'is-mai'}`;
    p.innerHTML = BLOSSOM_PETAL_SVG(isPeach);
    p.style.left = `${(i * 7.4 + Math.random() * 4) % 97}%`;
    p.style.setProperty('--size', `${14 + (i % 4) * 5}px`);
    p.style.setProperty('--drift', `${(i % 2 === 0 ? 1 : -1) * (28 + (i % 5) * 16)}px`);
    p.style.setProperty('--fall-dur', `${10 + (i % 5) * 2.4}s`);
    p.style.setProperty('--delay', `${-i * 1.05}s`);
    petalsLayerEl.appendChild(p);
  }
}

export function fxFireworks() {
  if (!fxLayerEl) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const bursts = [
    { x: 26, y: 26, delay: 0, color: '#fde047' },
    { x: 74, y: 24, delay: 220, color: '#fb7185' },
    { x: 50, y: 18, delay: 440, color: '#facc15' },
  ];
  bursts.forEach(({ x, y, delay, color }) => {
    setTimeout(() => {
      const origin = document.createElement('div');
      origin.className = 'firework-burst';
      origin.style.left = `${x}%`;
      origin.style.top = `${y}%`;
      const sparks = 14;
      for (let i = 0; i < sparks; i++) {
        const sp = document.createElement('span');
        sp.className = 'firework-spark';
        const angle = (i / sparks) * 360;
        sp.style.background = i % 3 === 0 ? '#fef9c3' : color;
        sp.style.setProperty('--ang', `${angle}deg`);
        sp.style.setProperty('--dist', `${46 + (i % 3) * 18}px`);
        origin.appendChild(sp);
      }
      fxLayerEl?.appendChild(origin);
      setTimeout(() => origin.remove(), 1100);
    }, delay);
  });
}

export function fxConfetti() {
  if (!fxLayerEl) return;
  const colors = ['#facc15', '#dc2626', '#f59e0b', '#fb7185', '#fef08a', '#b91c1c'];
  for (let i = 0; i < 42; i++) {
    const piece = document.createElement('span');
    const isBlossom = i % 5 === 0;
    const isLixi = i % 6 === 1;
    piece.className = `confetti-piece ${isBlossom ? 'is-blossom' : isLixi ? 'is-lixi' : ''}`;
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = isLixi ? '#c81e1e' : colors[i % colors.length];
    piece.style.setProperty('--dx', `${(Math.random() - 0.5) * 210}px`);
    piece.style.setProperty('--rot', `${(Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 540)}deg`);
    piece.style.setProperty('--dur', `${1.8 + Math.random() * 1.2}s`);
    piece.style.setProperty('--delay', `${Math.random() * 380}ms`);
    fxLayerEl.appendChild(piece);
    setTimeout(() => piece.remove(), 3400);
  }
}

export function triggerSpecialEffects(gs: TableState, appState: TableSession, realtime: RealtimeClient) {
  if (!gs) return;
  if (gs.bombEvent && gs.bombEvent !== appState.lastBombKey) {
    appState.lastBombKey = gs.bombEvent;
    fxShake();
    fxFireworks();
    fxCallout(gs.bombEvent, 'danger');
  }
  if (gs.phase === 'gameover' && gs.results?.length) {
    const viewerId = appState.isOnlineGame
      ? realtime.playerId
      : (appState.mode === 'local2' ? gs.players[appState.activeLocalSeat]?.id : 'human');
    const me = gs.results.find((r) => r.playerId === viewerId);
    if (me && me.delta > 0) {
      fxFireworks();
      fxConfetti();
      fxCallout(`${me.handLabel} · +${formatChips(me.delta)}`, 'win');
    } else if (me && /Quắc|Binh lủng/i.test(me.handLabel)) {
      fxShake();
      fxCallout(me.handLabel, 'danger');
    }
  }
}

export function toast(text: string, isError = false) {
  if (!toastLayerEl) return;
  const el = document.createElement('div');
  el.className = `toast-item ${isError ? 'is-error' : ''}`;
  el.textContent = text;
  toastLayerEl.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 220ms ease';
    setTimeout(() => el.remove(), 240);
  }, 2600);
}
