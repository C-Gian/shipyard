import { describe, expect, it, vi } from 'vitest'
import { UpdateService, type Updater } from '../../src/main/updates/updateService'

const update = { version: '0.2.0', bytes: 1000 }

function setup(overrides: Partial<Updater> = {}) {
  const updater = {
    check: vi.fn(() => Promise.resolve<typeof update | null>(update)),
    download: vi.fn((onPercent: (percent: number) => void) => {
      onPercent(12.7)
      onPercent(100)
      return Promise.resolve()
    }),
    restart: vi.fn(),
    ...overrides
  }
  const steps: string[] = []
  const service: UpdateService = new UpdateService(
    updater,
    () => {
      const { state } = service
      steps.push(state.step === 'downloading' ? `downloading ${state.percent}` : state.step)
    },
    () => new Date('2027-03-03T14:30:00Z')
  )
  return { service, steps, updater }
}

describe('UpdateService', () => {
  it('goes from check to restart one click at a time', async () => {
    const { service, steps, updater } = setup()
    await service.check()
    expect(updater.download).not.toHaveBeenCalled()
    await service.download()
    expect(updater.restart).not.toHaveBeenCalled()
    service.restart()
    expect(updater.restart).toHaveBeenCalledOnce()
    expect(steps).toEqual(['checking', 'available', 'downloading 0', 'downloading 12', 'downloading 100', 'ready'])
  })

  it('remembers when it found nothing new', async () => {
    const { service } = setup({ check: () => Promise.resolve(null) })
    await service.check()
    expect(service.state).toEqual({ step: 'current', checkedAt: '2027-03-03T14:30:00.000Z' })
  })

  it('reports a failed check and a failed download, and both can be repeated', async () => {
    const check = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(update)
    const download = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined)
    const { service } = setup({ check, download })
    await service.check()
    expect(service.state).toEqual({ step: 'failed', during: 'check' })
    await service.check()
    await service.download()
    expect(service.state).toEqual({ step: 'failed', during: 'download' })
    await service.download()
    expect(service.state.step).toBe('ready')
  })

  it('goes back to available when cancelled, and ignores what arrives later', async () => {
    let late: (percent: number) => void = () => undefined
    const { service } = setup({
      download: (onPercent, signal) =>
        new Promise((_resolve, reject) => {
          late = onPercent
          signal.addEventListener('abort', () => {
            reject(new Error('cancelled'))
          })
        })
    })
    await service.check()
    const download = service.download()
    service.cancel()
    late(50)
    await download
    expect(service.state).toEqual({ step: 'available', ...update })
  })

  it('never restarts or downloads out of order', async () => {
    const { service, updater } = setup()
    service.restart()
    await service.download()
    expect(updater.restart).not.toHaveBeenCalled()
    expect(updater.download).not.toHaveBeenCalled()
  })
})
