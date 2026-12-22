import { useEffect, useRef, useState } from 'react';
import { mountGame } from '../game/app';
import { ArenaView } from '../state/arena';
import { useArenaSelector } from '../state/hooks';
import { Effects } from './Effects';
import { RoundResult } from './RoundResult';
import type { TableFrame, OnlineSession, RoundSummary } from '../game/table/TableSession';
import { OnlineLobby } from './online/OnlineLobby';
import { GameTable } from './table/GameTable';
import { Header } from './Header';
import { MotionProvider } from './MotionSettings';
import { History } from './History';
import { Lobby } from './Lobby';
import { Rules } from './Rules';

type GameController = ReturnType<typeof mountGame>;

export function GameApp() {
  const view = useArenaSelector(state => state.view);
  const [result, setResult] = useState<RoundSummary | null>(null);
  const [muted, setMuted] = useState(false);
  const [frame, setFrame] = useState<TableFrame | null>(null);
  const [online, setOnline] = useState<OnlineSession | null>(null);
  const controller = useRef<GameController | null>(null);

  useEffect(() => {
    const game = mountGame({
      onOnline: setOnline,
      onTable: setFrame,
      onMutedChange: setMuted,
      onResult: setResult,
    });
    controller.current = game;
    return () => {
      game.dispose();
      controller.current = null;
    };
  }, []);

  const inTable = view === ArenaView.Table;
  useEffect(() => {
    if (inTable) window.scrollTo(0, 0);
  }, [inTable]);

  return (
    <MotionProvider>
      <Header
        muted={muted}
        onToggleMute={() => controller.current?.toggleMute()}
        onNavigate={next => controller.current?.navigate(next)}
      />
      <main className={`app-main mx-auto w-full${inTable ? ' is-table-mode' : ''}`}>
        {view === ArenaView.Lobby && <Lobby onLaunch={id => controller.current?.launchGame(id)} />}
        {view === ArenaView.Rules && <Rules />}
        {view === ArenaView.History && <History />}
        <div id="app-root" className="contents">
          {view === ArenaView.Online && online && <OnlineLobby {...online} />}
          {inTable && frame && <GameTable key={frame.round} frame={frame} muted={muted} />}
        </div>
      </main>
      <Effects />
      {inTable && result && <RoundResult {...result} />}
    </MotionProvider>
  );
}
