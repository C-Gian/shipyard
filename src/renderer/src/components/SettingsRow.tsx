import type { ReactNode } from 'react'

export function SettingsRows({ children }: { children: ReactNode }) {
  return <div className="mt-4.5 max-w-190 border-b border-line">{children}</div>
}

interface SettingsRowProps {
  title: string
  detail?: ReactNode
  children?: ReactNode
}

/** A line of Settings: name and explanation on the left, control on the right. */
export function SettingsRow({ title, detail, children }: SettingsRowProps) {
  return (
    <div className="flex min-h-19 flex-wrap items-center gap-x-5 gap-y-2 border-t border-line py-3">
      <div className="min-w-55 flex-1">
        <h3 className="text-[17px]">{title}</h3>
        {detail !== undefined && <div className="text-dim">{detail}</div>}
      </div>
      {children}
    </div>
  )
}
