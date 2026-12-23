import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { WindowAction } from '../../../shared/ipc'
import { cn } from '@/lib/utils'

const shapes = {
  minimize: 'M0 5h10',
  maximize: 'M.5.5h9v9h-9z',
  restore: 'M.5 2.500h7v7h-7zM2.500 2.500v-2h7v7h-2',
  close: 'M0 0l10 10M10 0 0 10'
}

export function TitleBar() {
  const { t } = useTranslation()
  const [enlarged, setEnlarged] = useState(false)

  useEffect(() => {
    const api = window.shipyard.window
    void api.getState().then((state) => {
      setEnlarged(state.maximized || state.fullScreen)
    })
    return api.onStateChange((state) => {
      setEnlarged(state.maximized || state.fullScreen)
    })
  }, [])

  return (
    <header className="flex h-15 flex-none items-center whitespace-nowrap app-drag">
      <div className="mr-2 ml-4 text-[18px]/[24px] font-semibold tracking-[-0.01em] medium:mr-5 medium:ml-6 large:mr-8.5 large:ml-9">
        {t('app.name')}
      </div>
      <div className="ml-auto flex self-stretch app-no-drag">
        <WindowButton action="minimize" shape="minimize" label={t('window.minimize')} />
        <WindowButton
          action="toggle-maximize"
          shape={enlarged ? 'restore' : 'maximize'}
          label={t(enlarged ? 'window.restore' : 'window.maximize')}
        />
        <WindowButton action="close" shape="close" label={t('window.close')} />
      </div>
    </header>
  )
}

interface WindowButtonProps {
  action: WindowAction
  shape: keyof typeof shapes
  label: string
}

function WindowButton({ action, shape, label }: WindowButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      // As in every Windows app, Tab skips these: Alt+F4 and Win+arrows do the same job.
      tabIndex={-1}
      className={cn(
        'grid h-11 w-11.5 place-items-center',
        action === 'close' ? 'hover:bg-win-close' : 'hover:bg-row-selected'
      )}
      onClick={() => void window.shipyard.window.act(action)}
    >
      <svg width="10" height="10" fill="none" stroke="currentColor" aria-hidden="true">
        <path d={shapes[shape]} />
      </svg>
    </button>
  )
}
