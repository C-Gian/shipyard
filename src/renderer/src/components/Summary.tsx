import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/Icon'
import { duration, useFormat } from '@/lib/format'
import { useNow } from '@/lib/hooks'
import { run, useAppState } from '@/lib/state'

const big = 'text-[44px]/[46px] font-light tracking-[-0.06em] medium:text-[52px]/[52px]'
const word = 'text-[40px]/[46px] font-light tracking-[-0.05em] medium:text-[40px]/[52px]'

/** How many are alive, and when Shipyard last looked. */
export function Summary() {
  const { t } = useTranslation()
  const format = useFormat()
  const now = useNow()
  const { projects, network, checks } = useAppState()
  const monitored = projects.filter(({ health }) => health.kind !== 'none')
  const alive = monitored.filter(({ health }) => health.kind === 'online' || health.kind === 'slow').length
  const last = checks.lastAt === null ? null : new Date(checks.lastAt)

  const checkNow = monitored.length > 0 && (
    <button
      type="button"
      aria-label={t('summary.checkNow')}
      title={t('summary.checkNow')}
      disabled={checks.running}
      className="group -mr-1.5 ml-auto grid size-7.5 flex-none place-items-center self-center rounded-md enabled:hover:bg-row-hover"
      onClick={() => void run({ type: 'checks/run' })}
    >
      <Icon name="update" size={20} className="group-enabled:group-hover:text-ink group-disabled:text-control" />
    </button>
  )

  let content
  if (projects.length === 0) content = <strong className={word}>{t('summary.noProjects')}</strong>
  else if (network === 'offline')
    content = (
      <>
        <strong className={word}>{t('summary.offline')}</strong>
        <span className="text-dim tabular-nums">
          {last ? t('summary.offlineSince', { time: format.time(last) }) : t('summary.offlineNever')}
        </span>
      </>
    )
  else if (monitored.length === 0)
    content = (
      <>
        <strong className={big}>{projects.length}</strong>
        <span className="text-dim">{t('summary.nothingMonitored')}</span>
      </>
    )
  else if (last === null)
    content = (
      <>
        <strong className={`${big} text-dim`}>{`–/${monitored.length}`}</strong>
        <span className="text-dim">{checks.running ? t('summary.checking') : t('summary.onlineNever')}</span>
      </>
    )
  else {
    const { amount, unit } = duration(now - last.getTime())
    const ago = t('time.ago', { amount: format.number(amount), unit: t(`unit.${unit}`) })
    content = (
      <>
        <strong className={big}>{`${alive}/${monitored.length}`}</strong>
        <span className="text-dim tabular-nums">{t('summary.online', { ago })}</span>
      </>
    )
  }
  return (
    <div className="flex flex-none items-baseline gap-x-3 pt-2 pr-3.5 pb-2 pl-5 medium:pt-3.5 medium:pr-5 medium:pb-3 medium:pl-6 large:px-9">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">{content}</div>
      {checkNow}
    </div>
  )
}
