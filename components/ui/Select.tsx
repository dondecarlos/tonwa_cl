import { useId, type SelectHTMLAttributes } from 'react';
import { cn } from './cn';
import { FormField, fieldControlClass, fieldDescribedBy } from './Input';

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> {
  label: string;
  hint?: string;
  error?: string;
  id?: string;
}

/** Select nativo: teclado y lectores de pantalla funcionan sin trabajo extra. Usar <option> como children. */
export function Select({ label, hint, error, id, className, children, ...props }: SelectProps) {
  const auto = useId();
  const fieldId = id ?? auto;
  return (
    <FormField id={fieldId} label={label} hint={hint} error={error}>
      <select
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={fieldDescribedBy(fieldId, error, hint)}
        className={cn(fieldControlClass, error ? 'border-red-500' : 'border-zinc-200 dark:border-zinc-700', className)}
        {...props}
      >
        {children}
      </select>
    </FormField>
  );
}
