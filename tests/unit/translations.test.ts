import { describe, expect, it } from 'vitest'
import { elideDates } from '../../src/renderer/src/i18n/elision'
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

describe('elideDates', () => {
  it.each([
    ['entro il 8 marzo', 'entro l’8 marzo'],
    ['14:09 del 11 mar', '14:09 dell’11 mar'],
    ['fino al 18 marzo', 'fino al 18 marzo'],
    ['fino al 8 mar', 'fino all’8 mar'],
    ['il 80% e il 8 per cento', 'il 80% e l’8 per cento']
  ])('%s', (text, expected) => {
    expect(elideDates(text)).toBe(expected)
  })
})
