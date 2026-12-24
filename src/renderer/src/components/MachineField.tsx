import { useTranslation } from 'react-i18next'
import { machineId } from '../../../shared/machine'
import { Field, Input, Select } from '@/components/ui/fields'
import type { ProjectDraft } from '@/lib/projectDraft'
import { useAppState } from '@/lib/state'

const exampleName = 'vps-alpha'
const newMachine = '+'

interface MachineFieldProps {
  draft: ProjectDraft
  wrong: boolean
  onChange: (part: Partial<ProjectDraft>) => void
}

/** None, a new one, or one that another project already uses. */
export function MachineField({ draft, wrong, onChange }: MachineFieldProps) {
  const { t } = useTranslation()
  const { machines } = useAppState()
  const { machine, machineIsNew } = draft
  const chosen = machine === '' ? undefined : machines.find(({ id }) => id === machineId(machine))
  return (
    <div className="pair">
      <Field label={t('form.machine')} help={machineIsNew ? undefined : t('form.machineHelp')}>
        {(field) => (
          <Select
            {...field}
            value={machineIsNew ? newMachine : (chosen?.name ?? machine)}
            onChange={({ target: { value } }) => {
              onChange(value === newMachine ? { machine: '', machineIsNew: true } : { machine: value, machineIsNew: false })
            }}
          >
            <option value="">{t('form.machineNone')}</option>
            {machines.map(({ id, name }) => (
              <option key={id} value={name}>
                {name}
              </option>
            ))}
            <option value={newMachine}>{t('form.machineNew')}</option>
          </Select>
        )}
      </Field>
      {machineIsNew && (
        <div id="field-machine">
          <Field
            label={t('form.machineName')}
            help={t('form.machineNameHelp')}
            error={wrong ? t(machine.trim() === '' ? 'form.machineMissing' : 'form.machineWrong') : null}
          >
            {(field) => (
              <Input
                {...field}
                autoFocus
                maxLength={60}
                value={machine}
                placeholder={exampleName}
                onChange={(event) => {
                  onChange({ machine: event.target.value })
                }}
              />
            )}
          </Field>
        </div>
      )}
    </div>
  )
}
