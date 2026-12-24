import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { HistoryView } from '../../../shared/state'
import { barHeights, daysOf, isWholeMonth, type Day } from '@/lib/chart'
import { duration, useFormat } from '@/lib/format'
import { useNow } from '@/lib/hooks'
import { useAppState } from '@/lib/state'
import { cn, cssVariables } from '@/lib/utils'

/** One bar for each day. The line above says what they add up to, or the day pointed at. */
export function History({ history }: { history: HistoryView }) {
  const { t } = useTranslation()
  const format = useFormat()
  const now = useNow(60_000)
  const { settings } = useAppState()
  const [pointed, setPointed] = useState<number | null>(null)
  const days = useMemo(() => daysOf(history, now), [history, now])
  const heights = barHeights(days)
  const outages = days.filter(({ outage }) => outage).length
  const known = days.some(({ ms, outage }) => ms !== null || outage)

  const summary = (): string => {
    const { uptimePercent, points } = history
    if (!known) return t('history.nothing')
    if (uptimePercent === null)
      return outages > 0 ? t('history.outagesSeen', { count: outages }) : t('history.onlyOpen')
    if (outages > 0) return t('history.outages', { percent: format.percent(uptimePercent), count: outages })
    if (uptimePercent >= 100) return t(isWholeMonth(points) ? 'history.always' : 'history.alwaysKnown')
    return t('history.online', { percent: format.percent(uptimePercent) })
  }
  const valueOf = ({ ms, outage, outageMinutes }: Day): string => {
    if (outage) {
      if (outageMinutes === null) return t('history.outage')
      const { amount, unit } = duration(outageMinutes * 60_000)
      return t('history.downFor', { duration: `${format.number(amount)} ${t(`unit.${unit}`)}` })
    }
    return ms === null ? t('history.noData') : format.ms(ms)
  }
  const day = pointed === null ? undefined : days[pointed]

  return (
    <div className="history double">
      <h2 className="section-title">{t('history.title')}</h2>
      <p className="read">
        {day ? (
          <>
            <span className="text-ink">{format.day(day.date, true)}</span>
            {`, ${valueOf(day)}`}
          </>
        ) : (
          summary()
        )}
      </p>
      <div
        role="img"
        aria-label={`${t('history.title')}: ${summary()}`}
        className="bars"
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect()
          const place = Math.round(((event.clientX - box.left) / box.width) * (days.length - 1))
          setPointed(Math.min(days.length - 1, Math.max(0, place)))
        }}
        onPointerLeave={() => {
          setPointed(null)
        }}
      >
        {days.map(({ ms, outage }, index) => (
          <i
            key={index}
            className={cn(
              outage
                ? 'bad'
                : ms === null
                  ? 'gone'
                  : ms > settings.slowThresholdMs
                    ? 'slow'
                    : index === days.length - 1 && 'last',
              index === pointed && 'pointed'
            )}
            style={cssVariables({ '--height': `${heights[index] ?? 0}%` })}
          />
        ))}
      </div>
      <div className="axis">
        <span>{days[0] && format.day(days[0].date, true)}</span>
        <span className="hint">{t('history.legend')}</span>
        <span>{t('time.today')}</span>
      </div>
    </div>
  )
}
