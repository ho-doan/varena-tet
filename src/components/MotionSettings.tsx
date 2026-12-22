import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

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
  const [panel, setPanel] = useState<'prompt' | 'settings' | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const reduced = preference === 'system' ? systemReduced : preference === 'reduce';

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const saved = readPreference();
    if (saved) setPreference(saved);
    else if (media.matches) setPanel('prompt');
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

  const asking = panel === 'prompt';
  return (
    <Motion.Provider value={{ reduced, openSettings: () => setPanel('settings') }}>
      <div className="contents" data-motion={reduced ? 'reduce' : 'full'}>
        {children}
        {panel && (
          <dialog ref={dialog} className="modal-panel motion-dialog" aria-labelledby="motion-title"
            aria-describedby="motion-description" onClose={() => setPanel(null)}
            onCancel={() => { if (asking) choose('system'); }}>
            <h2 id="motion-title">{asking ? 'Bật hiệu ứng chuyển động?' : 'Hiệu ứng chuyển động'}</h2>
            <p id="motion-description">
              {asking
                ? 'Thiết bị đang giảm chuyển động. Bạn có muốn bật hoa rơi, logo xoay và hiệu ứng chia bài riêng cho trò chơi này không?'
                : 'Lựa chọn này chỉ áp dụng cho trò chơi trên trình duyệt này.'}
            </p>
            <form method="dialog">
              {!asking && (
                <select className="form-select" aria-label="Chế độ chuyển động" value={preference}
                  onChange={event => choose(event.target.value as Preference)}>
                  <option value="system">Theo hệ thống ({systemReduced ? 'đang giảm' : 'đang bật'})</option>
                  <option value="full">Luôn bật hiệu ứng</option>
                  <option value="reduce">Giảm chuyển động</option>
                </select>
              )}
              <div className="modal-actions">
                {asking && <button className="btn-ghost" onClick={() => choose('system')}>Giữ nguyên</button>}
                <button className="btn-gold" onClick={() => { if (asking) choose('full'); }}>
                  {asking ? 'Bật hiệu ứng' : 'Xong'}
                </button>
              </div>
            </form>
          </dialog>
        )}
      </div>
    </Motion.Provider>
  );
}
