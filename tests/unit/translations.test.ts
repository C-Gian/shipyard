import { describe, expect, it } from 'vitest'
import en from '../../src/renderer/src/i18n/en.json'
import it_ from '../../src/renderer/src/i18n/it.json'

function flatten(value: object, prefix = ''): [string, string][] {
  return Object.entries(value).flatMap(([key, item]: [string, unknown]) =>
    typeof item === 'object' && item !== null
      ? flatten(item, `${prefix}${key}.`)
      : [[prefix + key, String(item)] as [string, string]]
  )
}

const english = new Map(flatten(en))
const italian = new Map(flatten(it_))
const placeholders = (text = '') => (text.match(/{{\w+}}/g) ?? []).sort()

describe('translations', () => {
  it('have the same keys in both languages', () => {
    expect([...italian.keys()].sort()).toEqual([...english.keys()].sort())
  })

  it('have no empty text and keep the same placeholders', () => {
    for (const [key, text] of english) {
      expect(text.trim(), key).not.toBe('')
      expect(italian.get(key)?.trim(), key).not.toBe('')
      expect(placeholders(italian.get(key)), key).toEqual(placeholders(text))
    }
  })
})
