import { useTranslation } from 'react-i18next'
import { useNavigation } from './navigation'
import type { Searched } from './projects'
import { useAppState } from './state'

/** What is being looked for: name, type, server and status, in English and in the language shown. */
export function useSearched(): Searched {
  const { t, i18n } = useTranslation()
  const { servers } = useAppState()
  const { query, filters } = useNavigation()
  const english = i18n.getFixedT('en')
  return {
    query,
    filters,
    words: ({ name, type, status, serverId }) => [
      name,
      t(`type.${type}`),
      english(`type.${type}`),
      t(`status.${status}`),
      english(`status.${status}`),
      servers.find((server) => server.id === serverId)?.name ?? ''
    ]
  }
}
