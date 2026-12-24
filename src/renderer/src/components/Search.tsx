import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/Icon'
import { useEscape } from '@/lib/hooks'
import { useNavigation } from '@/lib/navigation'

export function Search() {
  const { t } = useTranslation()
  const { query, setQuery } = useNavigation()
  const input = useRef<HTMLInputElement>(null)
  useEscape(() => {
    setQuery('')
    input.current?.blur()
  }, query !== '')

  useEffect(() => {
    if (searchWaiting) input.current?.focus()
    searchWaiting = false
  }, [])

  return (
    <label className="find">
      <Icon name="search" />
      <input
        ref={input}
        data-search
        value={query}
        placeholder={t('search.projects')}
        aria-label={t('search.projects')}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => {
          setQuery(event.target.value)
        }}
      />
      <kbd aria-hidden="true" className="font-sans text-[14px]">
        {'/'}
      </kbd>
    </label>
  )
}

let searchWaiting = false

/** Goes to the search from any page. On another page it is not there yet: it takes the focus when it appears. */
export function focusSearch(): void {
  const field = document.querySelector<HTMLInputElement>('[data-search]')
  if (field) field.focus()
  else searchWaiting = true
}
