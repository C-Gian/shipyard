import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** A small action inside text or lists. */
export function LinkButton({ className, type = 'button', ...props }: ComponentProps<'button'>) {
  return (
    <button
      type={type}
      className={cn(
        'whitespace-nowrap underline decoration-control underline-offset-4 enabled:hover:decoration-ink disabled:cursor-not-allowed disabled:text-disabled',
        className
      )}
      {...props}
    />
  )
}
