import { useTranslation } from 'react-i18next'
import type { ProjectView } from '../../../shared/state'
import { Costs } from '@/components/Costs'
import { History } from '@/components/History'
import { Main, Say, Top } from '@/components/layout'
import { Notes } from '@/components/Notes'
import { ProjectLine } from '@/components/ProjectLine'
import { Button } from '@/components/ui/button'
import { LinkButton } from '@/components/ui/link-button'
import { useNavigation } from '@/lib/navigation'
import { run } from '@/lib/state'
import { useVerdict } from '@/lib/verdict'

export function ProjectDetail({ project }: { project: ProjectView }) {
  const { t } = useTranslation()
  const { go } = useNavigation()
  const verdict = useVerdict(project)
  const { type, status, history, healthCheck, links, repository } = project
  const site = links.site ?? (healthCheck.kind === 'http' && !links.log ? healthCheck.url : null)
  const open = (url: string): void => {
    void run({ type: 'link/open', url })
  }

  const words = (
    <div className="min-w-0">
      {project.description !== '' && <p className="mb-6 max-w-[64ch] text-dim wrap-anywhere">{project.description}</p>}
      <Notes project={project} />
    </div>
  )
  const costs = (
    <div className="min-w-0">
      <Costs project={project} />
      {repository !== null && (
        <LinkButton
          className="mt-4 text-dim"
          title={repository}
          onClick={() => {
            open(`https://github.com/${repository}`)
          }}
        >
          {t('project.repository')}
        </LinkButton>
      )}
    </div>
  )

  return (
    <Main focusable>
      <Top
        title={project.name}
        about={t('project.typeAndStatus', {
          type: t(`type.${type}`),
          status: t(`status.${status}`).toLowerCase()
        })}
        actions={
          <>
            {site !== null && (
              <Button
                primary
                onClick={() => {
                  open(site)
                }}
              >
                {t('project.openSite')}
              </Button>
            )}
            {links.log !== null && (
              <Button
                primary={site === null}
                onClick={() => {
                  open(links.log ?? '')
                }}
              >
                {t('project.openLog')}
              </Button>
            )}
            <Button
              onClick={() => {
                go({ page: 'edit', projectId: project.id })
              }}
            >
              {t('project.edit')}
            </Button>
          </>
        }
      />
      <Say verdict={verdict.text} tone={verdict.tone}>
        {verdict.why}
      </Say>
      <ProjectLine project={project} />
      <div className="lower">
        {history ? (
          <>
            <History history={history} />
            <div className="third">
              {words}
              {costs}
            </div>
          </>
        ) : (
          <>
            <div className="double">{words}</div>
            <div className="third">{costs}</div>
          </>
        )}
      </div>
    </Main>
  )
}
