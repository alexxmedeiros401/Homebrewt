import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function ForumDialog({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    d.querySelector<HTMLElement>('[data-focus]')?.focus();
    return () => d.close();
  }, []);
  return (
    <dialog
      className="forum-dialog"
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="sheet-inner">
        <div className="spread sheet-head">
          <h2>{title}</h2>
          <button onClick={close} aria-label="Close" className="chromeicon">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
