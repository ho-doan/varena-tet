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
            <h2 id="motion-title">Hiệu ứng chuyển động</h2>
            <p id="motion-description">Lựa chọn này chỉ áp dụng cho trò chơi trên trình duyệt này.</p>
            <form method="dialog">
              <select className="form-select" aria-label="Chế độ chuyển động" value={preference}
                onChange={event => choose(event.target.value as Preference)}>
                <option value="system">Theo hệ thống ({systemReduced ? 'đang giảm' : 'đang bật'})</option>
                <option value="full">Luôn bật hiệu ứng</option>
                <option value="reduce">Giảm chuyển động</option>
              </select>
              <div className="modal-actions">
                <button className="btn-gold">Xong</button>
              </div>
            </form>
          </dialog>
        )}
      </div>
    </Motion.Provider>
  );
}
