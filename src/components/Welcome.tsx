import { useState, type SubmitEvent } from 'react';
import { AVATAR_FILES } from '../game/components/constants';
import { accountId, authenticate } from '../state/accounts';
import { accountState, arenaActions, arenaStore } from '../state/arenaStore';
import { loadProfile } from '../state/playerStorage';
import { audio } from '../game/audio';
import { SoundButton } from './Header';

const inviteKey = import.meta.env.PUBLIC_INVITE_KEY?.trim() || 'TET2026';
const characters = ['An Nhiên', 'Minh Quân', 'Bảo Ngọc', 'Hoàng Long', 'Thảo Vy'];

function AccountForm() {
  const [register, setRegister] = useState(false);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [savedAvatar, setSavedAvatar] = useState(0);
  const selected = avatar ?? (register ? 0 : savedAvatar);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const password = String(new FormData(event.currentTarget).get('password'));
    setError('');
    setBusy(true);
    try {
      const account = await authenticate(name, password, register);
      const state = accountState(account);
      state.profile = { ...state.profile, avatar: selected, name: register ? name.trim() : state.profile.name };
      arenaStore.dispatch(arenaActions.accountChanged(state));
    } catch (e) {
      setError(e instanceof Error && !(e instanceof DOMException) ? e.message : 'Hãy cho phép lưu dữ liệu trên trình duyệt này.');
      setBusy(false);
    }
  }

  return <form className="welcome-account max-[320px]:px-[5%]!" aria-label={register ? 'Đăng ký' : 'Đăng nhập'} onSubmit={submit}>
    <div className="welcome-switch max-[320px]:[&>button]:text-sm!">
      {['Đăng nhập', 'Đăng ký'].map((label, i) => <button key={label} type="button" disabled={busy}
        aria-pressed={register === !!i} onClick={() => { setRegister(!!i); setError(''); }}>{label}</button>)}
    </div>
    <label>Tên tài khoản
      <input required autoFocus maxLength={20} autoComplete="username" disabled={busy}
        value={name} placeholder="Nhập tên của bạn" onChange={event => {
          const value = event.currentTarget.value;
          setName(value);
          try {
            setSavedAvatar(loadProfile(accountId(value)).avatar);
          } catch { setSavedAvatar(0); }
        }} />
    </label>
    <label>Mật khẩu
      <input key={String(register)} name="password" type="password" required minLength={6} maxLength={128}
        autoComplete={register ? 'new-password' : 'current-password'} disabled={busy} placeholder="Ít nhất 6 ký tự" />
    </label>
    <fieldset disabled={busy}>
      <legend>Chọn nhân vật <strong>{characters[selected]}</strong></legend>
      <div className="welcome-avatars">
        {AVATAR_FILES.map((src, index) => <label key={src}>
          <input type="radio" name="avatar" aria-label={characters[index]} checked={selected === index}
            onChange={() => setAvatar(index)} />
          <img src={src} alt="" />
        </label>)}
      </div>
    </fieldset>
    {error && <div role="alert">{error}</div>}
    <button className="welcome-submit" disabled={busy}>{busy ? 'Vui lòng đợi…' : register ? 'Đăng ký và vào sảnh' : 'Vào sảnh'}</button>
    <small>Tài khoản được lưu trên trình duyệt này.</small>
  </form>;
}

function Envelope({ onUnlock }: { onUnlock(): void }) {
  const [open, setOpen] = useState(false);
  const [invalid, setInvalid] = useState(false);

  return <div className={`lixi${open ? ' is-open' : ''}`}>
    <div className="lixi-back" />
    <div className="lixi-flap" />
    {open && <form className="lixi-note max-[360px]:gap-3! max-[360px]:px-[6%]!" onSubmit={event => {
      event.preventDefault();
      const key = event.currentTarget.elements.namedItem('key') as HTMLInputElement;
      if (key.value.trim() === inviteKey) return onUnlock();
      setInvalid(true);
      key.select();
    }}>
      <label className="text-[min(7.5vw,27px)]!" htmlFor="invite-key">Nhập key lì xì</label>
      <input autoFocus required id="invite-key" name="key" autoComplete="off" spellCheck={false}
        placeholder="Mã mời của bạn" aria-invalid={invalid} onChange={() => setInvalid(false)} />
      {invalid && <div role="alert">Key chưa đúng. Bạn thử lại nhé!</div>}
      <button className="welcome-submit">Tiếp tục <span aria-hidden="true">→</span></button>
    </form>}
    <div className="lixi-front" />
    {!open && <button className="lixi-open" type="button" onClick={() => setOpen(true)}>
      <span className="lixi-seal" aria-hidden="true">Lộc</span>
      <span className="lixi-hint">Chạm để mở lì xì</span>
    </button>}
  </div>;
}

export function Welcome({ splash }: { splash: boolean }) {
  const [unlocked, setUnlocked] = useState(false);
  const [muted, setMuted] = useState(audio.muted);
  const stage = splash ? 'splash' : unlocked ? 'account' : 'invite';
  return <main className="welcome max-[320px]:px-[4%]! [@media(max-height:450px)]:py-[5dvh]!" data-stage={stage}>
    <div className="welcome-scene" aria-hidden="true">
      <div className="welcome-sky" />
      <div className="welcome-sky mirrored" />
      <div className="welcome-hills" />
    </div>
    {!splash && <div className="welcome-sound">
      <SoundButton muted={muted} onToggleMute={() => setMuted(audio.toggleMute())} />
    </div>}
    <div className="welcome-title">
      <h1 className="max-[320px]:text-[15vw]!">Tết Tụ Tập</h1>
      <p className="whitespace-nowrap">Xuân an lành</p>
    </div>
    {!splash && (unlocked ? <AccountForm /> : <Envelope onUnlock={() => setUnlocked(true)} />)}
  </main>;
}
