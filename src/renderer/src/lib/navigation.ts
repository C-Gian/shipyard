import { createContext, useContext } from 'react'
import type { Filters } from './projects'

export type SettingsSection = 'general' | 'connections' | 'data' | 'updates'

export type Route =
  | { page: 'home' }
  | { page: 'add'; repository: string | null }
  | { page: 'edit'; projectId: string }
  | { page: 'servers'; serverId: string | null }
  | { page: 'server-form'; serverId: string | null }
  | { page: 'credit' }
  | { page: 'settings'; section: SettingsSection }

export interface Navigation {
  route: Route
  go: (route: Route) => void
  /** Opens a project in Home. */
  open: (projectId: string) => void
  selectedId: string | null
  query: string
  setQuery: (query: string) => void
  filters: Filters
  setFilters: (filters: Filters) => void
}

export const NavigationContext = createContext<Navigation | null>(null)

export function useNavigation(): Navigation {
  const navigation = useContext(NavigationContext)
  if (!navigation) throw new Error('Outside the app')
  return navigation
}

/** On the Servers page, the projects without a server that run on this PC. */
export const thisPc = 'pc'
