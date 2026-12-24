import { createContext, useContext } from 'react'

export type SettingsSection = 'general' | 'connections' | 'data' | 'updates'

export type Route =
  | { page: 'home' }
  | { page: 'add' }
  | { page: 'edit'; projectId: string }
  | { page: 'credit' }
  | { page: 'settings'; section: SettingsSection }

/** What is on screen about a project. It stays when another one is chosen. */
export type ProjectTab = 'overview' | 'machine'

export interface Navigation {
  route: Route
  go: (route: Route) => void
  /** Opens a project in Home. */
  open: (projectId: string, tab?: ProjectTab) => void
  tab: ProjectTab
  selectedId: string | null
  query: string
  setQuery: (query: string) => void
}

export const NavigationContext = createContext<Navigation | null>(null)

export function useNavigation(): Navigation {
  const navigation = useContext(NavigationContext)
  if (!navigation) throw new Error('Outside the app')
  return navigation
}
