// Fuente única de valores de diseño. Las clases Tailwind de components/ui usan la misma escala.
export const colors = {
  primary: { 50: '#ecfdf5', 100: '#d1fae5', 500: '#10b981', 600: '#059669', 700: '#047857' }, // emerald
  neutral: { 50: '#fafafa', 100: '#f4f4f5', 200: '#e4e4e7', 500: '#71717a', 800: '#27272a', 900: '#18181b', 950: '#09090b' }, // zinc
  success: { 50: '#f0fdf4', 500: '#22c55e', 700: '#15803d' }, // green
  alert: { 50: '#fef2f2', 500: '#ef4444', 700: '#b91c1c' }, // red
} as const;

export const spacing = {
  xs: '0.25rem',
  sm: '0.5rem',
  md: '1rem',
  lg: '1.5rem',
  xl: '2rem',
  '2xl': '3rem',
} as const;

export const typography = {
  xs: { size: '0.75rem', lineHeight: '1rem', weight: 400 },
  sm: { size: '0.875rem', lineHeight: '1.25rem', weight: 400 },
  md: { size: '1rem', lineHeight: '1.5rem', weight: 500 },
  lg: { size: '1.125rem', lineHeight: '1.75rem', weight: 600 },
  xl: { size: '1.25rem', lineHeight: '1.75rem', weight: 600 },
  '2xl': { size: '1.5rem', lineHeight: '2rem', weight: 700 },
} as const;

export const breakpoints = {
  sm: '640px',
  md: '768px',
  lg: '1024px',
  xl: '1280px',
  '2xl': '1536px',
} as const;

export type Colors = typeof colors;
export type SpacingKey = keyof typeof spacing;
export type TypographyKey = keyof typeof typography;
export type BreakpointKey = keyof typeof breakpoints;
