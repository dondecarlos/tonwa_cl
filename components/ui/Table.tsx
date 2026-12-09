import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { cn } from './cn';

export interface TableProps extends HTMLAttributes<HTMLTableElement> {
  /** Nombre accesible del contenedor con scroll horizontal. */
  label: string;
}

/** Scroll horizontal en móvil; el contenedor es enfocable para operarlo con teclado. */
export function Table({ label, className, ...props }: TableProps) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="w-full overflow-x-auto rounded-xl border border-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-zinc-800"
    >
      <table className={cn('w-full border-collapse text-left text-sm', className)} {...props} />
    </div>
  );
}

export function TableHeader({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn('bg-zinc-100 text-xs uppercase text-zinc-500 dark:bg-zinc-800', className)} {...props} />;
}

export function TableBody({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn('divide-y divide-zinc-200 dark:divide-zinc-800', className)} {...props} />;
}

export function TableRow({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn('hover:bg-zinc-50 dark:hover:bg-zinc-900', className)} {...props} />;
}

/** Celda de datos (td) o, con `header`, encabezado (th scope="col"). */
export function TableCell({ header, className, ...props }: { header?: boolean } & TdHTMLAttributes<HTMLTableCellElement> & ThHTMLAttributes<HTMLTableCellElement>) {
  const cls = cn('whitespace-nowrap px-4 py-2.5', header && 'font-semibold', className);
  return header ? <th scope="col" className={cls} {...props} /> : <td className={cls} {...props} />;
}
