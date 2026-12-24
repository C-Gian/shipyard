import { useId, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

const box =
  'w-full rounded-md border border-control bg-surface placeholder:text-dim focus:outline-2 focus:outline-offset-0 focus:outline-ink aria-invalid:border-2 aria-invalid:border-down'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input autoComplete="off" spellCheck={false} className={cn(box, 'h-12 px-4', className)} {...props} />
}

export function TextArea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(box, 'scroll-y block resize-none p-4 leading-6', className)} {...props} />
}

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return (
    <span className="relative block min-w-0 flex-1">
      <select
        className={cn(box, 'block h-12 cursor-pointer appearance-none pr-10 pl-4 text-ellipsis', className)}
        {...props}
      />
      <svg
        width="12"
        height="12"
        viewBox="0 0 12 12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-dim"
      >
        <path d="m2 4 4 4 4-4" />
      </svg>
    </span>
  )
}

interface FieldProps {
  label: string
  help?: ReactNode
  error?: string | null | undefined
  className?: string
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined }) => ReactNode
}

/** Label above, help or error below. The error says how to fix it. */
export function Field({ label, help, error, className, children }: FieldProps) {
  const id = useId()
  const below = error ?? help
  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className="mb-2 block">
        {label}
      </label>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': below ? `${id}-help` : undefined })}
      {below && (
        <p id={`${id}-help`} role={error ? 'alert' : undefined} className={cn('mt-2 text-[14px]/6', error ? 'text-down' : 'text-dim')}>
          {below}
        </p>
      )}
    </div>
  )
}

interface ChoiceProps<T extends string> {
  label: string
  hideLabel?: boolean
  options: readonly { value: T; label: string; icon?: ReactNode }[]
  value: T
  onChange: (value: T) => void
}

/** A few options, all visible: type, status, language. */
export function Choice<T extends string>({ label, hideLabel, options, value, onChange }: ChoiceProps<T>) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id} className="min-w-0">
      <span id={id} className={hideLabel ? 'sr-only' : 'mb-2 block'}>
        {label}
      </span>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            className="flex h-12 items-center gap-2 rounded-pill bg-surface px-4 whitespace-nowrap transition-colors duration-120 hover:bg-raised aria-pressed:bg-ink aria-pressed:text-primary-foreground"
            onClick={() => {
              onChange(option.value)
            }}
          >
            {option.icon}
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}

interface SwitchProps {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}

export function Switch({ label, checked, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      className="group h-8 w-14 flex-none rounded-pill border border-control bg-raised p-[3px] transition-colors duration-160 aria-checked:border-ink aria-checked:bg-ink"
      onClick={() => {
        onChange(!checked)
      }}
    >
      <span className="block size-6 rounded-full bg-dim transition-transform duration-160 ease-[cubic-bezier(.2,0,0,1)] group-aria-checked:translate-x-6 group-aria-checked:bg-primary-foreground" />
    </button>
  )
}
