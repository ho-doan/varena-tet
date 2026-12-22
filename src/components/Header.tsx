import { ArenaView, PlayMode } from '../state/arena';
import { useArenaSelector } from '../state/hooks';
import { formatChips } from '../game/components/utils.ts';
import { useMotion } from './MotionSettings';

const links = [
  { view: ArenaView.Lobby, label: 'Sảnh Xuân' },
  { view: ArenaView.Online, label: 'Online' },
  { view: ArenaView.Rules, label: 'Luật' },
  { view: ArenaView.History, label: 'Lịch sử' },
];

interface HeaderProps {
  muted: boolean;
  onToggleMute: () => void;
  onNavigate: (view: ArenaView) => void;
}

export function Header({ muted, onToggleMute, onNavigate }: HeaderProps) {
  const { openSettings } = useMotion();
  const chips = useArenaSelector(state => state.profile.chips);
  const activeView = useArenaSelector(state =>
    state.view === ArenaView.Table && state.mode === PlayMode.Online ? ArenaView.Online : state.view
  );

  return (
    <header className="topbar">
      <button type="button" className="brand" id="nav-home" onClick={() => onNavigate(ArenaView.Lobby)}>
        <span className="brand-blossom" aria-hidden="true">❀</span>
        <span>Sòng Bài 52</span>
      </button>
      <nav className="topnav" aria-label="Điều hướng chính">
        {links.map(({ view, label }) => (
          <button
            key={view} type="button" data-view={view}
            className={activeView === view ? 'nav-link is-active' : 'nav-link'}
            aria-current={activeView === view ? 'page' : undefined}
            onClick={() => onNavigate(view)}
          >{label}</button>
        ))}
      </nav>
      <div className="topbar-actions">
        <span className="chip-readout tabular-nums" id="header-chips" title="Số chip hiện tại">
          {formatChips(chips)} chip
        </span>
        <button type="button" className="icon-btn" title="Cài đặt hiệu ứng" aria-label="Cài đặt hiệu ứng"
          aria-haspopup="dialog" onClick={openSettings}>
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M10 4l2.2 6.8L19 13l-6.8 2.2L10 22l-2.2-6.8L1 13l6.8-2.2zM19 2v6m-3-3h6" />
          </svg>
        </button>
        <button
          type="button" className="icon-btn" id="btn-mute" title="Âm thanh"
          aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'} onClick={onToggleMute}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
            strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            {muted
              ? <path d="M23 9l-6 6m0-6 6 6" />
              : <path d="M15.54 8.46a5 5 0 0 1 0 7.07 M19.07 4.93a10 10 0 0 1 0 14.14" />}
          </svg>
        </button>
      </div>
    </header>
  );
}
