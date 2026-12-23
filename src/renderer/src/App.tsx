import { useEffect, useMemo, useRef, useState } from 'react'
import { CreditWarning } from '@/components/CreditWarning'
import { TitleBar } from '@/components/TitleBar'
import { pressEscape } from '@/lib/hooks'
import { NavigationContext, useNavigation, type Navigation, type Route } from '@/lib/navigation'
import { firstToShow, matching, noFilters } from '@/lib/projects'
import { useSearched } from '@/lib/searched'
import { run, useAppState } from '@/lib/state'
import { AddProject } from '@/pages/AddProject'
import { Credit } from '@/pages/Credit'
import { FirstRun } from '@/pages/FirstRun'
import { Home } from '@/pages/Home'
import { ProjectForm } from '@/pages/ProjectForm'
import { ServerForm } from '@/pages/ServerForm'
import { Servers } from '@/pages/Servers'
import { Settings } from '@/pages/Settings'

const shortcuts: Record<string, Route> = {
  1: { page: 'home' },
  2: { page: 'servers', serverId: null },
  3: { page: 'credit' },
  4: { page: 'settings', section: 'general' }
}

export function App() {
  const { mode } = useAppState()
  const [route, setRoute] = useState<Route>({ page: 'home' })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState(noFilters)

  // The demo and the real projects are two different lists: start again.
  const [shownMode, setShownMode] = useState(mode)
  if (shownMode !== mode) {
    setShownMode(mode)
    setSelectedId(null)
    setQuery('')
    setFilters(noFilters)
  }

  const navigation = useMemo<Navigation>(
    () => ({
      route,
      go: setRoute,
      open: (projectId) => {
        setSelectedId(projectId)
        setRoute({ page: 'home' })
        void run({ type: 'preferences/last-project', id: projectId })
      },
      selectedId,
      query,
      setQuery: (text) => {
        setQuery(text)
        // Searching always shows the list.
        if (text !== '') setRoute({ page: 'home' })
      },
      filters,
      setFilters
    }),
    [route, selectedId, query, filters]
  )

  return (
    <NavigationContext value={navigation}>
      <div className="flex h-full flex-col">
        <TitleBar />
        {mode === 'setup' ? (
          <div className="flex min-h-0 flex-1">
            <FirstRun />
          </div>
        ) : (
          <>
            <CreditWarning />
            <Page setSelectedId={setSelectedId} />
          </>
        )}
      </div>
    </NavigationContext>
  )
}

function Page({ setSelectedId }: { setSelectedId: (id: string) => void }) {
  const { projects, servers, preferences } = useAppState()
  const { route, go, open, selectedId } = useNavigation()
  const searched = useSearched()
  const shown = matching(projects, searched)
  // A search or a filter that hides the chosen project moves to the first one left.
  const selected =
    shown.find(({ id }) => id === selectedId) ?? firstToShow(shown, selectedId === null ? preferences.lastProjectId : null)

  // Once shown, a project stays: another one going down must not take its place.
  if (selected && selectedId === null) setSelectedId(selected.id)

  const keys = useRef({ shown, selected, route, open, go })
  useEffect(() => {
    keys.current = { shown, selected, route, open, go }
  })
  useEffect(() => {
    const press = (event: KeyboardEvent): void => {
      const now = keys.current
      const target = event.target instanceof HTMLElement ? event.target : null
      const searching = target?.closest('header') !== null && target?.matches('input') === true
      const typing = target?.matches('input, textarea, select') === true
      const shortcut = event.ctrlKey && !event.altKey && !event.shiftKey ? shortcuts[event.key] : undefined

      if (shortcut) {
        event.preventDefault()
        now.go(shortcut)
      } else if (event.key === 'Escape') {
        pressEscape()
      } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && now.route.page === 'home') {
        if (typing && !searching) return
        event.preventDefault()
        const index = now.shown.findIndex(({ id }) => id === now.selected?.id)
        const next = now.shown[index + (event.key === 'ArrowDown' ? 1 : -1)]
        if (!next) return
        now.open(next.id)
        requestAnimationFrame(() => {
          const row = document.querySelector<HTMLElement>(`aside [data-project="${next.id}"]`)
          row?.scrollIntoView({ block: 'nearest' })
          if (!searching) row?.focus()
        })
      }
    }
    addEventListener('keydown', press)
    return () => {
      removeEventListener('keydown', press)
    }
  }, [])

  const content = () => {
    switch (route.page) {
      case 'home':
        return <Home selected={selected} />
      case 'add':
        return <AddProject repository={route.repository} />
      case 'edit': {
        const project = projects.find(({ id }) => id === route.projectId)
        return project ? (
          <Home
            selected={project}
            editor={<ProjectForm key={project.id} project={project} repository={null} />}
          />
        ) : (
          <Home selected={selected} />
        )
      }
      case 'servers':
        return <Servers serverId={route.serverId} />
      case 'server-form': {
        const server = servers.find(({ id }) => id === route.serverId) ?? null
        return (
          <Servers serverId={route.serverId} editor={<ServerForm key={route.serverId ?? ''} server={server} />} />
        )
      }
      case 'credit':
        return <Credit />
      case 'settings':
        return <Settings section={route.section} />
    }
  }
  return <div className="flex min-h-0 flex-1">{content()}</div>
}
