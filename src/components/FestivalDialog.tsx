import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export function FestivalDialog({ title, children, onClose, wide = false }: {
  title: string;
  children: ReactNode;
  onClose(): void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return createPortal(<dialog ref={ref} className={`festival-dialog${wide ? ' wide' : ''}`} aria-label={title}
    onCancel={onClose} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div>
      <header className="px-[min(5%,20px)]! py-[min(3dvh,14px)]!"><h2 className="text-[clamp(1rem,6vw,23px)]!">{title}</h2>
        <button type="button" className="icon-btn shrink-0" aria-label="Đóng" onClick={onClose}>✕</button>
      </header>
      <div className="festival-content p-3 sm:p-5">{children}</div>
    </div>
  </dialog>, document.body);
}
