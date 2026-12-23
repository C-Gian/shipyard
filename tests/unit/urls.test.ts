import { describe, expect, it } from 'vitest'
import { appUrl, externalUrl, isOwnUrl } from '../../src/main/urls'

describe('externalUrl', () => {
  it.each(['https://project.example.com/', 'http://project.example.com/a?b=c'])('opens %s', (url) => {
    expect(externalUrl(url)).toBe(url)
  })

  it.each([
    'file:///C:/Windows/System32/calc.exe',
    'javascript:alert(1)',
    'data:text/html,hello',
    'ms-settings:privacy',
    'mailto:someone@example.com',
    'app://shipyard/index.html',
    'https://known.example.com@other.example.com/',
    'not a url',
    ''
  ])('refuses %s', (url) => {
    expect(externalUrl(url)).toBeNull()
  })
})

describe('isOwnUrl', () => {
  it('accepts only the pages of the app', () => {
    expect(isOwnUrl(appUrl)).toBe(true)
    expect(isOwnUrl('app://shipyard.example.com/index.html')).toBe(false)
    expect(isOwnUrl('https://shipyard/index.html')).toBe(false)
    expect(isOwnUrl('file:///index.html')).toBe(false)
    expect(isOwnUrl('')).toBe(false)
  })

  it('accepts the dev server only when there is one, and only on its exact origin', () => {
    const dev = 'http://localhost:5173'
    expect(isOwnUrl('http://localhost:5173/index.html', dev)).toBe(true)
    expect(isOwnUrl('http://localhost:5173/index.html')).toBe(false)
    expect(isOwnUrl('http://localhost:5174/', dev)).toBe(false)
    expect(isOwnUrl('http://localhost:5173.example.com/', dev)).toBe(false)
  })
})
