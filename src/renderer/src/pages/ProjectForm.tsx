import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { projectTypes, type ProjectStatus } from '../../../shared/model'
import { localDate } from '../../../shared/plainDate'
import type { ProjectView } from '../../../shared/state'
import { CostsEditor } from '@/components/CostsEditor'
import { DeleteButton } from '@/components/DeleteButton'
import { Icon } from '@/components/Icon'
import { ErrorText, Main, Top } from '@/components/layout'
import { MachineField } from '@/components/MachineField'
import { Button } from '@/components/ui/button'
import { Choice, Field, Input, Select } from '@/components/ui/fields'
import { useAction, useEscape, useNow } from '@/lib/hooks'
import { useNavigation } from '@/lib/navigation'
import { draftOf, inputOf, problemsOf, repositoryName, type ProjectDraft } from '@/lib/projectDraft'
import { useAppState } from '@/lib/state'

const exampleAddress = 'https://project.example.com'
const exampleVersion = '1.0.0'
/** In the order a project goes through them. */
const statuses: ProjectStatus[] = ['planned', 'in-progress', 'testing', 'production', 'paused', 'archived']

/** Adds a project, or edits one: the same fields in the same order. */
export function ProjectForm({ project }: { project: ProjectView | null }) {
  const { t, i18n } = useTranslation()
  const { go, open } = useNavigation()
  const { signals } = useAppState()
  const { perform, busy, error } = useAction()
  const now = useNow(60_000)
  // The day is the one of when it was opened: at midnight nothing must move.
  const [today] = useState(() => localDate(new Date(now)))
  const [draft, setDraft] = useState(() => draftOf(project, today, i18n.language))
  const [checked, setChecked] = useState(false)
  // Errors appear after the first try, then follow the typing.
  const problems = new Set(checked ? problemsOf(draft) : [])
  const change = (part: Partial<ProjectDraft>): void => {
    setDraft((current) => ({ ...current, ...part }))
  }
  const leave = (): void => {
    if (project) open(project.id)
    else go({ page: 'home' })
  }
  useEscape(leave)

  const save = async (): Promise<void> => {
    setChecked(true)
    const [first] = problemsOf(draft)
    if (first !== undefined) {
      document.getElementById(`field-${first}`)?.querySelector<HTMLElement>('input, select')?.focus()
      return
    }
    const saved = await perform({ type: 'project/save', project: inputOf(draft, project, today) })
    // A machine written here for the first time still has to be connected.
    if (saved?.id !== undefined) open(saved.id, draft.machineIsNew ? 'machine' : undefined)
  }

  const address = (name: 'address' | 'site' | 'log', help: string): ReactNode => (
    <div id={`field-${name}`}>
      <Field
        label={t(`form.${name}`)}
        help={help}
        error={
          problems.has(name)
            ? t(name === 'address' && draft.address.trim() === '' ? 'form.addressMissing' : 'form.addressWrong')
            : null
        }
      >
        {(field) => (
          <Input
            {...field}
            value={draft[name]}
            placeholder={exampleAddress}
            onChange={(event) => {
              change({ [name]: event.target.value })
            }}
          />
        )}
      </Field>
    </div>
  )
  const hasRepository = repositoryName(draft.repository) !== ''

  return (
    <Main>
      <Top title={project ? t('form.editProject', { name: project.name }) : t('form.addProject')} />
      <form
        noValidate
        className="form"
        aria-label={t(project ? 'project.edit' : 'form.addProject')}
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <div>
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
            options={projectTypes.map((type) => ({ value: type, label: t(`type.${type}`), icon: <Icon name={type} /> }))}
            onChange={(type) => {
              change({ type })
            }}
          />
          <Choice
            label={t('form.status')}
            value={draft.status}
            options={statuses.map((status) => ({ value: status, label: t(`status.${status}`) }))}
            onChange={(status) => {
              change({ status })
            }}
          />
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
          {draft.check === 'http' && address('address', t('form.addressHelp'))}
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
        </div>
        <div>
          <CostsEditor
            costs={draft.costs}
            problems={problems}
            onChange={(costs) => {
              change({ costs })
            }}
          />
          <MachineField
            draft={draft}
            wrong={problems.has('machine')}
            onChange={change}
          />
          <div className="pair">
            {address('site', t('form.linkHelp'))}
            {address('log', t('form.linkHelp'))}
          </div>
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
          {hasRepository && (
            <Choice
              label={t('form.version')}
              value={draft.versionSource}
              options={[
                { value: 'manual', label: t('form.versionManual') },
                { value: 'github', label: t('form.versionGitHub') }
              ]}
              onChange={(versionSource) => {
                change({ versionSource })
              }}
            />
          )}
          {(draft.versionSource === 'manual' || !hasRepository) && (
            <Field label={t('form.versionValue')} help={t('form.versionHelp')}>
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
        </div>
        <div className="wide">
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
        </div>
      </form>
    </Main>
  )
}
