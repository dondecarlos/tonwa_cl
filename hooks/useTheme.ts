'use client';

import { useContext } from 'react';
import { ThemeContext, type Theme, type ThemeContextValue } from '@/lib/theme-provider';

export function useTheme(): ThemeContextValue & { getCurrentTheme: () => Theme } {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme debe usarse dentro de <ThemeProvider>');
  return { ...ctx, getCurrentTheme: () => ctx.theme };
}
