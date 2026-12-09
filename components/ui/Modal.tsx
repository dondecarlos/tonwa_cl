'use client';

import { createContext, useContext, useEffect, useId, useRef, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from './cn';

const ModalContext = createContext<{ titleId: string; onClose: () => void } | null>(null);

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}

/** Usa <dialog> nativo con showModal(): trampa de foco, Escape y retorno de foco los gestiona el navegador. */
export function Modal({ open, onClose, children, className }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // clic en el backdrop
      }}
      className={cn(
        'm-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-zinc-200 bg-white p-0 text-zinc-900 shadow-xl backdrop:bg-black/50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100',
        className,
      )}
    >
      <ModalContext.Provider value={{ titleId, onClose }}>{open ? children : null}</ModalContext.Provider>
    </dialog>
  );
}

export function ModalHeader({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  const ctx = useContext(ModalContext);
  return (
    <div className={cn('flex items-start justify-between gap-4 border-b border-zinc-200 px-5 py-4 dark:border-zinc-800', className)} {...props}>
      <h2 id={ctx?.titleId} className="text-lg font-semibold">
        {children}
      </h2>
      <button
        type="button"
        onClick={ctx?.onClose}
        aria-label="Cerrar"
        className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:hover:bg-zinc-800"
      >
        <span aria-hidden="true">✕</span>
      </button>
    </div>
  );
}

export function ModalContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('px-5 py-4 text-sm', className)} {...props} />;
}

export function ModalFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex justify-end gap-2 border-t border-zinc-200 px-5 py-3 dark:border-zinc-800', className)} {...props} />;
}
