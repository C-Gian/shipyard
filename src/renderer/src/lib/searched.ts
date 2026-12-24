import { useTranslation } from 'react-i18next'
import type { ProjectView } from '../../../shared/state'
import { useNavigation } from './navigation'
import { matching } from './projects'
import { useAppState } from './state'

/** The list of projects: by name, type, status and costs, in English and in the language shown. */
export function useSearched(): ProjectView[] {
  const { t, i18n } = useTranslation()
  const { projects } = useAppState()
  const { query } = useNavigation()
  const english = i18n.getFixedT('en')
  return matching(projects, query, ({ name, type, status, costs, machine }) => [
    name,
    t(`type.${type}`),
    english(`type.${type}`),
    t(`status.${status}`),
    english(`status.${status}`),
    ...costs.map((cost) => cost.name),
    machine ?? ''
  ])
}
