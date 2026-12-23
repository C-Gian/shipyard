import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { repositoryNameSchema } from '../../../shared/model'
import { ErrorText } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/fields'
import { useAction } from '@/lib/hooks'

interface DataRepositoryFormProps {
  current: string | null
  submit: string
  onSaved?: () => void
  onCancel?: () => void
}

export function DataRepositoryForm({ current, submit, onSaved, onCancel }: DataRepositoryFormProps) {
  const { t } = useTranslation()
  const { perform, busy, error } = useAction()
  const [name, setName] = useState(current ?? '')
  const [wrong, setWrong] = useState(false)

  return (
    <form
      noValidate
      className="flex w-full max-w-115 flex-col gap-2.5"
      onSubmit={(event) => {
        event.preventDefault()
        const fullName = name.trim()
        if (!repositoryNameSchema.safeParse(fullName).success) {
          setWrong(true)
          return
        }
        void perform({ type: 'data/repository', fullName }).then((saved) => {
          if (saved) onSaved?.()
        })
      }}
    >
      <Field label={t('connections.dataName')} error={wrong ? t('form.repositoryWrong') : null}>
        {(field) => (
          <Input
            {...field}
            autoFocus
            value={name}
            placeholder={t('form.repositoryPlaceholder')}
            onChange={(event) => {
              setName(event.target.value)
              setWrong(false)
            }}
          />
        )}
      </Field>
      <ErrorText error={error} />
      <div className="flex flex-wrap gap-2">
        <Button primary type="submit" disabled={busy}>
          {submit}
        </Button>
        {onCancel && <Button onClick={onCancel}>{t('common.cancel')}</Button>}
      </div>
    </form>
  )
}
