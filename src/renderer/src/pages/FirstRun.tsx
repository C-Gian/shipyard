import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { TokenKind } from '../../../shared/state'
import { DataRepositoryForm } from '@/components/DataRepositoryForm'
import { ErrorText } from '@/components/layout'
import { Line, type Stop } from '@/components/Line'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/fields'
import { editableCents, parseCents } from '@/lib/format'
import { useAction } from '@/lib/hooks'
import { run, useAppState } from '@/lib/state'

const steps = ['data', 'github', 'credit'] as const
const icons = { data: 'servers', github: 'build', credit: 'credit' } as const

/** Three steps, all of them optional. */
export function FirstRun() {
  const { t } = useTranslation()
  const [step, setStep] = useState(0)
  const next = (): void => {
    if (step < steps.length - 1) setStep(step + 1)
    else void run({ type: 'setup/finish' })
  }
  const current = steps[step] ?? 'data'

  return (
    <main className="solo scroll-y">
      <div>
        <h1 className="verdict">{t('setup.headline')}</h1>
        <Line
          label={t('setup.steps')}
          stops={steps.map((name, index): Stop => {
            const done = index < step
            const stop: Stop = {
              icon: icons[name],
              title: t(`setup.${name}Stop`),
              detail: t(done ? 'line.done' : index === step ? 'setup.now' : 'setup.next'),
              state: done ? 'done' : index === step ? 'ok' : 'off'
            }
            return index < steps.length - 1 ? { ...stop, leg: { state: done ? 'on' : 'off' } } : stop
          })}
        />
        <p className="mb-4 text-dim">{t('setup.demoText')}</p>
        <Button
          onClick={() => {
            void run({ type: 'setup/finish' }).then(() => run({ type: 'preferences/demo', enabled: true }))
          }}
        >
          {t('setup.demo')}
        </Button>
      </div>
      <section key={current} aria-labelledby="step-title" className="grid max-w-140 gap-6">
        <h2 id="step-title" className="text-[32px]/10 tracking-[-0.03em]">
          {t(`setup.${current}Title`)}
        </h2>
        <p className="text-[20px]/8 text-dim">{t(`setup.${current}Text`)}</p>
        {current === 'data' && <DataStep onDone={next} />}
        {current === 'github' && (
          <TokenStep kind="github" label={t('setup.githubToken')} onDone={next} skip={<Skip onClick={next} />} />
        )}
        {current === 'credit' && <CreditStep onDone={next} />}
      </section>
    </main>
  )
}

function Skip({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation()
  return <Button onClick={onClick}>{t('setup.skip')}</Button>
}

/** First the token, then the repository that it can write. */
function DataStep({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation()
  const { connections } = useAppState()
  const { tokens, dataRepository, dataProblem } = connections
  if (tokens.data.lastFour === null)
    return <TokenStep kind="data" label={t('setup.dataToken')} skip={<Skip onClick={onDone} />} />

  const problems = {
    'not-found': t('connections.dataNotFound'),
    public: t('connections.dataPublic'),
    'read-only': t('connections.dataReadOnly')
  }
  if (dataRepository !== null && dataProblem === null)
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="text-dim">{dataRepository}</p>
        <Button primary onClick={onDone}>
          {t('setup.continue')}
        </Button>
      </div>
    )
  return (
    <div className="flex flex-col gap-4">
      {dataProblem && (
        <p role="alert" className="max-w-140 text-slow">
          {problems[dataProblem]}
        </p>
      )}
      <DataRepositoryForm current={dataRepository} submit={t('setup.connect')} />
      <div>
        <Skip onClick={onDone} />
      </div>
    </div>
  )
}

interface TokenStepProps {
  kind: TokenKind
  label: string
  onDone?: () => void
  skip: ReactNode
}

function TokenStep({ kind, label, onDone, skip }: TokenStepProps) {
  const { t } = useTranslation()
  const { connections } = useAppState()
  const { perform, busy, error } = useAction()
  const [token, setToken] = useState('')
  const [wrong, setWrong] = useState(false)

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        const value = token.trim()
        if (!/^[\x21-\x7e]{8,500}$/.test(value)) {
          setWrong(true)
          return
        }
        void perform({ type: 'token/save', kind, token: value }).then((saved) => {
          setToken('')
          if (saved) onDone?.()
        })
      }}
    >
      <div className="max-w-140">
        <Field
          label={label}
          help={t(connections.encryption ? 'setup.encrypted' : 'connections.noEncryption')}
          error={wrong ? t('connections.tokenWrong') : null}
        >
          {(field) => (
            <Input
              {...field}
              type="password"
              value={token}
              placeholder={t('connections.paste')}
              onChange={(event) => {
                setToken(event.target.value)
                setWrong(false)
              }}
            />
          )}
        </Field>
        <ErrorText error={error} />
      </div>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button primary type="submit" disabled={busy || !connections.encryption}>
          {t('setup.connect')}
        </Button>
        {skip}
      </div>
    </form>
  )
}

function CreditStep({ onDone }: { onDone: () => void }) {
  const { t, i18n } = useTranslation()
  const { perform, busy, error } = useAction()
  const [amount, setAmount] = useState('')
  const [wrong, setWrong] = useState(false)

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        const cents = parseCents(amount)
        if (cents === null) {
          setWrong(true)
          return
        }
        void perform({ type: 'billing/correct', cents }).then((saved) => {
          if (saved) onDone()
        })
      }}
    >
      <div className="max-w-140">
        <Field
          label={t('credit.amountShown')}
          help={t('setup.correctLater')}
          error={wrong ? t('credit.amountWrong') : null}
        >
          {(field) => (
            <Input
              {...field}
              inputMode="decimal"
              value={amount}
              placeholder={editableCents(2000, i18n.language)}
              onChange={(event) => {
                setAmount(event.target.value)
                setWrong(false)
              }}
            />
          )}
        </Field>
        <ErrorText error={error} />
      </div>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button primary type="submit" disabled={busy}>
          {t('setup.finish')}
        </Button>
        <Skip onClick={onDone} />
      </div>
    </form>
  )
}
