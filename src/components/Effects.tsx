import { useEffect, useState, type CSSProperties } from 'react';
import { BlossomPetal, TomatoSplat } from './icons/Decorations';
import { subscribeEffects, type Effect } from '../game/components/fx';

function Petals() {
  const [styles, setStyles] = useState<CSSProperties[]>([]);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    setStyles(Array.from({ length: 14 }, (_, i) => ({
      left: `${(i * 7.4 + Math.random() * 4) % 97}%`,
      '--size': `${14 + (i % 4) * 5}px`,
      '--drift': `${(i % 2 === 0 ? 1 : -1) * (28 + (i % 5) * 16)}px`,
      '--fall-dur': `${10 + (i % 5) * 2.4}s`,
      '--delay': `${-i * 1.05}s`,
    })));
  }, []);
  return (
    <div id="tet-petals-layer" className="tet-petals-layer" aria-hidden="true">
      {styles.map((style, i) => (
        <span key={i} style={style} className={`tet-petal ${i % 3 === 1 ? 'is-dao' : 'is-mai'}`}>
          <BlossomPetal isPeach={i % 3 === 1} />
        </span>
      ))}
    </div>
  );
}

function Toast({ text, isError }: { text: string; isError: boolean }) {
  const [fading, setFading] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setFading(true), 2600);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className={isError ? 'toast-item is-error' : 'toast-item'}
      style={fading ? { opacity: 0, transition: 'opacity 220ms ease' } : undefined}>
      {text}
    </div>
  );
}

export function Effects() {
  const [items, setItems] = useState<(Effect & { id: number })[]>([]);
  useEffect(() => {
    const timers = new Set<number>();
    let nextId = 0;
    const unsubscribe = subscribeEffects(effect => {
      const id = ++nextId;
      setItems(current => [...current, { ...effect, id }]);
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        setItems(current => current.filter(item => item.id !== id));
      }, effect.kind === 'toast' ? 2840 : 1500);
      timers.add(timer);
    });
    return () => {
      unsubscribe();
      timers.forEach(timer => window.clearTimeout(timer));
    };
  }, []);
  return (
    <>
      <Petals />
      <div id="fx-layer" className="fx-layer" aria-hidden="true" />
      <div className="fx-layer" aria-hidden="true">
        {items.map(item => item.kind === 'splat' && (
          <div key={item.id} className="fx-splat-decal" style={{ left: item.x, top: item.y }}><TomatoSplat /></div>
        ))}
      </div>
      <div id="toast-layer" className="toast-layer" aria-live="polite">
        {items.map(item => item.kind === 'toast' && <Toast key={item.id} text={item.text} isError={item.isError} />)}
      </div>
    </>
  );
}
