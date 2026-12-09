import type { HTMLAttributes } from 'react';
import { cn } from './cn';

const variants = {
  primary: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  success: 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300',
  alert: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
} as const;

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: keyof typeof variants;
}

export function Badge({ variant = 'primary', className, ...props }: BadgeProps) {
  return (
    <span
      className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium', variants[variant], className)}
      {...props}
    />
  );
}
