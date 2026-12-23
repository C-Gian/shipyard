import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ProjectView } from '../../../shared/state'
import { ErrorText } from '@/components/layout'
import { Markdown } from '@/components/Markdown'
import { Button } from '@/components/ui/button'
import { TextArea } from '@/components/ui/fields'
import { LinkButton } from '@/components/ui/link-button'
import { useAction, useEscape } from '@/lib/hooks'

/** Markdown notes, written in place. */
export function Notes({ project }: { project: ProjectView }) {
  const { t } = useTranslation()
  const { perform, busy, error, reset } = useAction()
  /** The text being written, or null when only reading. */
  const [draft, setDraft] = useState<string | null>(null)
  const cancel = (): void => {
    setDraft(null)
    reset()
  }
  useEscape(cancel, draft !== null)
  const title = <h2 className="mb-1.5 text-[18px]/[24px]">{t('notes.title')}</h2>

  if (draft !== null)
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void perform({ type: 'project/notes', id: project.id, notes: draft.trim() }).then((saved) => {
            if (saved) setDraft(null)
          })
        }}
      >
        {title}
        <TextArea
          autoFocus
          aria-label={t('notes.title')}
          aria-describedby="notes-help"
          maxLength={50_000}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value)
          }}
        />
        <p id="notes-help" className="mt-1.5 text-[15px]/[21px] text-dim">
          {`${t('notes.noPasswords')} ${t('notes.markdown')}`}
        </p>
        <ErrorText error={error} />
        <div className="mt-2.5 flex flex-wrap gap-2">
          <Button primary type="submit" disabled={busy}>
            {t('common.save')}
          </Button>
          <Button onClick={cancel}>{t('common.cancel')}</Button>
        </div>
      </form>
    )

  return (
    <div className="min-w-0">
      {project.notes === '' ? (
        <>
          {title}
          <p className="text-dim">{t('notes.empty', { name: project.name })}</p>
        </>
      ) : (
        <Markdown text={project.notes} />
      )}
      <LinkButton
        className="mt-2"
        onClick={() => {
          setDraft(project.notes)
        }}
      >
        {t(project.notes === '' ? 'notes.write' : 'notes.edit')}
      </LinkButton>
    </div>
  )
}
