import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

interface ButtonProps extends ComponentProps<'button'> {
  /** Only one primary button for each area. */
  primary?: boolean
}

export function Button({ primary = false, className, type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex h-9.5 items-center justify-center gap-2 rounded-md border px-3.75 whitespace-nowrap transition-colors duration-120',
        'disabled:cursor-not-allowed disabled:border-line disabled:bg-transparent disabled:font-normal disabled:text-disabled',
        primary
          ? 'border-ink bg-ink font-medium text-primary-foreground enabled:hover:bg-white'
          : 'border-control enabled:hover:border-dim enabled:hover:bg-button-hover enabled:active:bg-row-selected',
        className
      )}
      {...props}
    />
  )
}
