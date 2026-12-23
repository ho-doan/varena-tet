import type { TableState } from './gameTypes.ts';

const clips = {
  play: ['chit-mi', 'do-di-nao', 'toi-luon', 'theo-di'],
  pass: ['qua-luot', 'nhuong'],
  chop: ['chat', 'chit-mi'],
  eat: ['an', 'ca'],
};
type Cue = keyof typeof clips;
type Channel = 'music' | 'voice';
const musicLevel = 0.23;
const fadeSeconds = 1.5;
type Track = 'nhip-xuan' | 'bossa-antigua';
type Loop = { track: Track; source: AudioBufferSourceNode; fade: GainNode };

// Several games also use the play sound for non-play actions such as sorting.
export function voiceCue(game: Pick<TableState, 'gameId' | 'phase' | 'lastCombo' | 'turnStep' | 'cateTricks'>, sound: string): Cue | null {
  if (game.phase !== 'playing') return null;
  switch (game.gameId) {
    case 'sam':
    case 'tienlen':
      if (sound === 'bomb') return 'chop';
      if (sound === 'pass') return 'pass';
      return sound === 'play' && game.lastCombo ? 'play' : null;
    case 'phom':
    case 'tala':
      if (sound === 'chip') return 'eat';
      return sound === 'play' && game.turnStep === 'draw_or_eat' ? 'play' : null;
    case 'cate': {
      const last = game.cateTricks?.at(-1)?.at(-1) ?? game.cateTricks?.at(-2)?.at(-1);
      return sound === 'play' && last && !last.down ? 'play' : null;
    }
    default: return null;
  }
}

function enabled(channel: Channel) {
  try { return localStorage.getItem('songbai52_' + channel) !== '0'; }
  catch { return true; }
}

export class TableAudio {
  readonly settings = { music: enabled('music'), voice: enabled('voice') };
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, Promise<AudioBuffer>>();
  private atTable = false;
  private requested?: Track;
  private music?: Loop;
  private outgoing?: Loop;
  private volume?: GainNode;
  private voice?: AudioBufferSourceNode;
  private lastLine = '';
  private nextLineAt = 0;

  setEnabled(channel: Channel, value: boolean) {
    this.settings[channel] = value;
    try { localStorage.setItem('songbai52_' + channel, value ? '1' : '0'); }
    catch { /* Keep the session preference. */ }
    this.sync(this.ctx, this.atTable);
  }

  private load(ctx: AudioContext, name: string) {
    let pending = this.buffers.get(name);
    if (!pending) {
      pending = fetch('/audio/' + name + '.mp3').then(async response => {
        if (!response.ok) throw new Error(response.statusText);
        return ctx.decodeAudioData(await response.arrayBuffer());
      });
      this.buffers.set(name, pending);
      pending.catch(() => this.buffers.delete(name));
    }
    return pending;
  }

  sync(ctx: AudioContext | null, atTable: boolean) {
    this.ctx = ctx;
    this.atTable = atTable;
    if (!ctx || !atTable || !this.settings.voice) {
      if (this.voice?.buffer) this.voice.stop();
      this.voice = undefined;
      this.nextLineAt = 0;
      this.volume?.gain.setTargetAtTime(musicLevel, this.volume.context.currentTime, 0.1);
    }
    if (!ctx || !this.settings.music) {
      this.requested = undefined;
      this.music?.source.stop();
      this.outgoing?.source.stop();
      this.music = undefined;
      this.outgoing = undefined;
      this.volume?.disconnect();
      this.volume = undefined;
      return;
    }
    const track = atTable ? 'bossa-antigua' : 'nhip-xuan';
    if (this.requested === track) return;
    this.requested = track;
    // Keep the previous loop playing until the next track has decoded.
    this.load(ctx, track).then(buffer => {
      if (this.requested !== track || this.music?.track === track || ctx !== this.ctx) return;
      this.transition(ctx, track, buffer);
    }).catch(() => {
      if (this.requested === track) this.requested = undefined;
    });
  }

  private transition(ctx: AudioContext, track: Track, buffer: AudioBuffer) {
    const now = ctx.currentTime;
    const end = now + fadeSeconds;
    // Voice ducking uses a separate gain so it cannot cancel a crossfade.
    if (!this.volume) {
      this.volume = ctx.createGain();
      this.volume.gain.value = this.voice ? 0.07 : musicLevel;
      this.volume.connect(ctx.destination);
    }
    this.outgoing?.source.stop();
    const previous = this.music;
    this.outgoing = previous;
    if (previous) {
      const gain = previous.fade.gain;
      const level = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(level, now);
      gain.linearRampToValueAtTime(0, end);
      previous.source.onended = () => {
        if (this.outgoing === previous) this.outgoing = undefined;
      };
      previous.source.stop(end);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const fade = ctx.createGain();
    fade.gain.setValueAtTime(0, now);
    fade.gain.linearRampToValueAtTime(1, end);
    source.connect(fade).connect(this.volume);
    source.start(now);
    this.music = { track, source, fade };
  }

  speak(cue: Cue) {
    const ctx = this.ctx;
    if (!ctx || !this.atTable || ctx.state !== 'running' || !this.settings.voice || this.voice) return;
    const now = ctx.currentTime;
    if (now < this.nextLineAt && (cue === 'play' || cue === 'pass')) return;
    const options = clips[cue].filter(name => name !== this.lastLine);
    const line = !this.lastLine && cue === 'play' ? options[0] : options[Math.floor(Math.random() * options.length)];
    const source = ctx.createBufferSource();
    this.voice = source;
    this.load(ctx, 'thuy-duyen/' + line).then(buffer => {
      if (this.voice !== source) return;
      // Never play a delayed reply over a later turn on slow connections.
      if (ctx.currentTime - now > 0.8 || ctx.state !== 'running') {
        this.voice = undefined;
        return;
      }
      source.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = 0.64;
      source.connect(gain).connect(ctx.destination);
      source.onended = () => {
        if (this.voice !== source) return;
        this.voice = undefined;
        this.volume?.gain.setTargetAtTime(musicLevel, ctx.currentTime, 0.15);
      };
      this.volume?.gain.setTargetAtTime(0.07, ctx.currentTime, 0.04);
      source.start(ctx.currentTime + 0.08);
      this.lastLine = line;
      this.nextLineAt = now + 5;
    }).catch(() => {
      if (this.voice === source) this.voice = undefined;
    });
  }
}
