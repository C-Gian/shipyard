import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ProjectInput } from '../../../shared/commands'
import {
  projectStatuses,
  projectTypes,
  repositoryNameSchema,
  type HealthCheck,
  type ProjectStatus,
  type ProjectType
} from '../../../shared/model'
import type { ProjectView } from '../../../shared/state'
import { DeleteButton } from '@/components/DeleteButton'
import { Icon } from '@/components/Icon'
import { ErrorText, Main, PageTitle } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Choice, Field, Input, Select } from '@/components/ui/fields'
import { useAction, useEscape } from '@/lib/hooks'
import { externalLink } from '@/lib/links'
import { useNavigation } from '@/lib/navigation'
import { useAppState } from '@/lib/state'

interface Draft {
  name: string
  type: ProjectType
  status: ProjectStatus
  description: string
  check: HealthCheck['kind']
  address: string
  signal: string
  site: string
  log: string
  repository: string
  serverId: string
  versionSource: 'github' | 'manual'
  versionValue: string
}

const exampleAddress = 'https://project.example.com'
const exampleVersion = '1.0.0'

type Problem = 'name' | 'address' | 'signal' | 'site' | 'log' | 'repository'

function draftOf(project: ProjectView | null, repository: string | null): Draft {
  if (!project)
    return {
      name: repository?.split('/')[1] ?? '',
      type: 'website',
      // From GitHub it already exists; from a line of text it is only an idea.
      status: repository === null ? 'planned' : 'in-progress',
      description: '',
      check: 'none',
      address: '',
      signal: '',
      site: '',
      log: '',
      repository: repository ?? '',
      serverId: '',
      versionSource: repository === null ? 'manual' : 'github',
      versionValue: ''
    }
  const { healthCheck, links, version } = project
  return {
    name: project.name,
    type: project.type,
    status: project.status,
    description: project.description,
    check: healthCheck.kind,
    address: healthCheck.kind === 'http' ? healthCheck.url : '',
    signal: healthCheck.kind === 'healthchecks' ? healthCheck.key : '',
    site: links.site ?? '',
    log: links.log ?? '',
    repository: project.repository ?? '',
    serverId: project.serverId ?? '',
    versionSource: version.source,
    versionValue: version.source === 'manual' ? version.value : ''
  }
}

function problemsOf(draft: Draft): Set<Problem> {
  const problems = new Set<Problem>()
  const wrong = (address: string): boolean => address.trim() !== '' && externalLink(address.trim()) === null
  if (draft.name.trim() === '') problems.add('name')
  if (draft.check === 'http' && externalLink(draft.address.trim()) === null) problems.add('address')
  if (draft.check === 'healthchecks' && !/^[A-Za-z0-9-]{8,64}$/.test(draft.signal.trim())) problems.add('signal')
  if (wrong(draft.site)) problems.add('site')
  if (wrong(draft.log)) problems.add('log')
  if (draft.repository.trim() !== '' && !repositoryNameSchema.safeParse(draft.repository.trim()).success)
    problems.add('repository')
  return problems
}

function toInput(draft: Draft, project: ProjectView | null): ProjectInput {
  const text = (value: string): string | null => value.trim() || null
  return {
    id: project?.id ?? null,
    name: draft.name.trim(),
    type: draft.type,
    status: draft.status,
    description: draft.description.trim(),
    repository: text(draft.repository),
    links: { site: text(draft.site), log: text(draft.log) },
    serverId: draft.serverId || null,
    healthCheck:
      draft.check === 'http'
        ? { kind: 'http', url: draft.address.trim() }
        : draft.check === 'healthchecks'
          ? { kind: 'healthchecks', key: draft.signal.trim() }
          : { kind: 'none' },
    version:
      draft.versionSource === 'github' && text(draft.repository) !== null
        ? { source: 'github' }
        : { source: 'manual', value: draft.versionValue.trim() },
    notes: project?.notes ?? ''
  }
}

interface ProjectFormProps {
  /** Null to add a new one: only the four fields of the design. */
  project: ProjectView | null
  repository: string | null
}

