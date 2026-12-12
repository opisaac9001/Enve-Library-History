import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { useAudioProgress } from '../useAudioProgress'

const apiMock = vi.hoisted(() => vi.fn<(url: string, init?: RequestInit) => Promise<unknown>>())
const generation = vi.hoisted(() => vi.fn<() => number>())
vi.mock('@/lib/api', () => ({ api: apiMock, getSessionGeneration: generation }))

enableAutoUnmount(afterEach)

const ASSET_ID = 'aud_00000000-0000-4000-8000-000000000001'
const REVISION_A = 'a'.repeat(64)
const REVISION_B = 'b'.repeat(64)

function response(status: number, body: unknown = null) {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) }
}

function serverState(overrides: Record<string, unknown> = {}) {
  return {
    assetId: ASSET_ID,
    positionMs: 1_000,
    percentage: 1,
    completed: false,
    capturedAt: new Date().toISOString(),
    revision: 1,
    manifestRevision: REVISION_A,
    ...overrides,
  }
}

function puts() {
  return apiMock.mock.calls
    .filter(([, init]) => init?.method === 'PUT')
    .map(([, init]) => JSON.parse(init!.body as string) as Record<string, unknown>)
}

function setup() {
  const manifestRevision = ref(REVISION_A)
  const onManifestStale = vi.fn<() => void>()
  let progress!: ReturnType<typeof useAudioProgress>
  const wrapper = mount({
    setup() {
      progress = useAudioProgress(1, {
        manifestRevision,
        assets: [{ assetId: ASSET_ID, durationMs: 20_000 }],
        onManifestStale,
      })
      return () => null
    },
  })
  return { progress, manifestRevision, onManifestStale, unmount: () => wrapper.unmount() }
}

