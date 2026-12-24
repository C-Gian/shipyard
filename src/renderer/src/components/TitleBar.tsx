import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Command } from '../../../shared/commands'
import { CreditWarning } from '@/components/CreditWarning'
import { Icon } from '@/components/Icon'
import { duration, useFormat } from '@/lib/format'
import { useMedia, useNow } from '@/lib/hooks'
import { useNavigation, type Route } from '@/lib/navigation'
import { run, useAppState } from '@/lib/state'
import { cn } from '@/lib/utils'

const shapes = {
  minimize: 'M0 5h10',
  maximize: 'M.5.5h9v9h-9z',
  restore: 'M2.500 2.500V.5h7v7h-2M.5 2.500h7v7h-7z',
  close: 'M0 0l10 10M10 0 0 10'
}

export function TitleBar() {
  const { t } = useTranslation()
  const { window, mode } = useAppState()
  const enlarged = window.maximized || window.fullScreen

  return (
    <header className="bar app-drag">
      <div className="brand">{t('app.name')}</div>
      {mode !== 'setup' && <Pages />}
      <div className={cn('flex flex-none app-no-drag', mode === 'setup' ? 'ml-auto' : 'ml-2 medium:ml-6')}>
        <WindowButton command="window/minimize" shape="minimize" label={t('window.minimize')} />
        <WindowButton
          command="window/toggle-maximize"
          shape={enlarged ? 'restore' : 'maximize'}
          label={t(enlarged ? 'window.restore' : 'window.maximize')}
        />
        <WindowButton command="window/close" shape="close" label={t('window.close')} />
      </div>
    </header>
  )
}

const homePages: Route['page'][] = ['home', 'add', 'edit']

function Pages() {
  const { t } = useTranslation()
  const format = useFormat()
  const { projects, credit, network } = useAppState()
  const { route, go } = useNavigation()
  const roomy = useMedia('(min-width: 1701px)')
  const down = network === 'offline' ? 0 : projects.filter(({ health }) => health.kind === 'down').length

  return (
    <>
      <nav aria-label={t('nav.label')} className="pages app-no-drag">
        <PageButton
          label={t('nav.home')}
          current={homePages.includes(route.page)}
          onClick={() => {
            go({ page: 'home' })
          }}
        >
          {down > 0 && <span className="text-down">{t('nav.down', { count: down })}</span>}
        </PageButton>
        <PageButton
          label={t('nav.credit')}
          current={route.page === 'credit'}
          onClick={() => {
            go({ page: 'credit' })
          }}
        >
          {credit.estimateCents !== null && (
            <span className={credit.level === 'red' ? 'text-down' : credit.level === 'amber' ? 'text-slow' : 'text-dim'}>
              {format.money(credit.estimateCents)}
            </span>
          )}
        </PageButton>
        <PageButton
          label={t('nav.settings')}
          current={route.page === 'settings'}
          onClick={() => {
            go({ page: 'settings', section: 'general' })
          }}
        />
      </nav>
      {roomy && <CreditWarning className="in-bar app-no-drag" />}
      <LastCheck />
    </>
  )
}

function PageButton({ label, current, onClick, children }: {
  label: string
  current: boolean
  onClick: () => void
  children?: ReactNode
}) {
  return (
    <button type="button" aria-current={current ? 'page' : undefined} className="page-link" onClick={onClick}>
      {label}
      {children}
    </button>
  )
}

/** When Shipyard last looked. Pressing it looks again. */
function LastCheck() {
  const { t } = useTranslation()
  const format = useFormat()
  const now = useNow()
  const { projects, network, checks } = useAppState()
  if (!projects.some(({ health }) => health.kind !== 'none')) return <span className="ml-auto" />
  const last = checks.lastAt === null ? null : new Date(checks.lastAt)
  const { amount, unit } = duration(last === null ? 0 : now - last.getTime())
  const text =
    network === 'offline'
      ? last === null
        ? t('checks.offline')
        : t('checks.lastAt', { time: format.time(last) })
      : last === null
        ? t('checks.running')
        : t('checks.ago', { amount: format.number(amount), unit: t(`unit.${unit}`) })

  return (
    <button
      type="button"
      title={t('checks.now')}
      aria-label={`${t('checks.now')}. ${text}`}
      disabled={checks.running}
      className="ml-auto flex h-10 flex-none items-center rounded-md px-2 text-[14px]/6 text-dim app-no-drag enabled:hover:text-ink"
      onClick={() => void run({ type: 'checks/run' })}
    >
      <Icon name="update" size={20} className="medium:hidden" />
      <span className="hidden medium:inline">{text}</span>
    </button>
  )
}

interface WindowButtonProps {
  command: Extract<Command['type'], `window/${string}`>
  shape: keyof typeof shapes
  label: string
}

function WindowButton({ command, shape, label }: WindowButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      // As in every Windows app, Tab skips these: Alt+F4 and Win+arrows do the same job.
      tabIndex={-1}
      className={cn('grid h-16 w-12 place-items-center', shape === 'close' ? 'hover:bg-win-close' : 'hover:bg-raised')}
      onClick={() => void run({ type: command })}
    >
      <svg width="10" height="10" fill="none" stroke="currentColor" aria-hidden="true">
        <path d={shapes[shape]} />
      </svg>
    </button>
  )
}
