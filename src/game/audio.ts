/**
 * Synthesized Web Audio API sound effects for Tết Tụ Tập.
 * Gentle, tactile sounds with mute persistence in localStorage.
 */

import { TableAudio } from './tableAudio.ts';

const STORAGE_KEY = 'songbai52_muted';

export class CardAudio {
  readonly table = new TableAudio();
  private active = false;
  private listeners?: AbortController;
  private atTable = false;
  private ctx: AudioContext | null = null;
  muted: boolean;

  constructor() {
    try {
      this.muted = localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  // The envelope, login and lobby share one continuous track. A tap can
  // resume the context when autoplay is blocked, including on iOS.
  attach() {
    this.active = true;
    this.listeners = new AbortController();
    const { signal } = this.listeners;
    for (const event of ['click', 'keydown', 'touchend']) {
      document.addEventListener(event, () => this.ensureCtx(), { signal, passive: true });
    }
    document.addEventListener('visibilitychange', () => this.syncMusic(), { signal });
    this.syncMusic();
    return () => this.detach();
  }

  detach() {
    this.listeners?.abort();
    this.active = false;
    this.atTable = false;
    this.table.sync(null, false);
  }

  private ensureCtx() {
    if (!this.active || this.muted || document.hidden) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AC = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx && (this.ctx.state === 'suspended' || String(this.ctx.state) === 'interrupted')) {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setAtTable(active: boolean) {
    if (active === this.atTable) return;
    this.atTable = active;
    this.syncMusic();
  }

  private syncMusic() {
    this.table.sync(this.ensureCtx(), this.atTable);
  }

  setMuted(muted: boolean) {
    this.muted = Boolean(muted);
    this.syncMusic();
    try {
      localStorage.setItem(STORAGE_KEY, this.muted ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  noiseBurst(duration = 0.06, freq = 1400, gainAmt = 0.08, delay = 0) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainAmt, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration);
  }

  tone(
    freq: number,
    duration = 0.14,
    type: OscillatorType = 'triangle',
    gainAmt = 0.09,
    delay = 0,
    freqEnd: number | null = null,
  ) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainAmt, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playDeal() {
    for (let i = 0; i < 4; i++) {
      this.noiseBurst(0.045, 1600 + i * 160, 0.055, i * 0.045);
    }
  }

  playCardSelect(lifting = true) {
    this.noiseBurst(0.022, lifting ? 2400 : 1850, 0.042);
    this.tone(lifting ? 560 : 410, 0.045, 'sine', 0.032, 0, lifting ? 700 : 320);
  }

  playCardPlay() {
    this.noiseBurst(0.06, 1150, 0.11);
    this.tone(250, 0.085, 'triangle', 0.08, 0, 105);
  }

  playFlip() {
    this.noiseBurst(0.055, 2200, 0.085);
    this.tone(420, 0.09, 'sine', 0.045, 0.01, 760);
  }

  playChip() {
    this.tone(2100, 0.065, 'sine', 0.05, 0, 1850);
    this.tone(2950, 0.06, 'sine', 0.038, 0.03, 2400);
    this.tone(3600, 0.05, 'sine', 0.022, 0.06, 3100);
  }

  playPass() {
    this.tone(320, 0.095, 'sine', 0.05, 0, 210);
  }

  playBomb() {
    this.tone(150, 0.34, 'sawtooth', 0.11, 0, 42);
    this.tone(92, 0.38, 'triangle', 0.12, 0.02, 34);
    this.noiseBurst(0.24, 580, 0.16);
    this.tone(660, 0.22, 'triangle', 0.06, 0.12, 880);
  }

  playTurn() {
    this.tone(587, 0.09, 'sine', 0.048, 0);
    this.tone(784, 0.13, 'sine', 0.045, 0.065);
  }

  playWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.tone(n, 0.28, 'triangle', 0.085, i * 0.075);
      this.tone(n * 1.5, 0.2, 'sine', 0.025, i * 0.075 + 0.02);
    });
  }

  playLose() {
    this.tone(330, 0.18, 'triangle', 0.06, 0, 260);
    this.tone(240, 0.28, 'triangle', 0.06, 0.14, 175);
  }

  playError() {
    this.tone(180, 0.11, 'square', 0.035, 0, 150);
  }

  playReaction(reactionId: string) {
    switch (reactionId) {
      case 'ball':
        this.tone(240, 0.12, 'sine', 0.09, 0, 95);
        this.tone(360, 0.08, 'sine', 0.06, 0.06, 170);
        break;
      case 'firecracker':
        this.noiseBurst(0.18, 920, 0.14);
        this.noiseBurst(0.11, 1450, 0.12, 0.09);
        this.noiseBurst(0.14, 720, 0.15, 0.16);
        this.tone(140, 0.22, 'sawtooth', 0.08, 0, 48);
        break;
      case 'tomato':
        this.noiseBurst(0.11, 680, 0.13);
        this.tone(190, 0.09, 'triangle', 0.07, 0, 72);
        break;
      case 'lixi':
        this.tone(1046.5, 0.14, 'sine', 0.065, 0);
        this.tone(1318.5, 0.16, 'sine', 0.065, 0.06);
        this.tone(1568, 0.24, 'triangle', 0.07, 0.12);
        break;
      case 'flower':
        this.tone(659.25, 0.16, 'sine', 0.045, 0);
        this.tone(783.99, 0.18, 'sine', 0.045, 0.05);
        this.tone(987.77, 0.24, 'sine', 0.05, 0.1);
        break;
      case 'beer':
        this.tone(1950, 0.11, 'sine', 0.06, 0, 1750);
        this.tone(2680, 0.14, 'sine', 0.05, 0.04, 2400);
        break;
      case 'slipper':
        this.noiseBurst(0.055, 1950, 0.15);
        this.tone(280, 0.075, 'square', 0.04, 0, 90);
        break;
      case 'kiss':
        this.tone(880, 0.12, 'sine', 0.045, 0, 1320);
        this.tone(1174.6, 0.18, 'sine', 0.04, 0.08, 1568);
        break;
      default:
        this.playCardSelect(true);
        break;
    }
  }
}

export const audio = new CardAudio();
