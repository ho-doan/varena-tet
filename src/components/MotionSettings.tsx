import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { audio } from '../game/audio';

const storageKey = 'songbai52_motion_v1';
type Preference = 'system' | 'full' | 'reduce';
const Motion = createContext<{ reduced: boolean; openSettings: () => void } | null>(null);

export function useMotion() {
  const value = useContext(Motion);
  if (!value) throw new Error('Motion settings require a MotionProvider');
  return value;
}

function readPreference(): Preference | null {
  try {
    const value = localStorage.getItem(storageKey);
    if (value === 'system' || value === 'full' || value === 'reduce') return value;
  } catch {
    // Storage may be blocked. The choice still works for this session.
  }
  return null;
}

export function MotionProvider({ children }: { children: ReactNode }) {
  // Keep the static page still until we know both the system and game settings.
  const [systemReduced, setSystemReduced] = useState(true);
  const [preference, setPreference] = useState<Preference>('system');
  const [panel, setPanel] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const reduced = preference === 'system' ? systemReduced : preference === 'reduce';

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const saved = readPreference();
    if (saved) setPreference(saved);
    const sync = () => setSystemReduced(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (panel) dialog.current?.showModal();
  }, [panel]);

  function choose(value: Preference) {
    setPreference(value);
    try {
      localStorage.setItem(storageKey, value);
    } catch {
      // Keep the in-memory preference.
    }
  }

  return (
    <Motion.Provider value={{ reduced, openSettings: () => setPanel(true) }}>
      <div className="contents" data-motion={reduced ? 'reduce' : 'full'}>
        {children}
        {panel && (
          <dialog ref={dialog} className="modal-panel motion-dialog" aria-labelledby="motion-title"
            aria-describedby="motion-description" onClose={() => setPanel(false)}>
            <h2 id="motion-title">Hiệu ứng và âm thanh</h2>
            <p id="motion-description">Cài đặt được lưu trên trình duyệt này.</p>
            <form method="dialog">
              <label htmlFor="motion-mode" className="mb-1 block">Chuyển động</label>
              <select id="motion-mode" className="form-select" aria-label="Chế độ chuyển động" value={preference}
                onChange={event => choose(event.target.value as Preference)}>
                <option value="system">Theo hệ thống ({systemReduced ? 'đang giảm' : 'đang bật'})</option>
                <option value="full">Luôn bật hiệu ứng</option>
                <option value="reduce">Giảm chuyển động</option>
              </select>
              <div className="mt-3 divide-y divide-current/15">
                {(['music', 'voice'] as const).map(channel => (
                  <label key={channel} className="flex min-h-11 cursor-pointer items-center justify-between gap-2">
                    {channel === 'music' ? (
                      <span>Nhạc nền<small className="block">Nhịp xuân ở sảnh · Bossa Antigua trong ván</small></span>
                    ) : (
                      <span>Lời thoại khi đánh bài<small className="block">Thùy Duyên · Nữ miền Nam</small></span>
                    )}
                    <input type="checkbox" className="size-5 accent-amber-500" defaultChecked={audio.table.settings[channel]}
                      onChange={event => audio.table.setEnabled(channel, event.target.checked)} />
                  </label>
                ))}
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <small className="block text-xs leading-relaxed [&_a]:text-amber-200!">
                  <a className="underline" href="https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1700069"
                    target="_blank" rel="noreferrer">Bossa Antigua</a> · Kevin MacLeod ·{' '}
                  <a className="underline" href="https://creativecommons.org/licenses/by/4.0/"
                    target="_blank" rel="noreferrer">CC BY 4.0</a>
                  <br />Trích đoạn lặp, hạ một bán âm.
                </small>
                <button className="btn-gold px-3.5!">Xong</button>
              </div>
            </form>
          </dialog>
        )}
      </div>
    </Motion.Provider>
  );
}
