import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  defaultMachineUser,
  machineAddressSchema,
  machinePortSchema,
  machineUserSchema,
  ownerUserSchema,
  stepsOf,
  type GuideStep,
  type MachineGuide as Guide,
  type MachineView
} from '../../../shared/machine'
import { exampleResult, findFingerprint, removedLine } from '../../../shared/machineSetup'
import { ErrorText, Say } from '@/components/layout'
import { MachineCommand } from '@/components/MachineCommand'
import { MachineRefused } from '@/components/MachineRefused'
import { Button } from '@/components/ui/button'
import { Field, Input, TextArea } from '@/components/ui/fields'
import { LinkButton } from '@/components/ui/link-button'
import { useFormat } from '@/lib/format'
import { useAction, useEscape, type Action } from '@/lib/hooks'
import { run } from '@/lib/state'
import { cn } from '@/lib/utils'

const exampleAddress = 'vps.example.com'

/** Connecting a machine, or taking Shipyard away from it: one step for each screen. */
export function MachineGuide({ machine, guide }: { machine: MachineView; guide: Guide }) {
  const { t } = useTranslation()
  const action = useAction()
  const { name, step: link, setup } = machine
  const { which, step } = guide
  const steps = stepsOf(which)
  const at = steps.indexOf(step)
  /** The form with the details comes before the first step. */
  const number = (index: number): number => index + (steps[0] === 'data' ? 0 : 1)
  const known = link === 'connected' || link === 'changed'

  const goTo = (to: GuideStep) => action.perform({ type: 'machine/guide', machine: name, guide: { which, step: to } })
  const move = (by: 1 | -1) => () => {
    const to = steps[at + by]
    if (to) void goTo(to)
  }
  const close = (): void => {
    void action.perform({ type: 'machine/guide', machine: name, guide: null })
  }
  const forget = (): void => {
    void action.perform({ type: 'machine/forget', machine: name })
  }
  useEscape(close, known)

  const nav = (forward: ReactNode) => (
    <>
      <ErrorText error={action.error} />
      <div className="flex flex-wrap items-center gap-2">
        {forward}
        {at > 0 && (
          <Button disabled={action.busy} onClick={move(-1)}>
            {t('machine.back')}
          </Button>
        )}
      </div>
    </>
  )
  const next = (label: string) => (
    <Button primary disabled={action.busy} onClick={move(1)}>
      {label}
    </Button>
  )

  const words = { name, user: setup?.user ?? defaultMachineUser, owner: setup?.owner ?? '…' }
  const body = (): { title: string; text: string; tone?: 'down'; content: ReactNode } => {
    if (step === 'data')
      return machine.rejected
        ? { title: t('machine.rejected.title'), text: t('machine.rejected.text', words), tone: 'down', content: <Details machine={machine} /> }
        : { title: t('machine.none.title'), text: t('machine.none.text', words), content: <Details machine={machine} /> }
    if (step === 'login')
      return {
        title: t('machine.login.title'),
        text: t(`machine.login.${which}`, words),
        content: (
          <>
            <MachineCommand machine={machine} which="login" where="pc" see={t('machine.login.see', words)} autoFocus />
            {nav(next(t('machine.next')))}
          </>
        )
      }
    if (step === 'sudo')
      return {
        title: t('machine.sudo.title'),
        text: t('machine.sudo.text'),
        content: (
          <>
            <MachineCommand machine={machine} which="sudo" where="vps" see={t('machine.sudo.see')} autoFocus />
            {nav(next(t('machine.next')))}
          </>
        )
      }
    if (step === 'command')
      return {
        title: t(`machine.${which}.title`),
        text: t(`machine.${which}.text`, words),
        content: (
          <>
            <MachineCommand
              machine={machine}
              which={which}
              where="vps"
              see={t(`machine.${which}.see`, { line: removedLine })}
              autoFocus
            />
            {nav(next(t('machine.next')))}
          </>
        )
      }
    if (step === 'result')
      return {
        title: t('machine.result.title'),
        text: t('machine.result.text'),
        content: (
          <>
            <div className="command">
              <p className="text-dim">{t('machine.result.example')}</p>
              <pre>{exampleResult}</pre>
              <p className="see">{t('machine.result.wrong', words)}</p>
            </div>
            {nav(
              <Button
                primary
                disabled={action.busy}
                onClick={() => {
                  void goTo('fingerprint').then((moved) => {
                    // A key that is already confirmed needs no question.
                    if (moved && link !== 'connected') void action.perform({ type: 'machine/ask-key', machine: name })
                  })
                }}
              >
                {t('machine.result.yes')}
              </Button>
            )}
          </>
        )
      }
    if (step === 'fingerprint')
      return {
        title: t('machine.confirm.title', words),
        text: t(link === 'connected' ? 'machine.confirm.already' : 'machine.confirm.text', words),
        content: <Fingerprint machine={machine} action={action} nav={nav} />
      }
    return {
      title: t(`machine.finish.${which}`),
      text: t(`machine.finish.${which}Text`, words),
      content: (
        <>
          <MachineCommand machine={machine} which="exit" where="vps" see={t('machine.finish.see')} autoFocus />
          {which === 'install' ? (
            <FirstReading machine={machine} />
          ) : (
            <p className="max-w-[72ch] text-dim">{t('machine.finish.others', words)}</p>
          )}
          {nav(
            which === 'install' ? (
              <Button primary disabled={action.busy || !machine.reading || machine.problem !== null} onClick={close}>
                {t('machine.finish.done')}
              </Button>
            ) : (
              <Button primary disabled={action.busy} onClick={forget}>
                {t('machine.disconnect')}
              </Button>
            )
          )}
        </>
      )
    }
  }
  const { title, text, tone, content } = body()

  return (
    <>
      <Say verdict={title} tone={tone ?? 'normal'}>
        {text}
      </Say>
      <div className="guide">
        <div key={step} className="guide-step">
          {content}
          {known && (
            <div className="flex flex-wrap gap-6 text-dim">
              <LinkButton onClick={close}>{t('machine.close')}</LinkButton>
              {which === 'uninstall' && step !== 'finish' && (
                <LinkButton title={t('machine.onlyHereHelp')} onClick={forget}>
                  {t('machine.onlyHere')}
                </LinkButton>
              )}
            </div>
          )}
        </div>
        <nav aria-label={t('machine.steps')} className="guide-list">
          <ol>
            {steps.map((each, index) => (
              <li key={each}>
                <button
                  type="button"
                  aria-current={index === at ? 'step' : undefined}
                  disabled={index > at || action.busy}
                  onClick={() => {
                    if (index < at) void goTo(each)
                  }}
                >
                  <span className={cn('number', index < at && 'done')}>{number(index) || '·'}</span>
                  {t(each === 'command' ? `machine.step.${which}` : `machine.step.${each}`)}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </div>
    </>
  )
}

/** Where the machine is, and with which users. Nothing is contacted here. */
function Details({ machine: { name, setup } }: { machine: MachineView }) {
  const { t } = useTranslation()
  const { perform, busy, error } = useAction()
  const [address, setAddress] = useState(setup?.address ?? '')
  const [port, setPort] = useState(String(setup?.port ?? 22))
  const [owner, setOwner] = useState(setup?.owner ?? '')
  const [user, setUser] = useState(setup?.user ?? defaultMachineUser)
  const [advanced, setAdvanced] = useState(false)
  const [checked, setChecked] = useState(false)
  const goodAddress = machineAddressSchema.safeParse(address).success
  const goodPort = machinePortSchema.safeParse(Number(port)).success
  const goodOwner = ownerUserSchema.safeParse(owner.trim()).success
  const same = user.trim() === owner.trim()
  const goodUser = machineUserSchema.safeParse(user.trim()).success && !same

  return (
    <form
      noValidate
      className="grid gap-6"
      aria-label={t('machine.step.data')}
      onSubmit={(event) => {
        event.preventDefault()
        setChecked(true)
        if (!goodUser) setAdvanced(true)
        if (!goodAddress || !goodPort || !goodOwner || !goodUser) return
        void perform({
          type: 'machine/connect',
          machine: name,
          address: address.trim(),
          port: Number(port),
          user: user.trim(),
          owner: owner.trim()
        })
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
        <Field label={t('machine.port')} help={t('machine.portHelp')} error={checked && !goodPort ? t('machine.portWrong') : null}>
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
        <Field label={t('machine.owner')} help={t('machine.ownerHelp')} error={checked && !goodOwner ? t('machine.ownerWrong') : null}>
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
      </div>
      <div className="grid justify-items-start gap-4">
        <LinkButton
          className="text-dim"
          aria-expanded={advanced}
          onClick={() => {
            setAdvanced(!advanced)
          }}
        >
          {t('machine.advanced')}
        </LinkButton>
        {advanced && (
          <Field
            className="w-full max-w-[480px]"
            label={t('machine.user')}
            help={t('machine.userHelp')}
            error={checked && !goodUser ? t(same ? 'machine.userSame' : 'machine.userWrong') : null}
          >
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
        )}
      </div>
      <ErrorText error={error} />
      <div>
        <Button primary type="submit" disabled={busy}>
          {t('machine.next')}
        </Button>
      </div>
    </form>
  )
}

/** Is it really that machine? The owner looks, or lets Shipyard look in the result. */
function Fingerprint({ machine, action, nav }: { machine: MachineView; action: Action; nav: (forward: ReactNode) => ReactNode }) {
  const { t } = useTranslation()
  const { name, fingerprint, step } = machine
  const [pasted, setPasted] = useState('')
  const { perform, busy } = action

  if (fingerprint === null)
    return nav(
      <Button primary disabled={busy} onClick={() => void perform({ type: 'machine/ask-key', machine: name })}>
        {t(busy ? 'machine.confirm.asking' : 'machine.confirm.show')}
      </Button>
    )
  if (step === 'connected')
    return (
      <>
        <p className="fingerprint">{fingerprint}</p>
        {nav(
          <Button
            primary
            disabled={busy}
            onClick={() => {
              void perform({ type: 'machine/guide', machine: name, guide: { which: 'install', step: 'finish' } }).then((moved) => {
                if (moved) void perform({ type: 'machine/read', machine: name })
              })
            }}
          >
            {t('machine.next')}
          </Button>
        )}
      </>
    )
  const compared = pasted.trim() === '' ? null : findFingerprint(pasted, fingerprint)
  return (
    <>
      <p className="fingerprint">{fingerprint}</p>
      <Field className="max-w-[960px]" label={t('machine.confirm.paste')} help={t('machine.confirm.pasteHelp')}>
        {(field) => (
          <TextArea
            {...field}
            className="h-28"
            spellCheck={false}
            value={pasted}
            onChange={(event) => {
              setPasted(event.target.value)
            }}
          />
        )}
      </Field>
      {compared && (
        <p role="status" className={cn(compared === 'found' && 'text-online', compared === 'different' && 'text-down')}>
          {t(`machine.confirm.${compared}`)}
        </p>
      )}
      {nav(
        <>
          <Button
            primary
            disabled={busy || compared === 'different'}
            onClick={() => void perform({ type: 'machine/trust', machine: name, fingerprint })}
          >
            {t('machine.confirm.yes')}
          </Button>
          <Button disabled={busy} onClick={() => void perform({ type: 'machine/reject', machine: name })}>
            {t('machine.confirm.no')}
          </Button>
        </>
      )}
    </>
  )
}

/** The proof that everything works, or what to do when it does not. */
function FirstReading({ machine }: { machine: MachineView }) {
  const { t } = useTranslation()
  const format = useFormat()
  const { name, reading, problem, busy } = machine
  if (problem === 'refused') return <MachineRefused machine={machine} />
  if (problem !== null)
    return (
      <div className="grid justify-items-start gap-4">
        <p role="status">{`${t('machine.unavailable')}. ${t(`machine.problem.${problem}`, { name })}`}</p>
        <Button disabled={busy} onClick={() => void run({ type: 'machine/read', machine: name })}>
          {t(busy ? 'machine.trying' : 'machine.tryAgain')}
        </Button>
      </div>
    )
  return (
    <p role="status" className={cn('text-[20px]/8', reading && 'text-online')}>
      {reading
        ? t('machine.finish.read', {
            name,
            available: format.kilobytes(reading.memory.available),
            total: format.kilobytes(reading.memory.total)
          })
        : t('machine.finish.reading', { name })}
    </p>
  )
}
