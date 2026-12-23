import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TokenKind } from '../../../shared/state'
import { ErrorText } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/fields'
import { useAction, useEscape } from '@/lib/hooks'

/** The pasted token goes to the main process and is forgotten here at once. */
export function TokenForm({ kind, onClose }: { kind: TokenKind; onClose: () => void }) {
  const { t } = useTranslation()
  const { perform, busy, error } = useAction()
  const [token, setToken] = useState('')
  const [wrong, setWrong] = useState(false)
  useEscape(onClose)

  return (
    <form
      noValidate
      className="flex w-full flex-wrap gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        const value = token.trim()
        if (!/^[\x21-\x7e]{8,500}$/.test(value)) {
          setWrong(true)
          return
        }
        void perform({ type: 'token/save', kind, token: value }).then((saved) => {
          setToken('')
          if (saved) onClose()
        })
      }}
    >
      <Input
        autoFocus
        type="password"
        aria-label={t('connections.newToken')}
        aria-invalid={wrong}
        placeholder={t('connections.paste')}
        className="min-w-50 flex-1"
        value={token}
        onChange={(event) => {
          setToken(event.target.value)
          setWrong(false)
        }}
      />
      <Button primary type="submit" disabled={busy} className="h-10.5">
        {t('common.save')}
      </Button>
      <Button className="h-10.5" onClick={onClose}>
        {t('common.cancel')}
      </Button>
      {wrong && (
        <p role="alert" className="w-full text-[15px]/[21px] text-down">
          {t('connections.tokenWrong')}
        </p>
      )}
      <ErrorText error={error} />
    </form>
  )
}
