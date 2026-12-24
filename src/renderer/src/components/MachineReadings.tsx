import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  diskUsedPercent,
  machineLimits,
  memoryUsedPercent,
  type MachineHour,
  type MachineReading,
  type MachineView
} from '../../../shared/machine'
import { toneClass, type Tone } from '@/components/layout'
import { LinkButton } from '@/components/ui/link-button'
import { duration, useFormat } from '@/lib/format'
import { useNow } from '@/lib/hooks'
import { alertTone } from '@/lib/machine'
import { run } from '@/lib/state'
import { cn, cssVariables } from '@/lib/utils'

type Resource = 'memory' | 'disk' | 'processor'
const resources: Resource[] = ['memory', 'disk', 'processor']
const notches = 30

/** The colour of an hour that went over the limits. */
function hourTone(resource: Resource, used: number): Tone {
  const { memoryAvailable, diskUsed, processor } = machineLimits
  if (resource === 'processor') return used > processor ? 'slow' : 'normal'
  const [amber, red] =
    resource === 'disk' ? [diskUsed.amber, diskUsed.red] : [100 - memoryAvailable.amber, 100 - memoryAvailable.red]
  return used >= red ? 'down' : used >= amber ? 'slow' : 'normal'
}

/** Memory, disk and processor on three columns. `old`: they are not the values of now. */
export function MachineReadings({ machine, old }: { machine: MachineView; old: boolean }) {
  const { t } = useTranslation()
  const format = useFormat()
  const [pointed, setPointed] = useState<number | null>(null)
  const { reading, hours, alerts } = machine
  const hourName = (hour: MachineHour | undefined): string => (hour ? format.time(new Date(hour.start)) : '')

  const numbers = (resource: Resource, from: MachineReading): { used: number; left: string; rows: [string, string][] } => {
    if (resource === 'processor') {
      const used = machine.processor ?? from.cpu.now
      const known = hours.filter((hour) => hour.processor !== null)
      const busiest = known.reduce<MachineHour | undefined>(
        (top, hour) => ((hour.processor ?? 0) > (top?.processor ?? -1) ? hour : top),
        undefined
      )
      const cores = t('machine.cores', { count: from.cpu.cores })
      return {
        used,
        left:
          known.length < 2
            ? cores
            : t('machine.busiest', { cores, time: hourName(busiest), percent: format.percent(busiest?.processor ?? 0, 0) }),
        rows: [
          [t('machine.inUse'), format.percent(used, 0)],
          [t('machine.idle'), format.percent(100 - used, 0)]
        ]
      }
    }
    const { total, available } = from[resource]
    const word = resource === 'memory' ? 'available' : 'free'
    return {
      used: resource === 'memory' ? memoryUsedPercent(from) : diskUsedPercent(from),
      left: t(`machine.${word}Of`, { available: format.kilobytes(available), total: format.kilobytes(total) }),
      rows: [
        [t('machine.inUse'), format.kilobytes(resource === 'memory' ? total - available : from.disk.used)],
        [t(`machine.${word}`), format.kilobytes(available)]
      ]
    }
  }

  const column = (resource: Resource): ReactNode => {
    const values = reading && numbers(resource, reading)
    const alert = old ? undefined : alerts.find(({ what }) => what === resource)
    const full = values ? Math.min(notches, Math.max(values.used > 0 ? 1 : 0, Math.round((values.used / 100) * notches))) : 0
    const rows = values?.rows ?? [
      [t('machine.inUse'), '–'],
      [t(resource === 'memory' ? 'machine.available' : resource === 'disk' ? 'machine.free' : 'machine.idle'), '–']
    ]
    const at = pointed === null ? undefined : hours[pointed]
    const value = at?.[resource]
    return (
      <section key={resource} aria-label={t(`machine.${resource}`)}>
        <h3>{t(`machine.${resource}`)}</h3>
        <p className={cn('percent', alert && toneClass[alertTone(alert)])}>{values ? format.percent(values.used, 0) : '–'}</p>
        <p className="text-dim">{values?.left ?? '\u00a0'}</p>
        <div className="notches" aria-hidden="true">
          {Array.from({ length: notches }, (_, index) => (
            <i key={index} className={cn(index < full && 'full')} />
          ))}
        </div>
        <dl>
          {rows.map(([name, amount], index) => (
            <div key={name}>
              <dt>
                <i aria-hidden="true" className={cn(index === 0 && 'full')} />
                {name}
              </dt>
              <dd>{amount}</dd>
            </div>
          ))}
        </dl>
        <p className="hours-title">
          <span className="text-dim">{t('machine.lastDay')}</span>
          {at && (
            <span>
              {`${hourName(at)}, ${value === null || value === undefined ? t('history.noData') : format.percent(value, 0)}`}
            </span>
          )}
        </p>
        <div
          role="img"
          aria-label={t('machine.lastDayOf', { name: t(`machine.${resource}`) })}
          className="hours"
          onPointerMove={(event) => {
            const box = event.currentTarget.getBoundingClientRect()
            const place = Math.round(((event.clientX - box.left) / box.width) * (hours.length - 1))
            setPointed(Math.min(hours.length - 1, Math.max(0, place)))
          }}
          onPointerLeave={() => {
            setPointed(null)
          }}
        >
          {hours.map((hour, index) => {
            const used = hour[resource]
            const tone = used === null ? 'normal' : hourTone(resource, used)
            return (
              <i
                key={hour.start}
                className={cn(
                  used === null ? 'gone' : tone === 'down' ? 'bad' : tone === 'slow' ? 'slow' : index === hours.length - 1 && 'last',
                  index === pointed && 'pointed'
                )}
                style={cssVariables({ '--height': `${Math.round(used ?? 0)}%` })}
              />
            )
          })}
        </div>
        <div className="axis">
          <span>{hourName(hours[0])}</span>
          <span>{t('machine.now')}</span>
        </div>
      </section>
    )
  }

  return (
    <>
      <div className={cn('machine', (old || !reading) && 'old')}>{resources.map(column)}</div>
      <Facts machine={machine} />
    </>
  )
}

