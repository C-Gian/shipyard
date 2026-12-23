import type { ReactNode } from 'react'
import { Icon, type IconName } from '@/components/Icon'
import { cn } from '@/lib/utils'

interface TwoLineRowProps {
  icon: IconName
  title: string
  detail: string
  selected: boolean
  down?: boolean
  mark?: ReactNode
  onClick: () => void
}

/** The taller row of Servers, Settings and Add project. */
export function TwoLineRow({ icon, title, detail, selected, down = false, mark, onClick }: TwoLineRowProps) {
  return (
    <button
      type="button"
      title={title}
      aria-current={selected || undefined}
      className="group grid h-15 w-full grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-x-2.5 rounded-md px-3 text-left hover:bg-row-hover aria-[current]:bg-row-selected medium:gap-x-3.25"
      onClick={onClick}
    >
      <Icon name={icon} size={24} className={down ? 'text-down' : 'group-aria-[current]:text-ink'} />
      <span className="min-w-0">
        <span className={cn('block truncate text-[17px]', down && 'text-down')}>{title}</span>
        <span className="block truncate text-[15px]/[20px] text-dim">{detail}</span>
      </span>
      {mark}
    </button>
  )
}
