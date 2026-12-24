import { useEffect, useMemo, useRef, useState } from 'react'
import { Warnings } from '@/components/Warnings'
import { focusSearch } from '@/components/Search'
import { TitleBar } from '@/components/TitleBar'
import { pressEscape } from '@/lib/hooks'
import { NavigationContext, useNavigation, type Navigation, type ProjectTab, type Route } from '@/lib/navigation'
import { firstToShow } from '@/lib/projects'
import { useSearched } from '@/lib/searched'
import { run, useAppState } from '@/lib/state'
import { Credit } from '@/pages/Credit'
import { FirstRun } from '@/pages/FirstRun'
import { Home } from '@/pages/Home'
import { ProjectForm } from '@/pages/ProjectForm'
import { Settings } from '@/pages/Settings'

const shortcuts: Record<string, Route> = {
  1: { page: 'home' },
  2: { page: 'credit' },
  3: { page: 'settings', section: 'general' }
}

export function App() {
  const { mode } = useAppState()
  const [route, setRoute] = useState<Route>({ page: 'home' })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tab, setTab] = useState<ProjectTab>('overview')
  const [query, setQuery] = useState('')

  // The demo and the real projects are two different lists: start again.
  const [shownMode, setShownMode] = useState(mode)
  if (shownMode !== mode) {
    setShownMode(mode)
    setSelectedId(null)
    setTab('overview')
    setQuery('')
    setRoute((current) => (current.page === 'edit' ? { page: 'home' } : current))
  }

  const navigation = useMemo<Navigation>(
    () => ({
      route,
      go: setRoute,
      open: (projectId, tab) => {
        setSelectedId(projectId)
        if (tab) setTab(tab)
        setRoute({ page: 'home' })
        void run({ type: 'preferences/last-project', id: projectId })
      },
      tab,
      selectedId,
      query,
      setQuery: (text) => {
        setQuery(text)
        // Searching always shows the list.
        if (text !== '') setRoute({ page: 'home' })
      }
    }),
    [route, tab, selectedId, query]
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
            <Warnings place="below" />
            <Page setSelectedId={setSelectedId} />
          </>
        )}
      </div>
    </NavigationContext>
  )
}

function Page({ setSelectedId }: { setSelectedId: (id: string) => void }) {
  const { projects, preferences } = useAppState()
  const { route, go, open, selectedId } = useNavigation()
  const shown = useSearched()
  // A search that hides the chosen project moves to the first one left.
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
      const searching = target?.matches('[data-search]') === true
      const typing = target?.matches('input, textarea, select') === true
      const shortcut = event.ctrlKey && !event.altKey && !event.shiftKey ? shortcuts[event.key] : undefined

      if (shortcut) {
        event.preventDefault()
        now.go(shortcut)
      } else if (event.key === '/' && !typing && !event.ctrlKey && !event.altKey) {
        event.preventDefault()
        // The search is beside every page about projects.
        if (now.route.page === 'credit' || now.route.page === 'settings') now.go({ page: 'home' })
        focusSearch()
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
        return <Home selected={undefined} editor={<ProjectForm key="new" project={null} />} />
      case 'edit': {
        const project = projects.find(({ id }) => id === route.projectId)
        return project ? (
          <Home selected={project} editor={<ProjectForm key={project.id} project={project} />} />
        ) : (
          <Home selected={selected} />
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
