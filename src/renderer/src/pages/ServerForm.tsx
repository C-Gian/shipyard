import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { plainDateSchema, type Server } from '../../../shared/model'
import { DeleteButton } from '@/components/DeleteButton'
import { ErrorText, Main, PageTitle } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/fields'
import { editableCents, parseCents, useFormat } from '@/lib/format'
import { useAction, useEscape } from '@/lib/hooks'
import { externalLink } from '@/lib/links'
import { useNavigation } from '@/lib/navigation'
import { useAppState } from '@/lib/state'

const examplePanel = 'https://panel.example.com'

export function ServerForm({ server }: { server: Server | null }) {
  const { t, i18n } = useTranslation()
  const format = useFormat()
  const { go } = useNavigation()
  const { billing } = useAppState()
  const { perform, busy, error } = useAction()
  const [checked, setChecked] = useState(false)
  const [draft, setDraft] = useState({
    name: server?.name ?? '',
    provider: server?.provider ?? '',
    panelUrl: server?.panelUrl ?? '',
    cost: server ? editableCents(server.renewal.costCents, i18n.language) : '',
    date: server?.renewal.date ?? ''
  })
  const change = (part: Partial<typeof draft>): void => {
    setDraft((current) => ({ ...current, ...part }))
  }
  const cost = parseCents(draft.cost)
  const wrong = {
    name: draft.name.trim() === '',
    cost: cost === null || cost < 0,
    date: !plainDateSchema.safeParse(draft.date).success,
    panelUrl: draft.panelUrl.trim() !== '' && externalLink(draft.panelUrl.trim()) === null
  }
  const problem = (field: keyof typeof wrong, text: string): string | null => (checked && wrong[field] ? text : null)
  const leave = (serverId: string | null = server?.id ?? null): void => {
    go({ page: 'servers', serverId })
  }
  useEscape(() => {
    leave()
  })
  const changesEstimate =
    server !== null &&
    billing.balance !== null &&
    (draft.date !== server.renewal.date || cost !== server.renewal.costCents)

  const save = async (): Promise<void> => {
    setChecked(true)
    const first = Object.entries(wrong).find(([, isWrong]) => isWrong)?.[0]
    if (first !== undefined || cost === null) {
      document.getElementById(`field-${first}`)?.querySelector('input')?.focus()
      return
    }
    const saved = await perform({
      type: 'server/save',
      server: {
        id: server?.id ?? null,
        name: draft.name.trim(),
        provider: draft.provider.trim(),
        panelUrl: draft.panelUrl.trim() || null,
        // The interface only creates monthly renewals; yearly ones keep their frequency.
        renewal: { costCents: cost, date: draft.date, frequency: server?.renewal.frequency ?? 'monthly' }
      }
    })
    if (saved?.id !== undefined) leave(saved.id)
  }

  return (
    <Main>
      <PageTitle title={server ? t('servers.edit', { name: server.name }) : t('servers.add')} />
      <form
        noValidate
        className="mt-5.5 flex max-w-155 flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <div id="field-name">
          <Field label={t('servers.name')} error={problem('name', t('form.nameMissing'))}>
            {(field) => (
              <Input
                {...field}
                autoFocus
                maxLength={60}
                value={draft.name}
                placeholder={t('servers.namePlaceholder')}
                onChange={(event) => {
                  change({ name: event.target.value })
                }}
              />
            )}
          </Field>
        </div>
        <div className="grid gap-4 medium:grid-cols-2">
          <div id="field-cost">
            <Field
              label={t('servers.costMonthly')}
              help={
                billing.vat.included
                  ? t('servers.costHelpIncluded')
                  : t('servers.costHelpExcluded', { rate: format.percent(billing.vat.rateBasisPoints / 100, 0) })
              }
              error={problem('cost', t('servers.costWrong'))}
            >
              {(field) => (
                <Input
                  {...field}
                  inputMode="decimal"
                  className="tabular-nums"
                  value={draft.cost}
                  placeholder={editableCents(999, i18n.language)}
                  onChange={(event) => {
                    change({ cost: event.target.value })
                  }}
                />
              )}
            </Field>
          </div>
          <div id="field-date">
            <Field label={t('servers.date')} help={t('servers.dateHelp')} error={problem('date', t('servers.dateWrong'))}>
              {(field) => (
                <Input
                  {...field}
                  type="date"
                  className="tabular-nums"
                  value={draft.date}
                  onChange={(event) => {
                    change({ date: event.target.value })
                  }}
                />
              )}
            </Field>
          </div>
        </div>
        {changesEstimate && (
          <p role="status" className="text-text">
            {t('servers.estimateHint')}
          </p>
        )}
        <Field label={t('servers.provider')} help={t('servers.providerHelp')}>
          {(field) => (
            <Input
              {...field}
              maxLength={60}
              value={draft.provider}
              onChange={(event) => {
                change({ provider: event.target.value })
              }}
            />
          )}
        </Field>
        <div id="field-panelUrl">
          <Field
            label={t('servers.panelUrl')}
            help={t('form.linkHelp')}
            error={problem('panelUrl', t('form.addressWrong'))}
          >
            {(field) => (
              <Input
                {...field}
                value={draft.panelUrl}
                placeholder={examplePanel}
                onChange={(event) => {
                  change({ panelUrl: event.target.value })
                }}
              />
            )}
          </Field>
        </div>
        <ErrorText error={error} />
        <div className="flex flex-wrap gap-2">
          <Button primary type="submit" disabled={busy}>
            {t(server ? 'common.save' : 'servers.add')}
          </Button>
          <Button
            onClick={() => {
              leave()
            }}
          >
            {t('common.cancel')}
          </Button>
          {server && (
            <DeleteButton
              label={t('form.deleteServer')}
              question={t('form.deleteServerAsk', { name: server.name })}
              command={{ type: 'server/delete', id: server.id }}
              onDeleted={() => {
                leave(null)
              }}
            />
          )}
        </div>
      </form>
    </Main>
  )
}
