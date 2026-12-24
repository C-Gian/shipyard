import { useTranslation } from 'react-i18next'
import type { MachineView } from '../../../shared/machine'
import { MachineCommand } from '@/components/MachineCommand'
import { ErrorText } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { useAction } from '@/lib/hooks'

/** The machine does not accept the key: try again by hand, and where to look. */
export function MachineRefused({ machine }: { machine: MachineView }) {
  const { t } = useTranslation()
  const { perform, error } = useAction()
  const { name, setup, busy } = machine
  const user = setup?.user ?? ''
  return (
    <section aria-label={t('machine.refused.title')} className="refused">
      <p role="status">{t('machine.refused.text', { name })}</p>
      <div className="flex flex-wrap gap-2">
        <Button primary={machine.guide === null} disabled={busy} onClick={() => void perform({ type: 'machine/read', machine: name })}>
          {t(busy ? 'machine.trying' : 'machine.tryAgain')}
        </Button>
        {machine.guide === null && (
          <Button
            disabled={busy}
            onClick={() => void perform({ type: 'machine/guide', machine: name, guide: { which: 'install', step: 'login' } })}
          >
            {t('machine.install.open')}
          </Button>
        )}
        <ErrorText error={error} className="basis-full" />
      </div>
      <h3>{t('machine.refused.check')}</h3>
      <MachineCommand machine={machine} which="allowed" where="pc" see={t('machine.refused.see')} />
      <ul>
        <li>{t('machine.refused.allowed', { user })}</li>
        <li>{t('machine.refused.nothing')}</li>
      </ul>
      <p className="text-slow">{t('machine.refused.careful')}</p>
    </section>
  )
}