export function ProjectForm({ project, repository }: ProjectFormProps) {
  const { t } = useTranslation()
  const { go, open } = useNavigation()
  const { servers, signals } = useAppState()
  const { perform, busy, error } = useAction()
  const [draft, setDraft] = useState(() => draftOf(project, repository))
  const [checked, setChecked] = useState(false)
  // Errors appear after the first try, then follow the typing.
  const problems = checked ? problemsOf(draft) : new Set<Problem>()
  const change = (part: Partial<Draft>): void => {
    setDraft((current) => ({ ...current, ...part }))
  }
  const leave = (): void => {
    if (project) open(project.id)
    else go({ page: 'home' })
  }
  useEscape(leave)

  const save = async (): Promise<void> => {
    // In the short form an address is enough to ask for a check.
    const complete = project ? draft : { ...draft, check: draft.address.trim() ? ('http' as const) : ('none' as const) }
    setDraft(complete)
    setChecked(true)
    const [first] = problemsOf(complete)
    if (first) {
      document.getElementById(`field-${first}`)?.querySelector<HTMLElement>('input, select')?.focus()
      return
    }
    const saved = await perform({ type: 'project/save', project: toInput(complete, project) })
    if (saved?.id !== undefined) open(saved.id)
  }

  const address = (
    <div id="field-address">
      <Field
        label={t('form.address')}
        help={project ? undefined : t('form.addressHelp')}
        error={
          problems.has('address')
            ? t(draft.address.trim() === '' ? 'form.addressMissing' : 'form.addressWrong')
            : null
        }
      >
        {(field) => (
          <Input
            {...field}
            value={draft.address}
            placeholder={exampleAddress}
            onChange={(event) => {
              change({ address: event.target.value })
            }}
          />
        )}
      </Field>
    </div>
  )

  return (
    <Main>
      <PageTitle title={project ? t('form.editProject', { name: project.name }) : t('form.addProject')} />
      <form
        noValidate
        className="mt-5.5 flex max-w-155 flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <div id="field-name">
          <Field label={t('form.name')} error={problems.has('name') ? t('form.nameMissing') : null}>
            {(field) => (
              <Input
                {...field}
                autoFocus
                maxLength={100}
                value={draft.name}
                placeholder={t('form.namePlaceholder')}
                onChange={(event) => {
                  change({ name: event.target.value })
                }}
              />
            )}
          </Field>
        </div>
        <Choice
          label={t('form.type')}
          value={draft.type}
          options={projectTypes.map((type) => ({
            value: type,
            label: t(`type.${type}`),
            icon: <Icon name={type} size={20} />
          }))}
          onChange={(type) => {
            change({ type })
          }}
        />
        <Choice
          label={t('form.status')}
          value={draft.status}
          options={projectStatuses.map((status) => ({ value: status, label: t(`status.${status}`) }))}
          onChange={(status) => {
            change({ status })
          }}
        />
        {project ? (
          <>
            <Field label={t('form.description')} help={t('form.descriptionHelp')}>
              {(field) => (
                <Input
                  {...field}
                  maxLength={500}
                  value={draft.description}
                  onChange={(event) => {
                    change({ description: event.target.value })
                  }}
                />
              )}
            </Field>
            <Choice
              label={t('form.check')}
              value={draft.check}
              options={[
                { value: 'none', label: t('form.checkNone') },
                { value: 'http', label: t('form.checkHttp') },
                { value: 'healthchecks', label: t('form.checkHealthchecks') }
              ]}
              onChange={(check) => {
                change({ check })
              }}
            />
            {draft.check === 'http' && address}
            {draft.check === 'healthchecks' && (
              <div id="field-signal">
                <Field
                  label={t('form.signal')}
                  help={t(signals ? 'form.signalHelp' : 'form.signalKeyHelp')}
                  error={problems.has('signal') ? t('form.signalMissing') : null}
                >
                  {(field) =>
                    signals ? (
                      <Select
                        {...field}
                        value={draft.signal}
                        onChange={(event) => {
                          change({ signal: event.target.value })
                        }}
                      >
                        <option value="">{t('form.signalChoose')}</option>
                        {!signals.some(({ key }) => key === draft.signal) && draft.signal !== '' && (
                          <option value={draft.signal}>{draft.signal}</option>
                        )}
                        {signals.map(({ key, name }) => (
                          <option key={key} value={key}>
                            {name}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <Input
                        {...field}
                        value={draft.signal}
                        onChange={(event) => {
                          change({ signal: event.target.value })
                        }}
                      />
                    )
                  }
                </Field>
              </div>
            )}
            <div className="grid gap-4 medium:grid-cols-2">
              {(['site', 'log'] as const).map((link) => (
                <div key={link} id={`field-${link}`}>
                  <Field
                    label={t(`form.${link}`)}
                    help={t('form.linkHelp')}
                    error={problems.has(link) ? t('form.addressWrong') : null}
                  >
                    {(field) => (
                      <Input
                        {...field}
                        value={draft[link]}
                        placeholder={exampleAddress}
                        onChange={(event) => {
                          change({ [link]: event.target.value })
                        }}
                      />
                    )}
                  </Field>
                </div>
              ))}
              <div id="field-repository">
                <Field
                  label={t('form.repository')}
                  help={t('form.repositoryHelp')}
                  error={problems.has('repository') ? t('form.repositoryWrong') : null}
                >
                  {(field) => (
                    <Input
                      {...field}
                      value={draft.repository}
                      placeholder={t('form.repositoryPlaceholder')}
                      onChange={(event) => {
                        change({ repository: event.target.value })
                      }}
                    />
                  )}
                </Field>
              </div>
              <Field label={t('form.server')}>
                {(field) => (
                  <Select
                    {...field}
                    value={draft.serverId}
                    onChange={(event) => {
                      change({ serverId: event.target.value })
                    }}
                  >
                    <option value="">{t('form.serverNone')}</option>
                    {servers.map((server) => (
                      <option key={server.id} value={server.id}>
                        {server.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </div>
            <Choice
              label={t('form.version')}
              value={draft.repository.trim() === '' ? 'manual' : draft.versionSource}
              options={[
                ...(draft.repository.trim() === '' ? [] : [{ value: 'github' as const, label: t('form.versionGitHub') }]),
                { value: 'manual' as const, label: t('form.versionManual') }
              ]}
              onChange={(versionSource) => {
                change({ versionSource })
              }}
            />
            {(draft.versionSource === 'manual' || draft.repository.trim() === '') && (
              <Field label={t('form.versionValue')}>
                {(field) => (
                  <Input
                    {...field}
                    maxLength={60}
                    value={draft.versionValue}
                    placeholder={exampleVersion}
                    onChange={(event) => {
                      change({ versionValue: event.target.value })
                    }}
                  />
                )}
              </Field>
            )}
          </>
        ) : (
          address
        )}
        <ErrorText error={error} />
        <div className="flex flex-wrap gap-2">
          <Button primary type="submit" disabled={busy}>
            {t(project ? 'common.save' : 'form.addProject')}
          </Button>
          <Button onClick={leave}>{t('common.cancel')}</Button>
          {project && (
            <DeleteButton
              label={t('form.deleteProject')}
              question={t('form.deleteProjectAsk', { name: project.name })}
              command={{ type: 'project/delete', id: project.id }}
              onDeleted={() => {
                go({ page: 'home' })
              }}
            />
          )}
        </div>
      </form>
    </Main>
  )
}
