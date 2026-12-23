import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TitleBar } from '@/components/TitleBar'

/** Temporary page: Home takes its place in milestone 3. */
export function App() {
  const { t } = useTranslation()
  const [version, setVersion] = useState<string>()

  useEffect(() => {
    void window.shipyard.getAppInfo().then((info) => {
      setVersion(info.version)
    })
  }, [])

  return (
    <div className="flex h-full flex-col">
      <TitleBar />
      <main className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto px-6 pt-3.5 pb-6 medium:px-8 medium:pt-5 large:pr-12 large:pl-13 wide:px-16">
        <div className="my-auto max-w-155 pb-5 medium:pb-15">
          <h1 className="text-[38px]/[42px] tracking-[-0.05em] text-balance medium:text-[52px]/[56px]">
            {t('welcome.title')}
          </h1>
          {version !== undefined && (
            <p className="mt-3.5 text-[18px]/[27px] text-text tabular-nums">
              {t('app.version', { version })}
            </p>
          )}
        </div>
      </main>
    </div>
  )
}
