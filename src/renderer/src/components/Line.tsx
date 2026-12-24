import { Icon, type IconName } from '@/components/Icon'
import { cn, cssVariables } from '@/lib/utils'

export interface Leg {
  state: 'on' | 'slow' | 'bad' | 'off'
  text?: string
  /** Something really goes along it now. */
  pulse?: boolean
}

export interface Stop {
  icon: IconName
  title: string
  detail: string
  /** `done`: already passed. `off`: not reached, not yet or not known. */
  state: 'ok' | 'slow' | 'bad' | 'off' | 'done'
  /** Up to the next stop. */
  leg?: Leg
}

/** The line: it breaks where the problem is. */
export function Line({ stops, label }: { stops: readonly Stop[]; label: string }) {
  return (
    <ol className="path" aria-label={label} style={cssVariables({ '--stops': stops.length })}>
      {stops.map(({ icon, title, detail, state, leg }, index) => (
        <li key={index} className={cn('stop', state)}>
          <span className="circle">
            <Icon name={icon} size={28} />
          </span>
          {leg && (
            <span className={cn('leg', leg.state)}>
              {leg.pulse && <i className="pulse" />}
              {leg.text !== undefined && <span className="time">{leg.text}</span>}
            </span>
          )}
          <h3 title={title}>{title}</h3>
          <p title={detail}>{detail}</p>
        </li>
      ))}
    </ol>
  )
}
