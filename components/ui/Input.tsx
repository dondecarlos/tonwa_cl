import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn, focusRing } from './cn';

export interface FormFieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}

/** Patrón de campo: label + control + ayuda/error enlazados por id. */
export function FormField({ id, label, hint, error, children }: FormFieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-red-700 dark:text-red-400">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-zinc-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export const fieldControlClass = cn(
  'h-10 w-full rounded-xl border bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 disabled:opacity-50 dark:bg-zinc-900 dark:text-zinc-100',
  focusRing,
);

export function fieldDescribedBy(id: string, error?: string, hint?: string) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string;
  hint?: string;
  error?: string;
  id?: string;
}

export function Input({ label, hint, error, id, className, ...props }: InputProps) {
  const auto = useId();
  const fieldId = id ?? auto;
  return (
    <FormField id={fieldId} label={label} hint={hint} error={error}>
      <input
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={fieldDescribedBy(fieldId, error, hint)}
        className={cn(
          fieldControlClass,
          error ? 'border-red-500' : 'border-zinc-200 dark:border-zinc-700',
          className,
        )}
        {...props}
      />
    </FormField>
  );
}
