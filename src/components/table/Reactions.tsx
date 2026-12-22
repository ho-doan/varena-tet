import { useLayoutEffect, useRef, useState } from 'react';
import { EMOTE_LIST, REACTION_ITEMS } from '../../game/components/constants';
import type { Player } from '../../game/gameTypes';

export type Menu = { type: 'dock' } | { type: 'seat'; seat: Pick<Player, 'id' | 'name'>; rect: DOMRect } | { type: 'target'; item: string } | null;

function Items({ seat, onPick }: { seat?: boolean; onPick: (id: string) => void }) {
  return (
    <div className={seat ? 'seat-react-grid' : 'emote-grid-throws'}>
      {REACTION_ITEMS.map(item => (
        <button key={item.id} type="button" className={seat ? 'seat-react-btn' : 'emote-throw-btn'}
          data-seat-react={seat ? item.id : undefined} data-throw={seat ? undefined : item.id}
          title={item.label} onClick={() => onPick(item.id)}>
          <span className="emote-throw-ico">{item.icon}</span>
          <span className="emote-throw-lbl">{item.label}</span>
        </button>
      ))}
    </div>
  );
}

interface DockProps {
  open: boolean;
  onToggle: () => void;
  onEmote: (id: string) => void;
  onPick: (id: string) => void;
}

export function EmoteDock({ open, onToggle, onEmote, onPick }: DockProps) {
  return (
    <div className="emote-dock">
      <button type="button" className="emote-trigger" id="btn-emote-toggle" aria-label="Gửi biểu cảm hoặc ném vật phẩm"
        aria-expanded={open} title="Biểu cảm & Tương tác" onClick={onToggle}>🧨</button>
      {open && <div className="emote-popover" id="emote-popover">
        <div className="emote-row-emoji">
          {EMOTE_LIST.map(em => <button type="button" key={em} className="emote-emoji-btn" data-emote={em}
            title="Biểu cảm" onClick={() => onEmote(em)}>{em}</button>)}
        </div>
        <div className="emote-divider" role="separator" />
        <div className="emote-row-label">Chạm để ném / tặng đối thủ</div>
        <Items onPick={onPick} />
      </div>}
    </div>
  );
}

export function SeatMenu({ menu, onClose, onPick }: {
  menu: Extract<Menu, { type: 'seat' }>;
  onClose: () => void;
  onPick: (id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { rect } = menu;
    const left = rect.left + (rect.width - el.offsetWidth) / 2;
    setPosition({
      left: Math.max(8, Math.min(innerWidth - el.offsetWidth - 8, left)),
      top: rect.bottom + el.offsetHeight + 18 > innerHeight
        ? Math.max(10, rect.top - el.offsetHeight - 8) : rect.bottom + 8,
    });
  }, [menu]);

  return (
    <div ref={ref} style={position} id="seat-react-popover" className="seat-react-popover">
      <div className="seat-react-head">
        <span>Tương tác với <strong>{menu.seat.name}</strong></span>
        <button type="button" className="seat-react-close" aria-label="Đóng" onClick={onClose}>×</button>
      </div>
      <Items seat onPick={onPick} />
    </div>
  );
}
