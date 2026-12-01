import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cx } from '../utils/cx'

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
  label: string
  children: ReactNode
  variant?: 'ghost' | 'soft' | 'accent' | 'danger'
  size?: 'sm' | 'md'
  active?: boolean
}

const BASE =
  'inline-flex shrink-0 items-center justify-center rounded-lg outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-brand-500/70 focus-visible:ring-offset-1 focus-visible:ring-offset-white dark:focus-visible:ring-offset-ink-900 disabled:pointer-events-none disabled:opacity-40'

const VARIANTS = {
  ghost:
    'text-ink-500 hover:bg-ink-100 hover:text-ink-900 dark:text-ink-400 dark:hover:bg-ink-800 dark:hover:text-ink-100',
  soft:
    'border border-ink-200 text-ink-600 hover:bg-ink-100 hover:text-ink-900 dark:border-ink-700 dark:text-ink-300 dark:hover:bg-ink-800 dark:hover:text-ink-100',
  accent:
    'bg-brand-600 text-white shadow-sm hover:bg-brand-500 active:bg-brand-700 dark:bg-brand-500 dark:hover:bg-brand-400',
  danger:
    'text-danger-600 hover:bg-danger-50 hover:text-danger-700 dark:text-danger-400 dark:hover:bg-danger-500/10 dark:hover:text-danger-300',
}

const SIZES = {
  sm: 'h-7 w-7',
  md: 'h-8 w-8',
}

export function IconButton({
  label,
  children,
  className,
  variant = 'ghost',
  size = 'md',
  active = false,
  type = 'button',
  title,
  ...rest
}: Readonly<IconButtonProps>) {
  return (
    <button
      type={type}
      aria-label={label}
      aria-pressed={active || undefined}
      title={title ?? label}
      className={cx(
        BASE,
        SIZES[size],
        VARIANTS[variant],
        active &&
          'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300',
        className
      )}
      {...rest}
    >
      {children}
    </button>
  )
}
