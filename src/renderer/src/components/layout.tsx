import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { CommandError } from '../../../shared/commands'
import { Icon, type IconName } from '@/components/Icon'
import { cn } from '@/lib/utils'

export type Tone = 'normal' | 'slow' | 'down'
export const toneClass: Record<Tone, string> = { normal: '', slow: 'text-slow', down: 'text-down' }

export function Side({ children, label }: { children: ReactNode; label: string }) {
  return (
    <aside aria-label={label} className="side">
      {children}
    </aside>
  )
}

/** `focusable`: for pages with nothing to press inside, so that the arrows can scroll them. */
export function Main({ children, focusable = false }: { children: ReactNode; focusable?: boolean }) {
  return (
    <main tabIndex={focusable ? 0 : undefined} className="main scroll-y">
      {children}
    </main>
  )
}

export function Top({ title, about, tabs, actions }: {
  title: string
  about?: string
  tabs?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="top">
      <h1 title={title}>{title}</h1>
      {about !== undefined && <span className="about">{about}</span>}
      {tabs}
      {actions && <div className="actions">{actions}</div>}
    </div>
  )
}

/** The verdict, in words, and the sentence that says why. */
export function Say({ verdict, detail, tone = 'normal', children }: {
  verdict: string
  /** The second half of a long verdict, smaller. */
  detail?: string | undefined
  tone?: Tone
  children: ReactNode
}) {
  return (
    <div className="say">
      <h2 className={toneClass[tone]}>
        <span className="verdict block">{verdict}</span>
        {detail !== undefined && (
          <>
            {' '}
            <span className="mt-2 block text-[20px]/8 tracking-[-0.03em] wrap-anywhere large:text-[32px]/10">{detail}</span>
          </>
        )}
      </h2>
      <p>{children}</p>
    </div>
  )
}

/** The taller row of Settings. */
export function TwoLineRow({ icon, title, detail, selected, mark, onClick }: {
  icon: IconName
  title: string
  detail: string
  selected: boolean
  mark?: ReactNode
  onClick: () => void
}) {
  return (
    <button type="button" title={title} aria-current={selected || undefined} className="row two" onClick={onClick}>
      <Icon name={icon} />
      <span className="min-w-0">
        <span className="block truncate">{title}</span>
        <span className="block truncate text-[14px]/6 text-dim">{detail}</span>
      </span>
      {mark}
    </button>
  )
}

export function ErrorText({ error, className }: { error: CommandError | null; className?: string }) {
  const { t } = useTranslation()
  if (!error) return null
  return (
    <p role="alert" className={cn('text-[14px]/6 text-down', className)}>
      {t(`errors.${error}`)}
    </p>
  )
}

/** Empty pages: one sentence, one button. */
export function Blank({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="my-auto grid justify-items-start gap-6 pb-16">
      <h1 className="verdict">{title}</h1>
      <p className="max-w-[72ch] text-[20px]/8 text-dim">{text}</p>
      {children}
    </div>
  )
}
