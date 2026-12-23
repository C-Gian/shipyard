import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { Command } from '../../../shared/commands'
import type { HealthKind } from '../../../shared/serverHealth'
import { HealthMark } from '@/components/HealthMark'
import { Icon } from '@/components/Icon'
import { Button } from '@/components/ui/button'
import { useEscape } from '@/lib/hooks'
import { useNavigation, type Route } from '@/lib/navigation'
import { run, useAppState } from '@/lib/state'
import { cn } from '@/lib/utils'

const shapes = {
  minimize: 'M0 5h10',
  maximize: 'M.5.5h9v9h-9z',
  restore: 'M.5 2.500h7v7h-7zM2.500 2.500v-2h7v7h-2',
  close: 'M0 0l10 10M10 0 0 10'
}

export function TitleBar() {
  const { t } = useTranslation()
  const { window, mode } = useAppState()
  const enlarged = window.maximized || window.fullScreen

  return (
    <header className="flex h-15 flex-none items-center whitespace-nowrap app-drag">
      <div className="mr-2 ml-4 text-[18px]/[24px] font-semibold tracking-[-0.01em] medium:mr-5 medium:ml-6 large:mr-8.5 large:ml-9">
        {t('app.name')}
      </div>
      {mode !== 'setup' && <Pages />}
      <div className={cn('flex flex-none self-stretch app-no-drag', mode === 'setup' && 'ml-auto')}>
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
const serverPages: Route['page'][] = ['servers', 'server-form']

function Pages() {
  const { t } = useTranslation()
  const { projects, credit, connections, mode, sync } = useAppState()
  const { route, go } = useNavigation()
  const down = projects.some(({ health }) => health.kind === 'down')
  const attention =
    sync.conflicts.length > 0 ||
    (mode === 'real' && Object.values(connections.tokens).some(({ status }) => status === 'rejected'))

  return (
    <>
      <nav aria-label={t('nav.label')} className="flex app-no-drag">
        <PageButton
          label={t('nav.home')}
          current={homePages.includes(route.page)}
          mark={down ? 'down' : null}
          onClick={() => {
            go({ page: 'home' })
          }}
        />
        <PageButton
          label={t('nav.servers')}
          current={serverPages.includes(route.page)}
          mark={null}
          onClick={() => {
            go({ page: 'servers', serverId: null })
          }}
        />
        <PageButton
          label={t('nav.credit')}
          current={route.page === 'credit'}
          mark={credit.level === 'red' ? 'down' : credit.level === 'amber' ? 'slow' : null}
          onClick={() => {
            go({ page: 'credit' })
          }}
        />
        <PageButton
          label={t('nav.settings')}
          current={route.page === 'settings'}
          mark={attention ? 'slow' : null}
          onClick={() => {
            go({ page: 'settings', section: 'general' })
          }}
        />
      </nav>
      <Search />
      <Button
        aria-label={t('form.addProject')}
        className="mr-1.5 ml-2 w-9.5 px-0 app-no-drag medium:mr-3 medium:ml-2.5 medium:w-auto medium:px-3.75"
        onClick={() => {
          go({ page: 'add', repository: null })
        }}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <path d="M8 2v12M2 8h12" />
        </svg>
        <span className="hidden medium:inline">{t('form.addProject')}</span>
      </Button>
    </>
  )
}

interface PageButtonProps {
  label: string
  current: boolean
  mark: HealthKind | null
  onClick: () => void
}

function PageButton({ label, current, mark, onClick }: PageButtonProps) {
  return (
    <button
      type="button"
      aria-current={current ? 'page' : undefined}
      className="relative h-15 px-2.25 text-dim hover:text-ink focus-visible:-outline-offset-8 aria-[current]:text-ink medium:px-2.75 large:px-3.25"
      onClick={onClick}
    >
      {label}
      {mark && <HealthMark kind={mark} className="absolute top-5 right-0.75 size-1.75" />}
      {current && (
        <span className="absolute inset-x-2.25 top-0 h-0.5 bg-ink medium:inset-x-2.75 large:inset-x-3.25" />
      )}
    </button>
  )
}

function Search() {
  const { t } = useTranslation()
  const { query, setQuery } = useNavigation()
  const input = useRef<HTMLInputElement>(null)
  const filled = query !== ''

  useEffect(() => {
    const focus = (event: KeyboardEvent): void => {
      const typing = event.target instanceof HTMLElement && event.target.matches('input, textarea, select')
      if (event.key !== '/' || typing || event.ctrlKey || event.altKey) return
      event.preventDefault()
      input.current?.focus()
    }
    addEventListener('keydown', focus)
    return () => {
      removeEventListener('keydown', focus)
    }
  }, [])

  useEscape(() => {
    setQuery('')
    input.current?.blur()
  }, filled)

  return (
    <label
      className={cn(
        'group relative ml-auto flex h-9.5 min-w-9.5 shrink items-center gap-2.5 rounded-md border border-control px-2 text-dim app-no-drag',
        'hover:border-dim has-focus:w-37.5 has-focus:border-ink has-focus:ring-1 has-focus:ring-ink',
        'medium:w-50 medium:px-3 medium:has-focus:w-50 large:w-67.5 large:has-focus:w-67.5',
        filled ? 'w-37.5' : 'w-9.5'
      )}
    >
      <Icon name="search" size={20} />
      <input
        ref={input}
        value={query}
        placeholder={t('search.projects')}
        aria-label={t('search.projects')}
        spellCheck={false}
        className={cn(
          'min-w-0 flex-1 text-ink outline-none placeholder:text-dim group-has-focus:opacity-100 medium:opacity-100',
          !filled && 'opacity-0'
        )}
        onChange={(event) => {
          setQuery(event.target.value)
        }}
      />
      <kbd className="hidden font-sans text-[14px]/[20px] medium:inline">{'/'}</kbd>
    </label>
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
      className={cn(
        'grid h-11 w-11.5 place-items-center',
        shape === 'close' ? 'hover:bg-win-close' : 'hover:bg-row-selected'
      )}
      onClick={() => void run({ type: command })}
    >
      <svg width="10" height="10" fill="none" stroke="currentColor" aria-hidden="true">
        <path d={shapes[shape]} />
      </svg>
    </button>
  )
}
