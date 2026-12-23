import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { TokenKind } from '../../../shared/state'
import { DataRepositoryForm } from '@/components/DataRepositoryForm'
import { ErrorText, Main, Side } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/fields'
import { editableCents, parseCents } from '@/lib/format'
import { useAction } from '@/lib/hooks'
import { run, useAppState } from '@/lib/state'
import { cn } from '@/lib/utils'

const steps = ['data', 'github', 'credit'] as const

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
    <>
      <Side label={t('app.name')}>
        <div className="flex-none pt-6.5 pr-3.5 pb-5 pl-5 medium:pr-5 medium:pl-6 large:px-9">
          <p className="text-[40px]/[44px] tracking-[-0.045em]">{t('setup.headline')}</p>
        </div>
        <ol className="flex-1 pr-1 pl-2 medium:pr-2 medium:pl-3 large:pr-3.5 large:pl-6">
          {steps.map((name, index) => (
            <li key={name}>
              <button
                type="button"
                aria-current={index === step ? 'step' : undefined}
                className={cn(
                  'grid h-11 w-full grid-cols-[22px_minmax(0,1fr)] items-center gap-x-2.5 rounded-md px-3 text-left hover:bg-row-hover aria-[current]:bg-row-selected medium:gap-x-3.25',
                  index > step && 'text-dim'
                )}
                onClick={() => {
                  setStep(index)
                }}
              >
                <span className="flex justify-center tabular-nums">
                  {index < step ? (
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 18 18"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      aria-hidden="true"
                    >
                      <path d="m3 9.500 4 4 8-9" />
                    </svg>
                  ) : (
                    index + 1
                  )}
                </span>
                <span className="truncate text-[17px]">{t(`setup.${name}Title`)}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="flex-none border-t border-line py-4 pr-3.5 pl-5 medium:pr-5 medium:pl-6 large:px-9">
          <p className="mb-3 text-dim">{t('setup.demoText')}</p>
          <Button
            onClick={() => {
              void run({ type: 'setup/finish' }).then(() => run({ type: 'preferences/demo', enabled: true }))
            }}
          >
            {t('setup.demo')}
          </Button>
        </div>
      </Side>
      <Main key={current}>
        <div className="my-auto max-w-155 pb-5 medium:pb-15">
          <span className="text-dim">{t('setup.step', { step: step + 1 })}</span>
          <h1 className="text-[38px]/[42px] tracking-[-0.05em] text-balance medium:text-[52px]/[56px]">
            {t(`setup.${current}Title`)}
          </h1>
          <p className="mt-3.5 mb-5.5 max-w-[46ch] text-[18px]/[27px] text-text">{t(`setup.${current}Text`)}</p>
          {current === 'data' && <DataStep onDone={next} />}
          {current === 'github' && (
            <TokenStep kind="github" label={t('setup.githubToken')} onDone={next} skip={<Skip onClick={next} />} />
          )}
          {current === 'credit' && <CreditStep onDone={next} />}
        </div>
      </Main>
    </>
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
          {t('setup.next')}
        </Button>
      </div>
    )
  return (
    <div className="flex flex-col gap-4">
      {dataProblem && (
        <p role="alert" className="max-w-115 text-slow">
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
      <div className="max-w-115">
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
      <div className="mt-5 flex flex-wrap gap-2">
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
      <div className="max-w-115">
        <Field
          label={t('credit.amountShown')}
          help={t('setup.correctLater')}
          error={wrong ? t('credit.amountWrong') : null}
        >
          {(field) => (
            <Input
              {...field}
              inputMode="decimal"
              className="tabular-nums"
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
      <div className="mt-5 flex flex-wrap gap-2">
        <Button primary type="submit" disabled={busy}>
          {t('setup.finish')}
        </Button>
        <Skip onClick={onDone} />
      </div>
    </form>
  )
}
