import { useEffect, useRef, useState } from 'react';
import { mountGame } from '../game/app';
import { ArenaView } from '../state/arena';
import { useArenaSelector } from '../state/hooks';
import { Effects } from './Effects';
import { RoundResult, type RoundResultProps } from './RoundResult';
import type { TableFrame } from '../game/table/TableSession';
import { GameTable } from './table/GameTable';
import { Header } from './Header';
import { History } from './History';
import { Lobby } from './Lobby';
import { Rules } from './Rules';

type GameController = ReturnType<typeof mountGame>;

export function GameApp() {
  const view = useArenaSelector(state => state.view);
  const [result, setResult] = useState<RoundResultProps | null>(null);
  const [muted, setMuted] = useState(false);
  const [frame, setFrame] = useState<TableFrame | null>(null);
  const onlineRoot = useRef<HTMLDivElement>(null);
  const tableRoot = useRef<HTMLDivElement>(null);
  const controller = useRef<GameController | null>(null);

  useEffect(() => {
    if (!tableRoot.current || !onlineRoot.current) return;
    const game = mountGame(tableRoot.current, onlineRoot.current, setFrame, setMuted, setResult);
    controller.current = game;
    return () => {
      game.dispose();
      controller.current = null;
    };
  }, []);

  const inTable = view === ArenaView.Table;
  return (
    <>
      <Header
        muted={muted}
        onToggleMute={() => controller.current?.toggleMute()}
        onNavigate={next => controller.current?.navigate(next)}
      />
      <main className={`app-main mx-auto w-full${inTable ? ' is-table-mode' : ''}`}>
        {view === ArenaView.Lobby && <Lobby onLaunch={id => controller.current?.launchGame(id)} />}
        {view === ArenaView.Rules && <Rules />}
        {view === ArenaView.History && <History />}
        <div id="app-root" ref={tableRoot} className="contents">
          <div ref={onlineRoot} className="contents" hidden={view !== ArenaView.Online} />
          {inTable && frame && <GameTable key={frame.round + '-' + frame.viewer.id} frame={frame} muted={muted} />}
        </div>
      </main>
      <Effects />
      {inTable && result && <RoundResult {...result} />}
    </>
  );
}
