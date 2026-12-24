import { useTranslation } from 'react-i18next'
import type { ProjectView } from '../../../shared/state'
import type { Tone } from '@/components/layout'
import { daysOf, isWholeMonth } from './chart'
import { duration, useFormat } from './format'
import { runsHere, useShownHealth } from './health'
import { useNow } from './hooks'
import { useAppState } from './state'

export interface Verdict {
  text: string
  why: string
  tone: Tone
}

/** First the verdict, in words. Then the sentence that says why. */
export function useVerdict(project: ProjectView): Verdict {
  const { t } = useTranslation()
  const format = useFormat()
  const now = useNow()
  const { network, checks } = useAppState()
  const shown = useShownHealth()(project)
  const { name, status, history, health } = project
  const { ms, usualMs, downSince, lastSignalAt, late } = health
  const signal = project.healthCheck.kind === 'healthchecks'

  const normal = (text: string, why: string): Verdict => ({ text, why, tone: 'normal' })
  const long = (since: string): string => {
    const { amount, unit } = duration(now - Date.parse(since))
    return t(`duration.${unit}`, { count: amount })
  }
  const moment = (iso: string): string => {
    const date = new Date(iso)
    const time = format.time(date)
    return date.toDateString() === new Date(now).toDateString()
      ? t('time.todayAt', { time })
      : t('time.dayAt', { time, day: format.day(date, true) })
  }

  if (shown.kind === 'none') {
    if (status === 'production')
      return runsHere(project)
        ? normal(t('verdict.here'), t('why.here'))
        : normal(t('verdict.notChecked'), t('why.notChecked'))
    return normal(t(`verdict.${status}`), t(`why.${status}`))
  }
  if (network === 'offline') {
    const last = checks.lastAt === null ? null : format.time(new Date(checks.lastAt))
    const before =
      last === null || health.kind === 'unknown'
        ? []
        : [t(health.kind === 'down' ? 'why.wasDown' : 'why.wasWorking', { time: last, name })]
    return normal(t('verdict.offline'), [t('why.offline'), ...before].join(' '))
  }
  if (shown.waiting) return normal(t('verdict.checking'), t('why.checking'))
  if (health.kind === 'down') {
    const text = downSince === null ? t('health.down') : t('verdict.down', { duration: long(downSince) })
    const parts =
      downSince === null
        ? [t(signal ? 'why.signalNever' : 'why.downOnly', { name })]
        : [t(signal ? 'why.signalDown' : 'why.down', { name, when: moment(downSince) })]
    if (usualMs !== null) parts.push(t('why.usually', { ms: format.number(usualMs) }))
    return { text, why: parts.join(' '), tone: 'down' }
  }
  if (health.kind === 'unknown') return normal(t('verdict.unknown'), t(signal ? 'why.signalUnknown' : 'why.unknown'))
  if (health.kind === 'slow' && ms !== null) {
    const amount = format.number(ms)
    return usualMs !== null && ms > usualMs * 1.5
      ? { text: t('verdict.slow'), why: t('why.slow', { ms: amount, usual: format.number(usualMs) }), tone: 'slow' }
      : { text: t('verdict.slowOnly'), why: t('why.slowOnly', { ms: amount }), tone: 'slow' }
  }
  if (ms === null)
    return normal(
      t('verdict.working'),
      lastSignalAt === null
        ? t('why.signalUnknown')
        : t(late ? 'why.signalLate' : 'why.signal', { duration: long(lastSignalAt) })
    )

  const amount = format.number(ms)
  const parts = [
    usualMs === null
      ? t('why.answers', { ms: amount })
      : ms > usualMs * 1.5
        ? t('why.answersSlower', { ms: amount, usual: format.number(usualMs) })
        : t('why.answersUsual', { ms: amount })
  ]
  if (history) {
    const outages = daysOf(history, now).filter(({ outage }) => outage).length
    if (outages > 0) parts.push(t('why.outages', { count: outages }))
    else if (history.uptimePercent !== null && history.uptimePercent >= 100 && isWholeMonth(history.points))
      parts.push(t('why.neverDown'))
  }
  return normal(t('verdict.working'), parts.join(' '))
}
