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
  const title = <h2 className="section-title">{t('notes.title')}</h2>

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
          className="h-50 huge:h-80"
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value)
          }}
        />
        <p id="notes-help" className="mt-2 text-[14px]/6 text-dim">
          {`${t('notes.noPasswords')} ${t('notes.markdown')}`}
        </p>
        <ErrorText error={error} />
        <div className="mt-4 flex flex-wrap gap-2">
          <Button small primary type="submit" disabled={busy}>
            {t('common.save')}
          </Button>
          <Button small onClick={cancel}>
            {t('common.cancel')}
          </Button>
        </div>
      </form>
    )

  return (
    <div className="min-w-0">
      {project.notes === '' ? (
        <>
          {title}
          <p className="text-dim">{t('notes.empty')}</p>
        </>
      ) : (
        <Markdown text={project.notes} />
      )}
      <LinkButton
        className="mt-4"
        onClick={() => {
          setDraft(project.notes)
        }}
      >
        {t(project.notes === '' ? 'notes.write' : 'notes.edit')}
      </LinkButton>
    </div>
  )
}
