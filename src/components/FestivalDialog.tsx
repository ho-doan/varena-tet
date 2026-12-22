import { useEffect, useRef, type ReactNode } from 'react';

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
  return <dialog ref={ref} className={`festival-dialog${wide ? ' wide' : ''}`} aria-label={title}
    onCancel={onClose} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div>
      <header><h2>{title}</h2>
        <button type="button" className="icon-btn" aria-label="Đóng" onClick={onClose}>✕</button>
      </header>
      <div className="festival-content p-3 sm:p-5">{children}</div>
    </div>
  </dialog>;
}
