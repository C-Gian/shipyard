import { useTranslation } from 'react-i18next'
import { SettingsRows } from '@/components/SettingsRow'
import { TitleBar } from '@/components/TitleBar'
import { UpdatesRow } from '@/components/UpdatesRow'

/** Temporary page: Home takes its place in milestone 3. */
export function App() {
  const { t } = useTranslation()
  return (
    <div className="flex h-full flex-col">
      <TitleBar />
      <main className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto px-6 pt-3.5 pb-6 medium:px-8 medium:pt-5 large:pr-12 large:pl-13 wide:px-16">
        <h1 className="text-[34px]/[40px] tracking-[-0.035em]">{t('updates.title')}</h1>
        <SettingsRows>
          <UpdatesRow />
        </SettingsRows>
      </main>
    </div>
  )
}
