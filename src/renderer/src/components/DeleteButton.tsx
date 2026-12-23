import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Command } from '../../../shared/commands'
import { ErrorText } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { useAction, useEscape } from '@/lib/hooks'

interface DeleteButtonProps {
  label: string
  question: string
  command: Command
  onDeleted: () => void
}

/** Asks in place before deleting: no dialogs in this app. */
export function DeleteButton({ label, question, command, onDeleted }: DeleteButtonProps) {
  const { t } = useTranslation()
  const { perform, busy, error, reset } = useAction()
  const [asking, setAsking] = useState(false)
  const close = (): void => {
    setAsking(false)
    reset()
  }
  useEscape(close, asking)

  if (!asking)
    return (
      <Button
        className="ml-auto"
        onClick={() => {
          setAsking(true)
        }}
      >
        {label}
      </Button>
    )
  return (
    <div role="alertdialog" aria-label={label} className="mt-3 w-full border-t border-line pt-4.5">
      <p className="mb-3">{question}</p>
      <ErrorText error={error} />
      <div className="mt-1 flex flex-wrap gap-2">
        <Button
          autoFocus
          disabled={busy}
          onClick={() => {
            void perform(command).then((deleted) => {
              if (deleted) onDeleted()
            })
          }}
        >
          {t('common.delete')}
        </Button>
        <Button onClick={close}>{t('common.cancel')}</Button>
      </div>
    </div>
  )
}
