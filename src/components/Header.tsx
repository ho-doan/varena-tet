import { useState } from 'react';
import { useArenaSelector } from '../state/hooks';
import { formatChips } from '../game/components/utils';
import { useMotion } from './MotionSettings';
import { Rules } from './Rules';
import { History } from './History';
import { FestivalDialog } from './FestivalDialog';

export function Header({ muted, onToggleMute }: { muted: boolean; onToggleMute(): void }) {
  const { openSettings } = useMotion();
  const chips = useArenaSelector(state => state.profile.chips);
  const [dialog, setDialog] = useState<'Luật chơi' | 'Lịch sử' | null>(null);

  return <>
    <header className="topbar">
      <div className="brand" id="nav-home">
        <span className="brand-blossom" aria-hidden="true">❀</span>
        <span>Tết Tụ Tập</span>
      </div>
      <div className="topbar-actions">
        <span className="chip-readout tabular-nums" id="header-chips" title="Lộc đầu năm">
          {formatChips(chips)} lộc
        </span>
        <button type="button" className="icon-btn" aria-label="Luật chơi" title="Luật chơi" aria-haspopup="dialog"
          onClick={() => setDialog('Luật chơi')}>
          <svg viewBox="0 0 24 24" width="19" height="19" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14M5 9h4m6 0h4M5 13h4m6 0h4" />
          </svg>
        </button>
        <button type="button" className="icon-btn" aria-label="Lịch sử" title="Lịch sử" aria-haspopup="dialog"
          onClick={() => setDialog('Lịch sử')}>
          <svg viewBox="0 0 24 24" width="19" height="19" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" aria-hidden="true">
            <path d="M3 5v5h5M3 10a9 9 0 1 1 1.5 7M12 7v5l4 2" />
          </svg>
        </button>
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
    {dialog && <FestivalDialog wide title={dialog} onClose={() => setDialog(null)}>
      {dialog === 'Luật chơi' ? <Rules /> : <History />}
    </FestivalDialog>}
  </>;
}