/** What has no percentage: load, time without a restart, restart needed, last reading. */
function Facts({ machine: { name, reading, readAt, busy } }: { machine: MachineView }) {
  const { t } = useTranslation()
  const format = useFormat()
  const now = useNow()
  if (!reading || readAt === null) return null
  const up = duration(reading.uptime * 1000)
  const read = new Date(readAt)
  const ago = duration(now - read.getTime())
  const today = read.toDateString() === new Date(now).toDateString()
  return (
    <dl className="facts">
      <div>
        <dt>{t('machine.load')}</dt>
        <dd>{reading.load.map((value) => format.decimal(value)).join('  ')}</dd>
        <dd className="note">{t('machine.loadHelp')}</dd>
      </div>
      <div>
        <dt>{t('machine.uptime')}</dt>
        <dd>{t(`duration.${up.unit}`, { count: up.amount })}</dd>
        <dd className="note">{t('machine.uptimeHelp')}</dd>
      </div>
      <div>
        <dt>{t('machine.restart')}</dt>
        <dd className={reading.restart ? 'text-slow' : undefined}>{t(reading.restart ? 'machine.restartYes' : 'machine.restartNo')}</dd>
        <dd className="note">{t(reading.restart ? 'machine.restartYesHelp' : 'machine.restartNoHelp')}</dd>
      </div>
      <div>
        <dt>{t('machine.readAt')}</dt>
        <dd>{today ? format.time(read) : `${format.day(read)}, ${format.time(read)}`}</dd>
        <dd className="note">
          {`${t('machine.ago', { amount: format.number(ago.amount), unit: t(`unit.${ago.unit}`) })} `}
          <LinkButton disabled={busy} onClick={() => void run({ type: 'machine/read', machine: name })}>
            {t('machine.readAgain')}
          </LinkButton>
        </dd>
      </div>
    </dl>
  )
}
