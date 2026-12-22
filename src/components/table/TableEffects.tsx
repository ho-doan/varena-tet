import { Fragment, createContext, useCallback, useContext, useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { REACTION_MAP } from '../../game/components/constants';
import { playSound, subscribeEffects } from '../../game/components/fx';
import { formatChips } from '../../game/components/utils';
import { Confetti, Fireworks, Impact, Projectile, type Point } from './Particles';
import { useMotion } from '../MotionSettings';

type Anchor = 'pot' | `player:${string}`;
type Feedback = { kind: 'shake' | 'bump' } | { kind: 'hit'; playerId: string; lucky: boolean };
interface Layer {
  id: number;
  content?: ReactNode;
  feedback?: Feedback;
}

interface TableVisuals {
  register: (key: Anchor, node: HTMLElement | null) => void;
  layers: Layer[];
}

const Visuals = createContext<TableVisuals | null>(null);

function useVisuals() {
  const value = useContext(Visuals);
  if (!value) throw new Error('Table effects require a mounted table');
  return value;
}

export function usePlayerEffects(playerId: string) {
  const { register, layers } = useVisuals();
  const ref = useCallback((node: HTMLDivElement | null) => register(`player:${playerId}`, node), [register, playerId]);
  const hit = layers.findLast(({ feedback }) => feedback?.kind === 'hit' && feedback.playerId === playerId)?.feedback;
  const className = hit?.kind === 'hit' ? (hit.lucky ? 'is-blessed-glow' : 'is-hit-wobble') : '';
  return { ref, className };
}

export function usePotEffects() {
  const { register, layers } = useVisuals();
  const ref = useCallback((node: HTMLDivElement | null) => register('pot', node), [register]);
  return { ref, bump: layers.some(layer => layer.feedback?.kind === 'bump') };
}

export function useTableShake() {
  return useVisuals().layers.some(layer => layer.feedback?.kind === 'shake');
}

function position(node: HTMLElement | undefined, fallbackY: number, top = false): Point {
  if (!node) return { x: window.innerWidth / 2, y: window.innerHeight * fallbackY };
  const rect = node.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: top ? rect.top : rect.top + rect.height / 2 };
}

// One provider per round. A seat handoff changes anchors without restarting an active effect.
export function TableEffects({ children }: { children: ReactNode }) {
  const anchors = useRef(new Map<Anchor, HTMLElement>());
  const register = useCallback((key: Anchor, node: HTMLElement | null) => {
    if (node) anchors.current.set(key, node);
    else anchors.current.delete(key);
  }, []);
  const [layers, setLayers] = useState<Layer[]>([]);

  const { reduced } = useMotion();
  const reducedRef = useRef(reduced);
  useEffect(() => { reducedRef.current = reduced; }, [reduced]);
  useEffect(() => subscribeTableEffects(anchors.current, setLayers, () => reducedRef.current), []);

  return (
    <Visuals.Provider value={{ register, layers }}>
      {children}
      <div id="fx-layer" className="fx-layer" aria-hidden="true">
        {layers.map(layer => <Fragment key={layer.id}>{layer.content}</Fragment>)}
      </div>
    </Visuals.Provider>
  );
}

export function subscribeTableEffects(
  anchors: ReadonlyMap<Anchor, HTMLElement>,
  setLayers: Dispatch<SetStateAction<Layer[]>>,
  isReduced: () => boolean,
) {
  let nextId = 0;
  const timers = new Set<number>();
  function later(delay: number, callback: () => void) {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      callback();
    }, delay);
    timers.add(timer);
  }

  function show(duration: number, content?: ReactNode, feedback?: Feedback) {
    const id = ++nextId;
    setLayers(current => [...current, { id, content, feedback }]);
    later(duration, () => setLayers(current => current.filter(layer => layer.id !== id)));
  }

  const unsubscribe = subscribeEffects(effect => {
    if (effect.kind === 'toast') return;
    const reduced = isReduced();
    if (effect.kind === 'callout') {
      show(1400, <div className={`combo-callout is-${effect.tone}`}>{effect.text}</div>);
      if (!reduced) {
        if (effect.fireworks) show(1550, <Fireworks />);
        if (effect.tone === 'win') show(3400, <Confetti />);
        else show(450, null, { kind: 'shake' });
      }
      return;
    }
    if (effect.kind === 'chips') {
      const pot = anchors.get('pot');
      if (!pot) return;
      const { x, y } = position(pot, 0.48, true);
      if (!reduced) show(360, null, { kind: 'bump' });
      if (effect.amount > 0) show(1150,
        <div className="chip-floater is-plus" style={{ left: x, top: y }}>+{formatChips(effect.amount)}</div>);
      return;
    }

    const { reactionId, fromId, targetId } = effect;
    const source = anchors.get(`player:${fromId}`);
    const target = targetId ? anchors.get(`player:${targetId}`) : source;
    const item = REACTION_MAP[reactionId];
    if (!item) {
      const { x, y } = position(source ?? target, 0.72, true);
      show(1450, <div className="emote-floater" style={{ left: x, top: y }}>{reactionId}</div>);
      playSound('select', true);
      return;
    }

    const from = position(source, 0.78);
    const to = position(target ?? source, 0.24);
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const duration = Math.min(640, Math.max(420, Math.round(320 + distance * 0.42)));
    if (!reduced) show(duration, <Projectile item={item} from={from} to={to} duration={duration} />);
    later(reduced ? 0 : duration, () => {
      playSound('reaction', reactionId);
      show(1500, <Impact item={item} point={to} />);
      if (reduced) return;
      if (item.kind === 'boom') show(450, null, { kind: 'shake' });
      show(750, null, { kind: 'hit', playerId: targetId ?? fromId, lucky: item.tone === 'lucky' });
    });
  });
  return () => {
    unsubscribe();
    timers.forEach(timer => window.clearTimeout(timer));
  };
}
