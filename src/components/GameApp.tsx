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
    {splash || !account ? <Welcome splash={splash} /> : <ActiveTab key={account} account={account} />}
  </MotionProvider>;
}

// Only the newest tab may reconnect. Otherwise two open tabs keep taking
// the same server seat back from each other after each socket close.
function ActiveTab({ account }: { account: string }) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const key = 'arena_tab_v1:' + account;
    const id = crypto.randomUUID();
    function checkOwner() {
      if (localStorage.getItem(key) !== id) setActive(false);
    }
    function changed(event: StorageEvent) {
      if (event.key === key || event.key === null) checkOwner();
    }
    window.addEventListener('storage', changed);
    window.addEventListener('pageshow', checkOwner);
    localStorage.setItem(key, id);
    setActive(true);
    return () => {
      window.removeEventListener('storage', changed);
      window.removeEventListener('pageshow', checkOwner);
    };
  }, [account]);
  return active ? <Arena /> : <div className="modal-backdrop">
    <div className="modal-panel" role="status">
      <h2>Đang chơi ở tab khác</h2>
      <button className="btn-gold" onClick={() => location.reload()}>Chơi ở tab này</button>
    </div>
  </div>;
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
      {!inTable && <Header muted={muted} onToggleMute={() => controller.current?.toggleMute()} />}
      <main className={`app-main mx-auto w-full ${inTable
        ? 'is-table-mode h-dvh max-w-[1440px] overflow-clip overscroll-none px-[clamp(.625rem,2vw,1.5rem)] py-2.5'
        : 'max-w-[1280px] px-[clamp(1rem,3vw,2rem)] pt-6 pb-12'}`}>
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
