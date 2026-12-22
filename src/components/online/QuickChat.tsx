import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Room } from '../../game/network';
import type { Player } from '../../game/gameTypes';
import { getAvatarUrl } from '../../game/components/utils';
import { FestivalDialog } from '../FestivalDialog';

const phrases = [
  'Chúc cả nhà năm mới đỏ như son!', 'Chừa tui ghế với!', 'Đủ mặt rồi, triển thôi!',
  'Từ từ, đang bóc bánh chưng!', 'Bài gì mà toàn lá dong…', 'Thần tài gõ cửa!',
  'Nhẹ tay, người nhà cả!', 'Ai cho phép hên dữ vậy?', 'Ván nữa gỡ gạc nha!',
];

type Message = Room['chat'][number];
type Member = Player & { position?: number | null; seat?: number };
const duration = 5000;

function ChatBubble({ player, message, expires }: { player: Member; message: Message; expires: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), Math.max(0, expires - Date.now()));
    return () => window.clearTimeout(timer);
  }, [expires]);

  // The table clips its contents and some Poker layouts hide the portrait.
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    function place() {
      const avatar = document.querySelector<HTMLElement>(`[data-chat-avatar="${CSS.escape(player.id)}"]`);
      const anchor = avatar?.offsetWidth ? avatar : avatar?.closest<HTMLElement>('[data-seat-id], .player-badge-pill');
      const box = anchor?.getBoundingClientRect();
      if (!node) return;
      if (!box || box.bottom < 0 || box.top > innerHeight) {
        node.dataset.floating = 'true';
        node.style.removeProperty('left');
        node.style.removeProperty('top');
        return;
      }
      node.dataset.floating = 'false';
      const middle = box.left + box.width / 2;
      const left = Math.max(6, Math.min(innerWidth - node.offsetWidth - 6, middle - node.offsetWidth / 2));
      node.style.left = left + 'px';
      node.style.top = Math.max(4, box.top - node.offsetHeight - 9) + 'px';
      node.style.setProperty('--tip', (middle - left) + 'px');
    }
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  });

  if (!visible) return null;
  return createPortal(<div ref={ref} className="chat-bubble" role="status" data-sender={player.id}>
    <span className="chat-bubble-text">{message.text}</span>
    <span className="chat-bubble-sender"><img src={getAvatarUrl(player, player.position ?? player.seat ?? 0)} alt="" />{player.name}</span>
  </div>, document.body);
}

function recentMessages(chat: Message[], players: Member[], clockOffset: number) {
  const latest = new Map<Member, Message>();
  const cutoff = Date.now() + clockOffset - duration;
  for (const message of chat) {
    if (message.ts <= cutoff) continue;
    // Older servers only send a display name. Avoid guessing between namesakes.
    const matches = players.filter(p => message.senderId ? p.id === message.senderId :
      message.sender !== 'Hệ thống' && p.name === message.sender);
    if (matches.length === 1) latest.set(matches[0], message);
  }
  return Array.from(latest, ([player, message]) => <ChatBubble key={message.id} player={player}
    message={message} expires={message.ts + duration - clockOffset} />);
}

export function QuickChat({ send, onClose, children }: {
  send(text: string): void; onClose(): void; children?: ReactNode;
}) {
  function post(text: string) {
    if (!text.trim()) return;
    send(text.trim());
    onClose();
  }

  return <FestivalDialog title="Chat nhanh" onClose={onClose}>
    <div className="grid gap-3">
      <div className="quick-phrases">
        {phrases.map(text => <button type="button" key={text} className="btn-ghost"
          onClick={() => post(text)}>{text}</button>)}
      </div>
      <form className="chat-form" onSubmit={e => {
        e.preventDefault();
        post(String(new FormData(e.currentTarget).get('message') ?? ''));
      }}>
        <input type="text" name="message" aria-label="Tin nhắn" placeholder="Tự viết một câu…" maxLength={140} />
        <button type="submit" className="btn-emerald btn-sm">Gửi</button>
      </form>
      {children}
    </div>
  </FestivalDialog>;
}

export function ChatHistory({ chat, players, clockOffset }: { chat: Message[]; players: Member[]; clockOffset: number }) {
  const [open, setOpen] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [open, chat.at(-1)?.id]);

  return <>
    {recentMessages(chat, players, clockOffset)}
    <button type="button" className="btn-ghost btn-sm chat-history-toggle" aria-haspopup="dialog"
      aria-label="Lịch sử chat" title="Lịch sử chat" onClick={() => setOpen(true)}>
      <svg aria-hidden="true" className="hidden max-[940px]:block" width="17" height="17" viewBox="0 0 24 24"
        fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15a3 3 0 0 1-3 3H9l-6 4V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3zM8 8h8m-8 5h5" />
      </svg>
      <span className="max-[940px]:hidden">Lịch sử chat</span>
    </button>
    {open && <FestivalDialog title="Lịch sử chat" onClose={() => setOpen(false)}>
      <div className="chat-messages" ref={log} role="log">
        {chat.map(m => <div key={m.id}>
          <strong>{m.sender}</strong> <time>{new Date(m.ts).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</time>
          <div>{m.text}</div>
        </div>)}
        {!chat.length && <p>Chưa có tin nhắn.</p>}
      </div>
    </FestivalDialog>}
  </>;
}
