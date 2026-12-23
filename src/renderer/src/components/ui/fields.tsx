import { useId, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

const box =
  'w-full rounded-md border border-control outline-none placeholder:text-dim hover:border-dim focus:border-ink focus:ring-1 focus:ring-ink aria-invalid:border-down'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input autoComplete="off" spellCheck={false} className={cn(box, 'h-10.5 px-3.25', className)} {...props} />
}

export function TextArea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(box, 'scroll-y block min-h-42.5 resize-y px-3 py-2.5 leading-6.5', className)} {...props} />
}

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return (
    <span className="relative block min-w-0 flex-1">
      <select
        className={cn(box, 'block h-10.5 cursor-pointer appearance-none bg-bg pr-8 pl-3.25 text-ellipsis', className)}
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
        className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-dim"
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
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined }) => ReactNode
}

/** Label above, help or error below. The error says how to fix it. */
export function Field({ label, help, error, children }: FieldProps) {
  const id = useId()
  const below = error ?? help
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-dim">
        {label}
      </label>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': below ? `${id}-help` : undefined })}
      {below && (
        <p
          id={`${id}-help`}
          role={error ? 'alert' : undefined}
          className={cn('mt-1.5 text-[15px]/[21px]', error ? 'text-down' : 'text-dim')}
        >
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
  help?: ReactNode
}

/** A few options, all visible: type, status, language. */
export function Choice<T extends string>({ label, hideLabel, options, value, onChange, help }: ChoiceProps<T>) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id}>
      <span id={id} className={hideLabel ? 'sr-only' : 'mb-1.5 block text-dim'}>
        {label}
      </span>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            className="flex h-10 items-center gap-2.25 rounded-md border border-control px-3.25 whitespace-nowrap hover:bg-row-hover aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-primary-foreground aria-pressed:[&_svg]:text-primary-foreground"
            onClick={() => {
              onChange(option.value)
            }}
          >
            {option.icon}
            {option.label}
          </button>
        ))}
      </div>
      {help && <p className="mt-1.5 text-[15px]/[21px] text-dim">{help}</p>}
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
      className="group h-6.5 w-11.5 flex-none rounded-[13px] border border-control p-[3px] transition-colors duration-160 aria-checked:border-ink aria-checked:bg-ink"
      onClick={() => {
        onChange(!checked)
      }}
    >
      <span className="block size-4.5 rounded-full bg-dim transition-transform duration-160 ease-[cubic-bezier(.2,0,0,1)] group-aria-checked:translate-x-5 group-aria-checked:bg-primary-foreground" />
    </button>
  )
}
