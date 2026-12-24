import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

interface ButtonProps extends ComponentProps<'button'> {
  /** Only one primary button for each area. */
  primary?: boolean
  small?: boolean
}

export function Button({ primary = false, small = false, className, type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex flex-none items-center justify-center gap-2 rounded-pill whitespace-nowrap transition-colors duration-120',
        'disabled:cursor-not-allowed disabled:bg-raised disabled:font-normal disabled:text-dim',
        small ? 'h-10 px-4' : 'h-12 px-4 large:px-6',
        primary
          ? 'bg-ink font-medium text-primary-foreground enabled:hover:bg-white'
          : 'bg-raised enabled:hover:bg-raised-hover',
        className
      )}
      {...props}
    />
  )
}