describe('useAudioProgress', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-01T10:00:00.000Z'))
    apiMock.mockReset()
    generation.mockReturnValue(1)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('starts a new book without parsing a 204 response', async () => {
    apiMock.mockResolvedValueOnce(new Response(null, { status: 204 }))
    const { progress } = setup()
    await progress.load()
    expect(progress.loaded.value).toBe(true)
    expect(progress.revision.value).toBe(0)
    expect(progress.resumeAssetId.value).toBeNull()
  })

  it('persists playback state when randomUUID is unavailable on an insecure origin', async () => {
    const getRandomValues = vi.fn<(bytes: Uint8Array) => Uint8Array>((bytes) => {
      bytes.fill(0)
      return bytes
    })
    vi.stubGlobal('crypto', { getRandomValues })
    apiMock.mockResolvedValue(response(200, serverState({ revision: 1 })))
    const { progress } = setup()

    expect(() => progress.update(ASSET_ID, 12)).not.toThrow()
    await vi.advanceTimersByTimeAsync(5_000)

    expect(puts()).toEqual([
      expect.objectContaining({
        positionMs: 12_000,
        operationId: '00000000-0000-4000-8000-000000000000',
      }),
    ])
    expect(getRandomValues).toHaveBeenCalledOnce()
  })

  it('stamps capturedAt when the position is captured and clamps it to the asset duration', async () => {
    apiMock.mockResolvedValue(response(200, serverState({ revision: 1 })))
    const { progress } = setup()

    progress.update(ASSET_ID, 20.3)
    await vi.advanceTimersByTimeAsync(5_000)

    expect(puts()).toEqual([expect.objectContaining({ positionMs: 20_000, capturedAt: '2026-09-01T10:00:00.000Z', baseRevision: 0 })])
    expect(progress.revision.value).toBe(1)
  })

  it('retries a network failure with the same operationId and capturedAt', async () => {
    apiMock.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue(response(200, serverState()))
    const { progress } = setup()

    progress.update(ASSET_ID, 5)
    await vi.advanceTimersByTimeAsync(10_000)

    const [first, second] = puts()
    expect(puts()).toHaveLength(2)
    expect(second!.operationId).toBe(first!.operationId)
    expect(second!.capturedAt).toBe(first!.capturedAt)
  })

  it('retries a server error but drops a write the server rejects with 400', async () => {
    apiMock.mockResolvedValueOnce(response(503)).mockResolvedValue(response(400))
    const { progress } = setup()

    progress.update(ASSET_ID, 5)
    await vi.advanceTimersByTimeAsync(60_000)

    expect(puts()).toHaveLength(2)
  })

  it('holds the write on 412 until the manifest is reloaded', async () => {
    apiMock.mockResolvedValueOnce(response(412)).mockResolvedValue(response(200, serverState()))
    const { progress, manifestRevision, onManifestStale } = setup()

    progress.update(ASSET_ID, 5)
    await vi.advanceTimersByTimeAsync(60_000)

    expect(puts()).toHaveLength(1)
    expect(onManifestStale).toHaveBeenCalledTimes(1)

    manifestRevision.value = REVISION_B
    progress.flush()
    await vi.advanceTimersByTimeAsync(0)

    const [stale, fresh] = puts()
    expect(fresh).toMatchObject({ manifestRevision: REVISION_B, operationId: stale!.operationId, capturedAt: stale!.capturedAt })
  })

  it('respects a remote reset after a revision conflict and only saves a new position on further activity', async () => {
    apiMock
      .mockResolvedValueOnce(response(200, serverState({ revision: 4 })))
      .mockResolvedValueOnce(response(409))
      .mockResolvedValueOnce(response(204))
      .mockResolvedValue(response(200, serverState()))
    const { progress } = setup()
    await progress.load()
    progress.update(ASSET_ID, 5)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(puts()).toEqual([expect.objectContaining({ baseRevision: 4 })])
    expect(progress.revision.value).toBe(0)
    expect(progress.resumeAssetId.value).toBeNull()
    progress.update(ASSET_ID, 3)
    await vi.advanceTimersByTimeAsync(5_000)
    expect(puts()[1]).toMatchObject({ baseRevision: 0, positionMs: 3000 })
  })

  it('never hands a queued position to a replacement session', async () => {
    const { progress, unmount } = setup()
    progress.update(ASSET_ID, 5)
    generation.mockReturnValue(2)
    await vi.advanceTimersByTimeAsync(5_000)
    unmount()
    expect(apiMock).not.toHaveBeenCalled()
  })

  it('flushes once on unmount without scheduling retries on failure', async () => {
    apiMock.mockRejectedValue(new TypeError('offline'))
    const { progress, unmount } = setup()
    progress.update(ASSET_ID, 5)
    unmount()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(puts()).toHaveLength(1)
  })

  it('sends only the newest terminal position with the acknowledged revision after unmount', async () => {
    let finish!: (value: unknown) => void
    apiMock
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve
        }),
      )
      .mockRejectedValueOnce(new TypeError('offline'))
    const { progress, unmount } = setup()
    progress.update(ASSET_ID, 5)
    await vi.advanceTimersByTimeAsync(5000)
    progress.update(ASSET_ID, 7)
    progress.update(ASSET_ID, 20)
    progress.flush()
    unmount()
    expect(puts()).toHaveLength(1)
    finish(response(200, serverState({ revision: 3 })))
    await vi.advanceTimersByTimeAsync(60_000)
    expect(puts()).toEqual([
      expect.objectContaining({ positionMs: 5000, baseRevision: 0 }),
      expect.objectContaining({ positionMs: 20000, baseRevision: 3, capturedAt: '2026-09-01T10:00:05.000Z' }),
    ])
  })

  it('drops a queued final position if the session changes while decoding the previous acknowledgement', async () => {
    let finish!: (value: unknown) => void
    const json = vi.fn<() => Promise<unknown>>(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    apiMock.mockResolvedValueOnce({ ok: true, status: 200, json })
    const { progress, unmount } = setup()
    progress.update(ASSET_ID, 5)
    await vi.advanceTimersByTimeAsync(5000)
    expect(json).toHaveBeenCalledOnce()
    progress.update(ASSET_ID, 15)
    unmount()
    generation.mockReturnValue(2)
    finish(serverState({ revision: 1 }))
    await vi.advanceTimersByTimeAsync(60_000)
    expect(puts()).toHaveLength(1)
  })

  it('does not resolve an in-flight conflict from an unmounted reader', async () => {
    let finish!: (result: Response) => void
    apiMock.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        finish = resolve
      }),
    )
    const { progress, unmount } = setup()
    progress.update(ASSET_ID, 5)
    await vi.advanceTimersByTimeAsync(5_000)
    unmount()
    finish(new Response(null, { status: 409 }))
    await vi.advanceTimersByTimeAsync(60_000)
    expect(apiMock).toHaveBeenCalledOnce()
  })

  it('drops the write on 409 when the server state is at least as new', async () => {
    apiMock.mockImplementation((_url, init) =>
      Promise.resolve(init?.method === 'PUT' ? response(409) : response(200, serverState({ revision: 4, capturedAt: '2026-09-01T10:00:02.000Z' }))),
    )
    const { progress } = setup()

    progress.update(ASSET_ID, 5)
    await vi.advanceTimersByTimeAsync(60_000)

    expect(puts()).toHaveLength(1)
    expect(progress.revision.value).toBe(4)
  })

  it('retries on 409 with the reloaded revision when the local write is newer', async () => {
    apiMock
      .mockResolvedValueOnce(response(409))
      .mockResolvedValueOnce(response(200, serverState({ revision: 4, capturedAt: '2026-09-01T09:59:00.000Z' })))
      .mockResolvedValue(response(200, serverState({ revision: 5 })))
    const { progress } = setup()

    progress.update(ASSET_ID, 5)
    await vi.advanceTimersByTimeAsync(10_000)

    const [first, retry] = puts()
    expect(puts()).toHaveLength(2)
    expect(retry).toMatchObject({ baseRevision: 4, operationId: first!.operationId })
    expect(progress.revision.value).toBe(5)
  })
})
