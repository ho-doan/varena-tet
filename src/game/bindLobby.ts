import { PlayMode } from '../state/arena';
import { arenaActions, arenaStore } from '../state/arenaStore';
import { playSound } from './components/fx.js';

export function bindLobby(
  lobby: HTMLElement,
  launchGame: (gameId: string, mode: PlayMode) => void,
) {
  const modeButtons = lobby.querySelectorAll<HTMLButtonElement>('[data-mode]');
  const nameInput = lobby.querySelector<HTMLInputElement>('#input-player-name');
  const botField = lobby.querySelector<HTMLElement>('#bot-count-field');
  const botSelect = lobby.querySelector<HTMLSelectElement>('#select-bot-count');
  const betSelect = lobby.querySelector<HTMLSelectElement>('#select-bet');

  function syncSettings() {
    const { mode, profile, botCount, betAmount } = arenaStore.getState();
    modeButtons.forEach((button) => {
      const active = button.dataset.mode === mode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    if (botField) botField.hidden = mode !== 'bot';
    if (nameInput && document.activeElement !== nameInput) nameInput.value = profile.name;
    if (botSelect) botSelect.value = String(botCount);
    if (betSelect) betSelect.value = String(betAmount);
  }

  modeButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const mode = button.dataset.mode;
      if (mode !== PlayMode.Bot && mode !== PlayMode.LocalPair && mode !== PlayMode.Online) return;
      arenaStore.dispatch(arenaActions.modeChanged(mode));
      playSound('select');
    });
  });
  nameInput?.addEventListener('change', () => {
    arenaStore.dispatch(arenaActions.playerRenamed(nameInput.value));
    nameInput.value = arenaStore.getState().profile.name;
  });
  botSelect?.addEventListener('change', () => {
    arenaStore.dispatch(arenaActions.botCountChanged(Number(botSelect.value)));
  });
  betSelect?.addEventListener('change', () => {
    arenaStore.dispatch(arenaActions.betChanged(Number(betSelect.value)));
  });
  lobby.querySelectorAll<HTMLButtonElement>('[data-launch-game]').forEach((button) => {
    button.addEventListener('click', () => {
      const { launchGame: gameId } = button.dataset;
      if (gameId) launchGame(gameId, arenaStore.getState().mode);
    });
  });

  syncSettings();
  arenaStore.subscribe(syncSettings);
}
