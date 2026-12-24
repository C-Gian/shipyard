import { projectStatuses } from '../../../shared/model'
import type { ProjectView } from '../../../shared/state'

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

/** The projects that have what is written in the search, in the order of the list. */
export function matching(
  projects: readonly ProjectView[],
  query: string,
  /** Every text a project can be found by. */
  words: (project: ProjectView) => string[]
): ProjectView[] {
  const wanted = query.trim().toLowerCase()
  return ordered(projects).filter(
    (project) => wanted === '' || words(project).join('\n').toLowerCase().includes(wanted)
  )
}

/** Opens on what is down, then on the last one viewed, then on the first. */
export function firstToShow(projects: readonly ProjectView[], lastId: string | null): ProjectView | undefined {
  const list = ordered(projects)
  return list.find((p) => p.health.kind === 'down') ?? list.find((p) => p.id === lastId) ?? list[0]
}
