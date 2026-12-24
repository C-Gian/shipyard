import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ownerUserSchema, type MachineCommand as Which, type MachineView } from '../../../shared/machine'
import { guideCommand, installCommand, uninstallCommand } from '../../../shared/machineSetup'
import { ErrorText } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/fields'
import { LinkButton } from '@/components/ui/link-button'
import { useAction } from '@/lib/hooks'
import { run } from '@/lib/state'

interface CommandProps {
  machine: MachineView
  which: Which
  /** In PowerShell on this PC, or on the VPS. */
  where: 'pc' | 'vps'
  /** What appears in the window when it worked. */
  see: string
  autoFocus?: boolean
}

/** One command to copy: where to paste it, and what to expect. */
export function MachineCommand({ machine, which, where, see, autoFocus }: CommandProps) {
  const { t } = useTranslation()
  const { name, setup } = machine
  const [copied, setCopied] = useState(false)
  const [explained, setExplained] = useState(false)
  if (!setup) return null
  const text = guideCommand(which, setup)
  if (text === null) return <OwnerUser machine={machine} />
  const parts =
    which === 'install'
      ? installCommand(setup.user, setup.publicKey).map(({ step, code }) => ({ code, why: t(`machine.why.install.${step}`) }))
      : which === 'uninstall'
        ? uninstallCommand(setup.user).map(({ step, code }) => ({ code, why: t(`machine.why.uninstall.${step}`) }))
        : null

  return (
    <div className="command">
      <p className="text-dim">{t(`machine.where.${where}`)}</p>
      {/* The long ones scroll: with the arrows too. */}
      {!explained && (
        <pre tabIndex={parts ? 0 : undefined} aria-label={t('machine.command')} role={parts ? 'region' : undefined}>
          {text.trimEnd()}
        </pre>
      )}
      {explained && parts && (
        <ol>
          {parts.map(({ code, why }, index) => (
            <li key={index}>
              <pre>{code}</pre>
              <p>{why}</p>
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Button
          autoFocus={autoFocus}
          onClick={() => {
            void run({ type: 'machine/copy', machine: name, which }).then(({ ok }) => {
              setCopied(ok)
            })
          }}
        >
          {t('machine.copy')}
        </Button>
        {copied && (
          <span role="status" className="text-dim">
            {t('machine.copied')}
          </span>
        )}
        {parts && (
          <LinkButton
            className="text-dim"
            aria-expanded={explained}
            onClick={() => {
              setExplained(!explained)
            }}
          >
            {t('machine.what')}
          </LinkButton>
        )}
      </div>
      <p className="see">
        <span className="text-dim">{t('machine.see')}</span> {see}
      </p>
    </div>
  )
}

/** Machines connected before the guide never said it. */
function OwnerUser({ machine: { name } }: { machine: MachineView }) {
  const { t } = useTranslation()
  const { perform, busy, error } = useAction()
  const [owner, setOwner] = useState('')
  const [checked, setChecked] = useState(false)
  const good = ownerUserSchema.safeParse(owner.trim()).success
  return (
    <form
      noValidate
      className="grid max-w-[480px] justify-items-start gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        setChecked(true)
        if (good) void perform({ type: 'machine/owner', machine: name, owner: owner.trim() })
      }}
    >
      <Field
        className="w-full"
        label={t('machine.owner')}
        help={t('machine.ownerHelp')}
        error={checked && !good ? t('machine.ownerWrong') : null}
      >
        {(field) => (
          <Input
            {...field}
            value={owner}
            onChange={(event) => {
              setOwner(event.target.value)
            }}
          />
        )}
      </Field>
      <ErrorText error={error} />
      <Button type="submit" disabled={busy}>
        {t('machine.ownerSave')}
      </Button>
    </form>
  )
}
