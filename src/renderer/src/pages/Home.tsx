import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { projectStatuses } from '../../../shared/model'
import type { ProjectView } from '../../../shared/state'
import { Icon } from '@/components/Icon'
import { Blank, Main, Side } from '@/components/layout'
import { Notice } from '@/components/Notice'
import { ProjectRow } from '@/components/ProjectRow'
import { Search } from '@/components/Search'
import { Button } from '@/components/ui/button'
import { useShownHealth } from '@/lib/health'
import { useNavigation } from '@/lib/navigation'
import { useSearched } from '@/lib/searched'
import { useAppState } from '@/lib/state'
import { ProjectDetail } from '@/pages/ProjectDetail'

interface HomeProps {
  selected: ProjectView | undefined
  /** Takes the place of the project while one is added or edited. */
  editor?: ReactNode
}

export function Home({ selected, editor }: HomeProps) {
  const { t } = useTranslation()
  const { go } = useNavigation()
  const { projects } = useAppState()
  const add = (): void => {
    go({ page: 'add' })
  }

  return (
    <>
      <Side label={t('nav.home')}>
        <Search />
        <Notice />
        <ProjectList selected={selected} />
        {projects.length > 0 && (
          <button type="button" className="add-row" onClick={add}>
            <Icon name="plus" />
            {t('form.addProject')}
          </button>
        )}
      </Side>
      {editor ??
        (selected ? (
          <ProjectDetail key={selected.id} project={selected} />
        ) : (
          <Main>
            {projects.length === 0 && (
              <Blank title={t('home.emptyTitle')} text={t('home.emptyText')}>
                <Button primary onClick={add}>
                  {t('form.addProject')}
                </Button>
              </Blank>
            )}
          </Main>
        ))}
    </>
  )
}

function ProjectList({ selected }: { selected: ProjectView | undefined }) {
  const { t } = useTranslation()
  const { projects } = useAppState()
  const { open } = useNavigation()
  const shown = useSearched()
  const healthOf = useShownHealth()

  return (
    <div className="list scroll-y">
      {projectStatuses.map((status) => {
        const group = shown.filter((project) => project.status === status)
        return (
          group.length > 0 && (
            <section key={status} aria-labelledby={`group-${status}`}>
              <h2 id={`group-${status}`}>
                <span>{t(`status.${status}`)}</span>
                <span>{group.length}</span>
              </h2>
              {group.map((project) => (
                <ProjectRow
                  key={project.id}
                  project={project}
                  health={healthOf(project)}
                  selected={project.id === selected?.id}
                  onSelect={open}
                />
              ))}
            </section>
          )
        )
      })}
      {projects.length > 0 && shown.length === 0 && <p className="p-4 text-dim">{t('search.nothing')}</p>}
    </div>
  )
}
