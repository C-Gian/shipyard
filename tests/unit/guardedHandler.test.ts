import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { guardedHandler } from '../../src/main/guardedHandler'
import { appUrl, isOwnUrl } from '../../src/main/urls'

const own = { senderFrame: { url: appUrl, parent: null } }

function setup() {
  const inner = vi.fn((_event: unknown, action: string) => `done ${action}`)
  return { inner, handler: guardedHandler(isOwnUrl, z.tuple([z.enum(['close'])]), inner) }
}

describe('guardedHandler', () => {
  it('runs the handler for a valid message', () => {
    expect(setup().handler(own, 'close')).toBe('done close')
  })

  it.each([
    ['another page', { senderFrame: { url: 'https://example.com/', parent: null } }],
    ['a frame inside the page', { senderFrame: { url: appUrl, parent: {} } }],
    ['a frame that no longer exists', { senderFrame: null }]
  ])('refuses %s', (_name, event) => {
    const { handler, inner } = setup()
    expect(() => handler(event, 'close')).toThrow('unknown sender')
    expect(inner).not.toHaveBeenCalled()
  })

  it.each([[[]], [['explode']], [['close', 'extra']], [[{ action: 'close' }]]])(
    'refuses the arguments %j',
    (args) => {
      const { handler, inner } = setup()
      expect(() => handler(own, ...args)).toThrow('invalid arguments')
      expect(inner).not.toHaveBeenCalled()
    }
  )

  it('does not repeat the refused content in the error', () => {
    expect(() => setup().handler(own, 'private words')).toThrow(/^(?!.*private).*$/)
  })
})
