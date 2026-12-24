import type { ReactNode } from 'react'

export function SettingsRows({ children }: { children: ReactNode }) {
  return <div className="settings">{children}</div>
}

interface SettingsRowProps {
  title: string
  detail?: ReactNode
  children?: ReactNode
}

/** A line of Settings: name and explanation on the left, control on the right. */
export function SettingsRow({ title, detail, children }: SettingsRowProps) {
  return (
    <div className="setting">
      <div className="min-w-55 flex-1">
        <h2 className="text-[20px]/8">{title}</h2>
        {detail !== undefined && <div className="text-dim">{detail}</div>}
      </div>
      {children}
    </div>
  )
}
