import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  defaultMachineUser,
  machineAddressSchema,
  machinePortSchema,
  machineUserSchema,
  type MachineView
} from '../../../shared/machine'
import { installCommand, uninstallCommand } from '../../../shared/machineSetup'
import { ErrorText, Say } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/fields'
import { LinkButton } from '@/components/ui/link-button'
import { useAction, useEscape } from '@/lib/hooks'
import { run } from '@/lib/state'

const exampleAddress = 'vps.example.com'

/** From nothing to the first reading: address, command, key. */
export function MachineSetup({ machine }: { machine: MachineView }) {
  const { t } = useTranslation()
  const { name, step, setup, fingerprint } = machine
  const { perform, busy, error } = useAction()
  // The address was wrong: write it again.
  const [again, setAgain] = useState(false)
  const askKey = () => void perform({ type: 'machine/ask-key', machine: name })
  const disconnect = (
    <Button disabled={busy} onClick={() => void perform({ type: 'machine/forget', machine: name })}>
      {t('machine.disconnect')}
    </Button>
  )

  if (step === 'none' || again)
    return (
      <>
        <Say verdict={t('machine.none.title')}>{t('machine.none.text', { name })}</Say>
        <Address
          name={name}
          onDone={() => {
            setAgain(false)
          }}
        />
      </>
    )
  if (step === 'install' && setup)
    return (
      <>
        <Say verdict={t('machine.install.title', { name })}>{t('machine.install.text', { name })}</Say>
        <div className="machine-steps">
          <Command machine={machine} which="install">
            <Button primary disabled={busy} onClick={askKey}>
              {t(busy ? 'machine.install.asking' : 'machine.install.done')}
            </Button>
            <Button
              onClick={() => {
                setAgain(true)
              }}
            >
              {t('machine.install.back')}
            </Button>
            <ErrorText error={error} className="basis-full" />
          </Command>
        </div>
      </>
    )
  if (step === 'confirm' && fingerprint !== null)
    return (
      <>
        <Say verdict={t('machine.confirm.title', { name })}>{t('machine.confirm.text')}</Say>
        <div className="machine-steps">
          <p className="fingerprint">{fingerprint}</p>
          <ErrorText error={error} />
          <div className="flex flex-wrap gap-2">
            <Button primary disabled={busy} onClick={() => void perform({ type: 'machine/trust', machine: name, fingerprint })}>
              {t('machine.confirm.yes')}
            </Button>
            {disconnect}
          </div>
          <p className="text-[14px]/6 text-dim">{t('machine.confirm.no')}</p>
        </div>
      </>
    )
  return (
    <>
      <Say verdict={t('machine.alert.identity')} tone="down">
        {t('machine.changed.text', { name })}
      </Say>
      <div className="machine-steps">
        <ErrorText error={error} />
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={askKey}>
            {t('machine.changed.show')}
          </Button>
          {disconnect}
        </div>
      </div>
    </>
  )
}

function Address({ name, onDone }: { name: string; onDone: () => void }) {
  const { t } = useTranslation()
  const { perform, busy, error } = useAction()
  const [address, setAddress] = useState('')
  const [port, setPort] = useState('22')
  const [user, setUser] = useState<string>(defaultMachineUser)
  const [checked, setChecked] = useState(false)
  const goodAddress = machineAddressSchema.safeParse(address).success
  const goodPort = machinePortSchema.safeParse(Number(port)).success
  const goodUser = machineUserSchema.safeParse(user.trim()).success

  return (
    <form
      noValidate
      className="machine-steps"
      aria-label={t('machine.connect', { name })}
      onSubmit={(event) => {
        event.preventDefault()
        setChecked(true)
        if (!goodAddress || !goodPort || !goodUser) return
        void perform({ type: 'machine/connect', machine: name, address: address.trim(), port: Number(port), user: user.trim() }).then(
          (saved) => {
            if (saved) onDone()
          }
        )
      }}
    >
      <div className="address">
        <Field
          label={t('machine.address')}
          help={t('machine.addressHelp')}
          error={checked && !goodAddress ? t('machine.addressWrong') : null}
        >
          {(field) => (
            <Input
              {...field}
              autoFocus
              value={address}
              placeholder={exampleAddress}
              onChange={(event) => {
                setAddress(event.target.value)
              }}
            />
          )}
        </Field>
        <Field label={t('machine.port')} error={checked && !goodPort ? t('machine.portWrong') : null}>
          {(field) => (
            <Input
              {...field}
              inputMode="numeric"
              value={port}
              onChange={(event) => {
                setPort(event.target.value)
              }}
            />
          )}
        </Field>
        <Field label={t('machine.user')} help={t('machine.userHelp')} error={checked && !goodUser ? t('machine.userWrong') : null}>
          {(field) => (
            <Input
              {...field}
              value={user}
              onChange={(event) => {
                setUser(event.target.value)
              }}
            />
          )}
        </Field>
      </div>
      <ErrorText error={error} />
      <div>
        <Button primary type="submit" disabled={busy}>
          {t('machine.connect', { name })}
        </Button>
      </div>
    </form>
  )
}

/** A command to run on the machine, one part after the other, each with its reason. */
function Command({ machine: { name, setup }, which, children }: {
  machine: MachineView
  which: 'install' | 'uninstall'
  /** What to do next, beside the copy. */
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  if (!setup) return null
  const parts =
    which === 'install'
      ? installCommand(setup.user, setup.publicKey).map(({ step, code }) => ({ code, why: t(`machine.install.step.${step}`) }))
      : uninstallCommand(setup.user).map(({ step, code }) => ({ code, why: t(`machine.uninstall.step.${step}`) }))
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button
          onClick={() => {
            void run({ type: 'machine/copy', machine: name, which }).then(({ ok }) => {
              setCopied(ok)
            })
          }}
        >
          {t('machine.copy')}
        </Button>
        {copied && (
          <span role="status" className="px-2 text-dim">
            {t('machine.copied')}
          </span>
        )}
        {children}
      </div>
      <ol className="command">
        {parts.map(({ code, why }, index) => (
          <li key={index}>
            <pre>{code}</pre>
            <p>{why}</p>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** Under the readings: the command again, how to undo it, and how to leave. */
export function MachineConnection({ machine }: { machine: MachineView }) {
  const { t } = useTranslation()
  const { perform, busy, error } = useAction()
  const [shown, setShown] = useState<'install' | 'uninstall' | null>(null)
  useEscape(() => {
    setShown(null)
  }, shown !== null)
  const toggle = (which: 'install' | 'uninstall') => (
    <LinkButton
      aria-expanded={shown === which}
      onClick={() => {
        setShown(shown === which ? null : which)
      }}
    >
      {t(`machine.${which}.show`)}
    </LinkButton>
  )
  return (
    <section className="machine-steps connection" aria-label={t('machine.connection')}>
      <div className="flex flex-wrap gap-6 text-dim">
        {toggle('install')}
        {toggle('uninstall')}
      </div>
      {shown && <p className="max-w-[72ch] text-dim">{t(`machine.${shown}.again`)}</p>}
      {shown && <Command key={shown} machine={machine} which={shown} />}
      {shown === 'uninstall' && (
        <div>
          <ErrorText error={error} />
          <Button disabled={busy} onClick={() => void perform({ type: 'machine/forget', machine: machine.name })}>
            {t('machine.disconnect')}
          </Button>
        </div>
      )}
    </section>
  )
}
