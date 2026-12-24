import { useLayoutEffect, useState } from 'react';
import { arenaActions, arenaStore } from '../../state/arenaStore';
import { useArenaSelector } from '../../state/hooks';
import { BOT_NAMES, GAME_META, type GameId } from '../../game/engines/meta';
import { ConnectionStatus, type Room } from '../../game/network';
import { RoomTable, type RoomControls } from './RoomTable';
import type { TableFrame } from '../../game/table/TableSession';
import type { TableState } from '../../game/gameTypes';

export type LocalLaunch = (gameId: GameId, players?: Room['players']) => void;

export function LocalRoom({ onLaunch, onLeave, setup, frame, muted, previous }: {
  previous?: TableState | null;
  frame: TableFrame | null; muted: boolean;
  onLaunch: LocalLaunch; onLeave(): void; setup?: Pick<Room, 'gameId' | 'players'> | null;
}) {
  const { profile, betAmount, phomFish, phomProgressive, samInstantWin, tienLenRules } = useArenaSelector(s => s);
  const [gameId, setGame] = useState<GameId>(setup?.gameId ?? 'tienlen');
  const [chat, setChat] = useState<Room['chat']>([]);
  const botSetup = setup?.players.some(p => p.id === 'human') ? setup.players : undefined;
  const [players, setPlayers] = useState<Room['players']>(botSetup ?? [{
    name: profile.name, avatar: profile.avatar, chips: 0, id: 'human', position: 0, isBot: false,
    ready: true, autoReady: false, connected: true,
  }]);
  useLayoutEffect(() => {
    if (botSetup) setPlayers(botSetup);
  }, [botSetup]);
  const room: Room = {
    gameId, players, maxPlayers: GAME_META[gameId].maxPlayers, betAmount, phomFish, phomProgressive, samInstantWin,
    tienLenRules, hostId: 'human', chat, code: '', deal: 0,
  };
  const controls: RoomControls = {
    playerId: 'human', status: ConnectionStatus.Connected, clockOffset: 0,
    leaveRoom: onLeave,
    sendChat(text) {
      const sender = frame?.viewer ?? players.find(p => !p.isBot)!;
      const message = { id: crypto.randomUUID(), senderId: sender.id, sender: sender.name, ts: Date.now(), text };
      setChat(log => [...log.slice(-24), message]);
      return true;
    },
    changeGame(id, amount) {
      const limit = GAME_META[id].maxPlayers;
      if (players.some(p => p.position !== null && p.position >= limit)) {
        const sorted = players.filter(p => p.position !== null).sort((a, b) => a.position! - b.position!);
        setPlayers(players.map(p => p.position === null ? p : { ...p, position: sorted.indexOf(p) }));
      }
      setGame(id);
      arenaStore.dispatch(arenaActions.betChanged(amount));
    },
    chooseSeat(position) {
      setPlayers(players.map(p => p.isBot ? p : { ...p, position, ready: position !== null }));
    },
    addBot(position) {
      if (position === undefined || players.some(p => p.position === position)) return;
      const index = BOT_NAMES.findIndex((_, i) => !players.some(p => p.id === 'bot_' + i));
      setPlayers([...players, {
        id: 'bot_' + index, name: 'Bot ' + BOT_NAMES[index], position, chips: 0,
        isBot: true, ready: true, autoReady: true, connected: true,
      }]);
    },
    kick(id) { setPlayers(players.filter(p => p.id !== id)); },
    setReady(ready, autoReady) {
      setPlayers(players.map(p => p.isBot ? p : { ...p, ready, autoReady }));
    },
    setTienLenRules: rules => arenaStore.dispatch(arenaActions.tienLenRulesChanged(rules)),
    setSamInstantWin: value => arenaStore.dispatch(arenaActions.samInstantWinChanged(value)),
    setPhomFish: value => arenaStore.dispatch(arenaActions.phomFishChanged(value)),
    setPhomProgressive: value => arenaStore.dispatch(arenaActions.phomProgressiveChanged(value)),
    startGame() {
      const active = players.filter(p => p.ready && p.position !== null).sort((a, b) => a.position! - b.position!);
      if (active.length >= 2 && active.some(p => !p.isBot)) onLaunch(gameId, active);
    },
  };
  const result = previous?.phase === 'gameover' && previous.gameId === gameId ? previous : null;
  return <RoomTable room={room} realtime={controls} game={result} frame={frame} muted={muted} startPair={() => onLaunch(gameId)} />;
}
