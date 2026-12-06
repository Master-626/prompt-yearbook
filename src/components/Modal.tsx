import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { Locale } from '../types';
import { t } from '../i18n';
import { Icon } from './Icon';

export function Modal({ title, locale, onClose, children, wide = false, notice }: { title: string; locale: Locale; onClose: () => void; children: ReactNode; wide?: boolean; notice?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose); onCloseRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = ref.current;
    dialog?.showModal();
    const bodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { dialog?.close(); document.body.style.overflow = bodyOverflow; previous?.focus(); };
  }, []);
  return <dialog ref={ref} className={`modal ${wide ? 'modal-wide' : ''}`} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); onCloseRef.current(); }} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="modal-shell"><header className="modal-header"><h2 id={titleId}>{title}</h2><button className="icon-button" type="button" onClick={onClose} aria-label={t(locale, 'close')}><Icon name="close" /></button></header>{notice && <div className="modal-notice" role="status">{notice}</div>}<div className="modal-body">{children}</div></div>
  </dialog>;
}
