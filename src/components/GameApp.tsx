import { useEffect, useRef, useState } from 'react';
import { mountGame } from '../game/app';
import { Effects } from './Effects';
import { RoundResult } from './RoundResult';
import type { TableFrame, OnlineSession, RoundSummary } from '../game/table/TableSession';
import { RoomTable } from './online/RoomTable';
import { LocalRoom } from './online/LocalRoom';
import { Header } from './Header';
import { MotionProvider } from './MotionSettings';
import { Lobby } from './Lobby';
import { Welcome } from './Welcome';
import { useArenaSelector } from '../state/hooks';

type GameController = ReturnType<typeof mountGame>;

export function GameApp() {
  const account = useArenaSelector(state => state.account);
  const [splash, setSplash] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setSplash(false), 750);
    return () => window.clearTimeout(timer);
  }, []);

  return <MotionProvider>
    {splash || !account ? <Welcome splash={splash} /> : <Arena key={account} />}
  </MotionProvider>;
}

function Arena() {
  const [local, setLocal] = useState(false);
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

  const session = frame?.ctx ?? online;
  const room = session?.appState.currentRoom;
  const setup = session?.appState.localSetup;
  const inTable = !!(frame || room || local || setup);
  useEffect(() => {
    if (inTable) window.scrollTo(0, 0);
  }, [inTable]);

  return (
    <>
      <Header key={String(inTable)}
        muted={muted}
        onToggleMute={() => controller.current?.toggleMute()}
      />
      <main className={`app-main mx-auto w-full${inTable ? ' is-table-mode' : ''}`}>
        <div id="app-root" className="contents">
          {room && session ? <RoomTable room={room} realtime={session.realtime} game={session.appState.watching}
            frame={frame} muted={muted} /> : inTable ? <LocalRoom setup={setup} frame={frame} muted={muted}
            onLaunch={(id, players) => {
              setLocal(false);
              controller.current?.launchGame(id, players);
            }}
            onLeave={() => {
              setLocal(false);
              session?.closeLocal();
            }} /> : <Lobby session={online} onLocal={() => setLocal(true)} />}
        </div>
      </main>
      <Effects />
      {inTable && result && <RoundResult {...result} />}
    </>
  );
}
