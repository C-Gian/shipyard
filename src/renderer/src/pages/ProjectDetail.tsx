import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import type { ProjectView } from '../../../shared/state'
import { Costs } from '@/components/Costs'
import { History } from '@/components/History'
import { Main, Say, Top } from '@/components/layout'
import { MachineTab } from '@/components/MachineTab'
import { Notes } from '@/components/Notes'
import { ProjectLine } from '@/components/ProjectLine'
import { Button } from '@/components/ui/button'
import { LinkButton } from '@/components/ui/link-button'
import { useMachine } from '@/lib/machine'
import { useNavigation, type ProjectTab } from '@/lib/navigation'
import { run } from '@/lib/state'
import { useVerdict } from '@/lib/verdict'

const tabs: ProjectTab[] = ['overview', 'machine']

/** The machine of the project on screen is read more often, unless the window is out of sight. */
function useWatchedMachine(machine: string | null): void {
  useEffect(() => {
    if (machine === null) return
    const tell = (): void => {
      void run({ type: 'machine/watch', machine: document.hidden ? null : machine })
    }
    tell()
    document.addEventListener('visibilitychange', tell)
    return () => {
      document.removeEventListener('visibilitychange', tell)
      void run({ type: 'machine/watch', machine: null })
    }
  }, [machine])
}

export function ProjectDetail({ project }: { project: ProjectView }) {
  const { t } = useTranslation()
  const { go, tab, open: openProject } = useNavigation()
  const machine = useMachine(project)
  useWatchedMachine(project.machine)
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

  const overview = (
    <>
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
    </>
  )

  return (
    <Main focusable>
      <Top
        title={project.name}
        about={t('project.typeAndStatus', {
          type: t(`type.${type}`),
          status: t(`status.${status}`).toLowerCase()
        })}
        tabs={
          machine && (
            <div role="group" aria-label={t('machine.views')} className="tabs">
              {tabs.map((each) => (
                <button
                  key={each}
                  type="button"
                  aria-pressed={each === tab}
                  onClick={() => {
                    openProject(project.id, each)
                  }}
                >
                  {t(`machine.tab.${each}`)}
                </button>
              ))}
            </div>
          )
        }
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
      {machine && tab === 'machine' ? <MachineTab machine={machine} /> : overview}
    </Main>
  )
}
