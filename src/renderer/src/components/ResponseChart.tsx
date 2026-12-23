import { useId, useRef, useState, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { HistoryPoint } from '../../../shared/state'
import type { HealthKind } from '../../../shared/serverHealth'
import { axisMaximum, curve, pointDate } from '@/lib/chart'
import { useFormat } from '@/lib/format'
import { useNow, useSize } from '@/lib/hooks'
import { useAppState } from '@/lib/state'
import { cn } from '@/lib/utils'

interface PlotProps {
  points: readonly HistoryPoint[]
  maximum: number
  health: HealthKind
  /** The chart of the project page: fade, threshold, bigger marks. */
  large?: boolean
}

export function Plot({ points, maximum, health, large = false }: PlotProps) {
  const { settings, network, checks } = useAppState()
  const box = useRef<HTMLDivElement>(null)
  const { width, height } = useSize(box)
  const gradient = useId()
  const offline = network === 'offline'
  const barWidth = large ? 5 : 4
  const { line, area, down, end, y } = curve(points, width, height, maximum)

  return (
    <div ref={box} className="absolute inset-0">
      {width > 0 && (
        <svg width={width} height={height} aria-hidden="true" className="draw-line block overflow-visible">
          {large && area !== null && (
            <>
              <defs>
                <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#fff" stopOpacity=".13" />
                  <stop offset="1" stopColor="#fff" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={area} fill={`url(#${gradient})`} />
            </>
          )}
          {large && maximum > settings.slowThresholdMs && (
            <path
              d={`M0 ${y(settings.slowThresholdMs)}H${width}`}
              className="fill-none stroke-slow"
              strokeDasharray="4 5"
            />
          )}
          <path
            d={line}
            className={cn('fill-none', offline ? 'stroke-[#7f868a]' : 'stroke-trace')}
            strokeWidth="1.6"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {down.map((x) => (
            <rect key={x} x={x - barWidth / 2} y="0" width={barWidth} height={height} rx="1" className="fill-down" />
          ))}
          {end && !offline && !(checks.running && checks.lastAt === null) && (
            <circle
              cx={end.x}
              cy={end.y}
              r={large ? 5 : 3.5}
              className={health === 'slow' ? 'fill-slow' : 'fill-online'}
            />
          )}
        </svg>
      )}
    </div>
  )
}

/** The label of a point under the pointer. */
export function usePointLabel(length: number): (index: number) => string {
  const { t } = useTranslation()
  const format = useFormat()
  const now = useNow(60_000)
  return (index) =>
    index > length - 3 ? t('time.today') : format.day(pointDate(index, length, now))
}

/** The vertical line that follows the pointer. */
export function PointerLine({ at, length, text, className }: { at: number; length: number; text: string; className?: string }) {
  return (
    <div
      className={cn('pointer-events-none absolute -top-3.5 bottom-0 w-px bg-[#a5abae]', className)}
      style={{ left: `${(at / (length - 1)) * 100}%` }}
    >
      <span
        className={cn(
          'absolute -top-2 rounded-[6px] bg-ink px-2.5 py-0.75 text-[15px] whitespace-nowrap text-primary-foreground tabular-nums',
          at > length * 0.75 ? 'right-2.5' : 'left-2.5'
        )}
      >
        {text}
      </span>
    </div>
  )
}

export function pointUnder(event: PointerEvent, area: DOMRect, length: number): number | null {
  const place = (event.clientX - area.left) / area.width
  if (place < -0.01 || place > 1.01) return null
  return Math.max(0, Math.min(length - 1, Math.round(place * (length - 1))))
}

export function ResponseChart({ points, health }: { points: readonly HistoryPoint[]; health: HealthKind }) {
  const { t } = useTranslation()
  const format = useFormat()
  const day = usePointLabel(points.length)
  const [under, setUnder] = useState<number | null>(null)
  const maximum = axisMaximum(points)
  const empty = points.every((point) => point === null)
  const value = (point: HistoryPoint | undefined): string =>
    point === 'down' ? t('project.noAnswer') : typeof point === 'number' ? format.ms(point) : t('project.noData')

  return (
    <div>
      <div
        role="img"
        aria-label={t('project.chartLabel')}
        className="relative mt-5 mr-15 h-[clamp(150px,calc(100vh-584px-var(--taken,0px)),440px)] flex-none medium:mt-7.5 wide:h-[clamp(300px,calc(100vh-620px-var(--taken,0px)),760px)]"
        onPointerMove={(event) => {
          setUnder(pointUnder(event, event.currentTarget.getBoundingClientRect(), points.length))
        }}
        onPointerLeave={() => {
          setUnder(null)
        }}
      >
        <Plot points={points} maximum={maximum} health={health} large />
        <span className="absolute -top-1.5 left-[calc(100%+10px)] text-[14px]/[18px] whitespace-nowrap text-dim tabular-nums">
          {format.ms(maximum)}
        </span>
        <span className="absolute -bottom-1 left-[calc(100%+10px)] text-[14px]/[18px] text-dim tabular-nums">{'0'}</span>
        {under !== null && (
          <PointerLine at={under} length={points.length} text={`${day(under)}: ${value(points[under])}`} />
        )}
      </div>
      <div className="mt-2.5 mr-15 flex justify-between gap-4 text-[14px]/[20px] text-dim low:mt-1.5">
        <span className="whitespace-nowrap">{day(0)}</span>
        <span className="text-center">{t(empty ? 'project.noHistory' : 'project.chart')}</span>
        <span className="whitespace-nowrap">{t('time.today')}</span>
      </div>
    </div>
  )
}
