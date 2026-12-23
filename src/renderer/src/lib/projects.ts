import { projectStatuses, type ProjectStatus, type ProjectType } from '../../../shared/model'
import type { ProjectView } from '../../../shared/state'

export interface Filters {
  status: ProjectStatus | null
  type: ProjectType | null
  /** A server's id, `none` for projects without one, null for all. */
  serverId: string | null
}

export const noFilters: Filters = { status: null, type: null, serverId: null }
export const withoutServer = 'none'

/** Down first, then Slow: what needs attention is at the top of its group. */
function urgency(project: ProjectView): number {
  if (project.health.kind === 'down') return 0
  return project.health.kind === 'slow' ? 1 : 2
}

export function ordered(projects: readonly ProjectView[]): ProjectView[] {
  return projects.toSorted(
    (a, b) =>
      projectStatuses.indexOf(a.status) - projectStatuses.indexOf(b.status) ||
      urgency(a) - urgency(b) ||
      a.name.localeCompare(b.name)
  )
}

export interface Searched {
  query: string
  filters: Filters
  /** Every text a project can be found by. */
  words: (project: ProjectView) => string[]
}

export function matching(projects: readonly ProjectView[], { query, filters, words }: Searched): ProjectView[] {
  const wanted = query.trim().toLowerCase()
  return ordered(projects).filter(
    (project) =>
      (filters.status === null || project.status === filters.status) &&
      (filters.type === null || project.type === filters.type) &&
      (filters.serverId === null || (project.serverId ?? withoutServer) === filters.serverId) &&
      (wanted === '' || words(project).join(' ').toLowerCase().includes(wanted))
  )
}

/** How many projects each status would show, with the other filters as they are. */
export function statusCounts(projects: readonly ProjectView[], searched: Searched): Map<ProjectStatus, number> {
  const others = matching(projects, { ...searched, filters: { ...searched.filters, status: null } })
  return new Map(projectStatuses.map((status) => [status, others.filter((p) => p.status === status).length]))
}

/** Opens on what is down, then on the last one viewed, then on the first. */
export function firstToShow(projects: readonly ProjectView[], lastId: string | null): ProjectView | undefined {
  const list = ordered(projects)
  return list.find((p) => p.health.kind === 'down') ?? list.find((p) => p.id === lastId) ?? list[0]
}
