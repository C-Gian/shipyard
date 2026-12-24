import type { CostInput, ProjectInput } from '../../../shared/commands'
import { nextRenewal } from '../../../shared/credit'
import {
  plainDateSchema,
  repositoryNameSchema,
  type Cost,
  type Frequency,
  type HealthCheck,
  type Project,
  type ProjectStatus,
  type ProjectType
} from '../../../shared/model'
import { machineNameSchema } from '../../../shared/machine'
import type { PlainDate } from '../../../shared/plainDate'
import { editableCents, parseCents } from './format'
import { externalLink } from './links'

/** A cost while it is being written: amounts and dates are still text. */
export interface CostDraft {
  /** Only to tell the rows apart on screen. */
  key: string
  /** The cost as it is saved, or null for a new one. */
  saved: Cost | null
  name: string
  amount: string
  frequency: Frequency
  date: string
  paidFromCredit: boolean
}

export interface ProjectDraft {
  name: string
  type: ProjectType
  status: ProjectStatus
  description: string
  check: HealthCheck['kind']
  address: string
  signal: string
  costs: CostDraft[]
  /** Empty when it runs on none. */
  machine: string
  /** Its name is being written here for the first time. */
  machineIsNew: boolean
  site: string
  log: string
  repository: string
  versionSource: 'github' | 'manual'
  versionValue: string
}

export function newCost(key: string): CostDraft {
  return { key, saved: null, name: '', amount: '', frequency: 'monthly', date: '', paidFromCredit: true }
}

/** The form: empty for a new project, filled in for one that exists. */
export function draftOf(project: Project | null, today: PlainDate, language: string): ProjectDraft {
  const { healthCheck, links, version } = project ?? {}
  return {
    name: project?.name ?? '',
    type: project?.type ?? 'website',
    status: project?.status ?? 'planned',
    description: project?.description ?? '',
    check: healthCheck?.kind ?? 'none',
    address: healthCheck?.kind === 'http' ? healthCheck.url : '',
    signal: healthCheck?.kind === 'healthchecks' ? healthCheck.key : '',
    costs: (project?.costs ?? []).map((cost) => ({
      key: cost.id,
      saved: cost,
      name: cost.name,
      amount: editableCents(cost.costCents, language),
      frequency: cost.frequency,
      date: nextRenewal(cost, today),
      paidFromCredit: cost.paidFromCredit
    })),
    machine: project?.machine ?? '',
    machineIsNew: false,
    site: links?.site ?? '',
    log: links?.log ?? '',
    repository: project?.repository ?? '',
    versionSource: version?.source ?? 'manual',
    versionValue: version?.source === 'manual' ? version.value : ''
  }
}

/** "owner/name", also from an address copied from GitHub. */
export function repositoryName(text: string): string {
  return text
    .trim()
    .replace(/^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/|git@github\.com:)([^/\s]+\/[^/\s?#]+).*$/i, '$1')
    .replace(/\.git$/, '')
}

function costCents(amount: string): number | null {
  const cents = parseCents(amount)
  return cents !== null && cents >= 0 ? cents : null
}

export type CostPart = 'name' | 'amount' | 'date'
export const costField = (key: string, part: CostPart): string => `cost-${key}-${part}`

/** The fields to correct, in the order of the form. */
export function problemsOf(draft: ProjectDraft): string[] {
  const wrong = (address: string): boolean => address.trim() !== '' && externalLink(address.trim()) === null
  const repository = repositoryName(draft.repository)
  const checks: [string, boolean][] = [
    ['name', draft.name.trim() === ''],
    ['address', draft.check === 'http' && externalLink(draft.address.trim()) === null],
    ['signal', draft.check === 'healthchecks' && !/^[A-Za-z0-9-]{8,64}$/.test(draft.signal.trim())],
    ...draft.costs.flatMap(({ key, name, amount, date }): [string, boolean][] => [
      [costField(key, 'name'), name.trim() === ''],
      [costField(key, 'amount'), costCents(amount) === null],
      [costField(key, 'date'), !plainDateSchema.safeParse(date).success]
    ]),
    ['machine', draft.machineIsNew && !machineNameSchema.safeParse(draft.machine).success],
    ['site', wrong(draft.site)],
    ['log', wrong(draft.log)],
    ['repository', repository !== '' && !repositoryNameSchema.safeParse(repository).success]
  ]
  return checks.filter(([, bad]) => bad).map(([field]) => field)
}

function costInput(draft: CostDraft, today: PlainDate): CostInput {
  const { saved, frequency, date } = draft
  // The form shows the next renewal. Left as it was, the first date stays: it remembers the 31st.
  const untouched = saved !== null && saved.frequency === frequency && nextRenewal(saved, today) === date
  return {
    id: saved?.id ?? null,
    name: draft.name.trim(),
    costCents: costCents(draft.amount) ?? 0,
    frequency,
    date: untouched ? saved.date : date,
    paidFromCredit: draft.paidFromCredit
  }
}

/** What is sent to be saved. Call it only when nothing is left to correct. */
export function inputOf(draft: ProjectDraft, project: Project | null, today: PlainDate): ProjectInput {
  const text = (value: string): string | null => value.trim() || null
  const repository = text(repositoryName(draft.repository))
  return {
    id: project?.id ?? null,
    name: draft.name.trim(),
    type: draft.type,
    status: draft.status,
    description: draft.description.trim(),
    repository,
    links: { site: text(draft.site), log: text(draft.log) },
    healthCheck:
      draft.check === 'http'
        ? { kind: 'http', url: draft.address.trim() }
        : draft.check === 'healthchecks'
          ? { kind: 'healthchecks', key: draft.signal.trim() }
          : { kind: 'none' },
    version:
      draft.versionSource === 'github' && repository !== null
        ? { source: 'github' }
        : { source: 'manual', value: draft.versionValue.trim() },
    notes: project?.notes ?? '',
    costs: draft.costs.map((cost) => costInput(cost, today)),
    machine: text(draft.machine)
  }
}
