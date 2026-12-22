import { useState, type CSSProperties } from 'react';
import { TomatoSplat } from '../icons/Decorations';
import type { REACTION_MAP } from '../../game/components/constants';

type ParticleStyle = CSSProperties & Record<`--${string}`, string>;
type Reaction = (typeof REACTION_MAP)[string];
export interface Point { x: number; y: number }

const bursts = [
  { left: '26%', top: '26%', delay: 0, color: '#fde047' },
  { left: '74%', top: '24%', delay: 220, color: '#fb7185' },
  { left: '50%', top: '18%', delay: 440, color: '#facc15' },
];

function Firework({ left, top, color, mini = false, delay = 0 }: {
  left: number | string; top: number | string; color: string; mini?: boolean; delay?: number;
}) {
  const count = mini ? 12 : 14;
  return (
    <div className={mini ? 'firework-burst is-mini' : 'firework-burst'} style={{ left, top }}>
      {Array.from({ length: count }, (_, i) => {
        const style: ParticleStyle = {
          animationDelay: delay + 'ms',
          animationFillMode: 'both',
          background: mini ? (i % 2 ? color : '#fde047') : (i % 3 ? color : '#fef9c3'),
          '--ang': (i / count) * 360 + 'deg',
          '--dist': (mini ? 36 + (i % 3) * 14 : 46 + (i % 3) * 18) + 'px',
        };
        return <span key={i} className="firework-spark" style={style} />;
      })}
    </div>
  );
}

export function Fireworks() {
  return <>{bursts.map(burst => <Firework key={burst.left} {...burst} />)}</>;
}

const colors = ['#facc15', '#dc2626', '#f59e0b', '#fb7185', '#fef08a', '#b91c1c'];

export function Confetti() {
  // Sample once so another notification does not move particles mid-flight.
  const [pieces] = useState(() => Array.from({ length: 42 }, (_, i) => {
    const style: ParticleStyle = {
      left: Math.random() * 100 + '%',
      background: i % 6 === 1 ? '#c81e1e' : colors[i % colors.length],
      '--dx': (Math.random() - 0.5) * 210 + 'px',
      '--rot': (Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 540) + 'deg',
      '--dur': 1.8 + Math.random() * 1.2 + 's',
      '--delay': Math.random() * 380 + 'ms',
    };
    return { style, variant: i % 5 === 0 ? 'is-blossom' : i % 6 === 1 ? 'is-lixi' : '' };
  }));
  return <>{pieces.map(({ style, variant }, i) => (
    <span key={i} className={`confetti-piece ${variant}`} style={style} />
  ))}</>;
}

const glyphs: Record<string, string[]> = {
  lixi: ['🪙', '✨', '💰', '🧧', '✨'],
  petal: ['🌼', '🌸', '✨', '🌼', '✨'],
  heart: ['💖', '💕', '✨', '❤️', '💗'],
  cheer: ['✨', '🫧', '💛', '✨', '🍺'],
  bonk: ['💫', '✨', '💥'],
};

export function Impact({ item, point }: { item: Reaction; point: Point }) {
  const { x: left, y: top } = point;
  const symbols = glyphs[item.kind];
  const count = item.kind === 'bonk' ? 5 : 8;
  const [particles] = useState(() => Array.from({ length: symbols ? count : 0 }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
    const distance = 34 + Math.random() * 34;
    const style: ParticleStyle = {
      left, top,
      '--tx': Math.cos(angle) * distance + 'px',
      '--ty': Math.sin(angle) * distance - 14 + 'px',
    };
    return style;
  }));
  return (
    <>
      {item.kind === 'splat' && <div className="fx-splat-decal" style={{ left, top }}><TomatoSplat /></div>}
      {item.kind === 'boom' && <Firework left={left} top={top} mini color="#ef4444" />}
      {particles.map((style, i) => (
        <span key={i} className="fx-impact-particle" style={style}>{symbols[i % symbols.length]}</span>
      ))}
      <div className={`fx-impact-ring is-${item.tone}`} style={{ left, top }} />
      <div className={`fx-impact-tag is-${item.tone}`} style={{ left, top: top - 26 }}>{item.hitText}</div>
    </>
  );
}

export function Projectile({ item, from, to, duration }: {
  item: Reaction; from: Point; to: Point; duration: number;
}) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lift = Math.min(130, Math.max(46, Math.hypot(dx, dy) * 0.28));
  const spins: Record<string, number> = { slipper: 720, ball: 540, tomato: 320, firecracker: 240 };
  const style: ParticleStyle = {
    left: from.x, top: from.y, animationDuration: duration + 'ms',
    '--dx': dx + 'px', '--dy': dy + 'px',
    '--arc': Math.min(0, dy) - lift + 'px',
    '--spin': (spins[item.id] ?? 22) + 'deg',
  };
  return <div className={`fx-projectile is-${item.kind}`} style={style}>{item.icon}</div>;
}
