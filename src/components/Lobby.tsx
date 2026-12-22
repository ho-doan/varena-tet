import { useState } from 'react';
import { GAME_LIST, type GameId } from '../game/engines/meta';
import { GAME_BADGE_MARK, GAME_SHORT_TAG } from '../game/components/constants.ts';
import { HoaMaiBranch } from './icons/Decorations';
import { playSound } from '../game/components/fx.ts';
import { PlayMode } from '../state/arena';
import { arenaActions, arenaStore } from '../state/arenaStore';
import { useArenaSelector } from '../state/hooks';
import { TienLenSettings } from './TienLenSettings';
import { PhomSettings } from './PhomSettings';
import { SamSettings } from './SamSettings';

const modes = [
  { id: PlayMode.Bot, label: 'Bot' },
  { id: PlayMode.LocalPair, label: '2 người' },
  { id: PlayMode.Online, label: 'Online' },
];

interface LobbyProps {
  onLaunch: (gameId: GameId) => void;
}

export function Lobby({ onLaunch }: LobbyProps) {
  const mode = useArenaSelector(state => state.mode);
  const botCount = useArenaSelector(state => state.botCount);
  const betAmount = useArenaSelector(state => state.betAmount);
  const rules = useArenaSelector(state => state.tienLenRules);
  const samInstantWin = useArenaSelector(state => state.samInstantWin);
  const phomFish = useArenaSelector(state => state.phomFish);
  const phomProgressive = useArenaSelector(state => state.phomProgressive);
  const playerName = useArenaSelector(state => state.profile.name);
  const [draftName, setDraftName] = useState<string | null>(null);

  function renamePlayer() {
    if (draftName !== null) {
      arenaStore.dispatch(arenaActions.playerRenamed(draftName));
      setDraftName(null);
    }
  }

  function selectMode(next: PlayMode) {
    arenaStore.dispatch(arenaActions.modeChanged(next));
    playSound('select', true);
  }

  return (
    <div id="lobby-view">
      <section className="tet-banner">
        <span className="tet-branch-decor" aria-hidden="true"><HoaMaiBranch /></span>
        <div className="tet-banner-copy">
          <h1 className="tet-banner-title">Chúc Mừng Năm Mới 2026</h1>
          <p className="tet-banner-sub">An khang thịnh vượng · Chọn bàn khai xuân</p>
        </div>
        <div className="tet-banner-thumb" aria-hidden="true">
          <img src="/images/hero-table.jpg?v=tet" alt="" referrerPolicy="no-referrer" />
        </div>
      </section>

      <section className="lobby-toolbar" aria-label="Cấu hình bàn chơi">
        <div className="segmented" role="group" aria-label="Chọn chế độ chơi">
          {modes.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={mode === id ? 'seg-btn is-active' : 'seg-btn'}
              data-mode={id}
              aria-pressed={mode === id}
              onClick={() => selectMode(id)}
            >{label}</button>
          ))}
        </div>
        <TienLenSettings rules={rules} onSave={value => arenaStore.dispatch(arenaActions.tienLenRulesChanged(value))} />
        <SamSettings enabled={samInstantWin} onChange={value => arenaStore.dispatch(arenaActions.samInstantWinChanged(value))} />
        <PhomSettings fish={phomFish} progressive={phomProgressive}
          onFish={value => arenaStore.dispatch(arenaActions.phomFishChanged(value))}
          onProgressive={value => arenaStore.dispatch(arenaActions.phomProgressiveChanged(value))} />
        <div className="setup-fields">
          <label className="inline-field">
            <span>Tên</span>
            <input
              type="text" id="input-player-name" maxLength={20} placeholder="Tên bạn"
              value={draftName ?? playerName}
              onChange={event => setDraftName(event.target.value)}
              onBlur={renamePlayer}
              onKeyDown={event => {
                if (event.key === 'Enter') event.currentTarget.blur();
              }}
            />
          </label>
          {mode === PlayMode.Bot && (
            <label className="inline-field" id="bot-count-field">
              <span>Bot</span>
              <select
                id="select-bot-count" value={botCount}
                onChange={event => arenaStore.dispatch(arenaActions.botCountChanged(Number(event.target.value)))}
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map(count => <option key={count} value={count}>{count}</option>)}
              </select>
            </label>
          )}
          <label className="inline-field">
            <span>Cược</span>
            <select
              id="select-bet" value={betAmount}
              onChange={event => arenaStore.dispatch(arenaActions.betChanged(Number(event.target.value)))}
            >
              {[50, 100, 250, 500].map(bet => <option key={bet} value={bet}>{bet}</option>)}
            </select>
          </label>
        </div>
      </section>

      <section className="games-grid" aria-label={`Danh sách ${GAME_LIST.length} game bài`}>
        {GAME_LIST.map(({ id, name }) => {
          const badge = GAME_BADGE_MARK[id];
          return (
            <button
              key={id} type="button" className="game-tile" data-launch-game={id}
              onClick={() => {
                renamePlayer();
                onLaunch(id);
              }}
            >
              <span className={badge.crimson ? 'game-tile-seal is-crimson' : 'game-tile-seal'} aria-hidden="true">
                {badge.sym}
              </span>
              <span className="game-tile-text">
                <span className="game-tile-name">{name}</span>
                <span className="game-tile-sub">{GAME_SHORT_TAG[id]}</span>
              </span>
              <span className="game-tile-go" aria-hidden="true">Chơi</span>
            </button>
          );
        })}
      </section>
    </div>
  );
}
