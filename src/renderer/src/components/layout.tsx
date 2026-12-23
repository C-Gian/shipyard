import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { CommandError } from '../../../shared/commands'
import { cn } from '@/lib/utils'

export function Side({ children, className, label }: { children: ReactNode; className?: string; label: string }) {
  return (
    <aside
      aria-label={label}
      className={cn('flex min-h-0 w-66 flex-none flex-col border-r border-line medium:w-80 large:w-98 wide:w-110', className)}
    >
      {children}
    </aside>
  )
}

interface MainProps {
  children: ReactNode
  /** Credit and Servers use more of a big screen. */
  wide?: boolean
  /** For pages with nothing to press inside: the arrows can then scroll them. */
  focusable?: boolean
}

export function Main({ children, wide = false, focusable = false }: MainProps) {
  return (
    <main
      tabIndex={focusable ? 0 : undefined}
      className={cn(
        'enter scroll-y flex -outline-offset-2 min-w-0 flex-1 flex-col px-6 pt-3.5 pb-6 medium:px-8 medium:pt-5 large:pr-12 large:pl-13 wide:px-16',
        wide && 'wide:*:w-full wide:*:max-w-450'
      )}
    >
      {children}
    </main>
  )
}

export function PageTitle({ icon, title, detail, actions }: {
  icon?: ReactNode
  title: string
  detail?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {icon}
      <h1 className="text-[34px]/[40px] tracking-[-0.035em] wrap-anywhere">{title}</h1>
      {detail !== undefined && <span className="text-dim">{detail}</span>}
      {actions && <div className="flex w-full flex-wrap gap-2 medium:ml-auto medium:w-auto">{actions}</div>}
    </div>
  )
}

/** The huge number, and the sentence that explains it. */
export function Headline({ children, text }: { children: ReactNode; text: ReactNode }) {
  return (
    <div className="mt-3.5 flex flex-col items-start gap-x-8 gap-y-3 medium:mt-5 medium:flex-row medium:items-baseline-last">
      {children}
      <p className="max-w-[42ch] text-[18px]/[27px] text-pretty text-text">{text}</p>
    </div>
  )
}

interface BigNumberProps {
  children: ReactNode
  unit?: string
  tone?: 'normal' | 'down' | 'slow' | 'dim'
}

const tones = { normal: '', down: 'text-down', slow: 'text-slow', dim: 'text-dim' }

export function BigNumber({ children, unit, tone = 'normal' }: BigNumberProps) {
  return (
    <strong
      className={cn(
        'text-[80px]/[70px] font-light tracking-[-0.07em] whitespace-nowrap medium:text-[92px]/[82px] large:text-[112px]/[96px]',
        tones[tone]
      )}
    >
      {children}
      {unit !== undefined && (
        <small className={cn('ml-2 text-[30px]/[1] tracking-[-0.02em]', tone === 'down' ? '' : 'text-dim')}>{unit}</small>
      )}
    </strong>
  )
}

export function BigWord({ children, tone = 'normal' }: { children: ReactNode; tone?: 'normal' | 'dim' }) {
  return (
    <strong
      className={cn(
        'text-[48px]/[52px] font-light tracking-[-0.05em] medium:text-[64px]/[68px] medium:whitespace-nowrap',
        tones[tone]
      )}
    >
      {children}
    </strong>
  )
}

export function Facts({ items, className }: { items: readonly (readonly [string, ReactNode])[]; className?: string }) {
  return (
    <dl className={className}>
      {items.map(([name, value]) => (
        <div key={name} className="flex justify-between gap-4 py-1">
          <dt className="text-dim">{name}</dt>
          <dd className="text-right wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function ErrorText({ error }: { error: CommandError | null }) {
  const { t } = useTranslation()
  if (!error) return null
  return (
    <p role="alert" className="text-[15px]/[21px] text-down">
      {t(`errors.${error}`)}
    </p>
  )
}

/** Empty pages: one sentence, one button. */
export function Hero({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="my-auto max-w-155 pb-5 medium:pb-15">
      <h1 className="text-[38px]/[42px] tracking-[-0.05em] text-balance medium:text-[52px]/[56px]">{title}</h1>
      <p className="mt-3.5 mb-5.5 max-w-[46ch] text-[18px]/[27px] text-text">{text}</p>
      {children}
    </div>
  )
}
