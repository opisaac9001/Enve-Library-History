import { onUnmounted, ref, unref, type MaybeRef } from 'vue'
import type { AudiobookManifestAsset, AudiobookPlaybackState } from '@bookorbit/types'
import { api, getSessionGeneration } from '@/lib/api'
import { createUuid } from '@/lib/uuid'

const SAVE_THROTTLE_MS = 5_000

export interface AudioProgressOptions {
  trackingEnabled?: MaybeRef<boolean>
  manifestRevision: MaybeRef<string>
  assets?: MaybeRef<Pick<AudiobookManifestAsset, 'assetId' | 'durationMs'>[]>
  onManifestStale?: () => void
}

interface PendingWrite {
  assetId: string
  positionMs: number
  capturedAt: string
  operationId: string
}

export function useAudioProgress(bookId: number, options: AudioProgressOptions) {
  const resumeAssetId = ref<string | null>(null)
  const resumePosition = ref(0)
  const revision = ref(0)
  const loaded = ref(false)
  const trackingEnabled = options.trackingEnabled ?? true
  const url = `/api/v1/audiobooks/${bookId}/playback-state`
  const generation = getSessionGeneration()

  let disposed = false
  let pending: PendingWrite | null = null
  let saveTimer: ReturnType<typeof setTimeout> | null = null
  let saving = false
  let staleManifestRevision: string | null = null

  function canSave() {
    return generation === getSessionGeneration() && unref(trackingEnabled)
  }

  function canTrack() {
    return !disposed && canSave()
  }

  function applyState(state: AudiobookPlaybackState | null) {
    revision.value = state?.revision ?? 0
    resumeAssetId.value = state?.assetId ?? null
    resumePosition.value = (state?.positionMs ?? 0) / 1000
  }

  async function load() {
    if (!canTrack()) {
      loaded.value = true
      return
    }
    const res = await api(url)
    loaded.value = true
    if (!res.ok || !canTrack()) return
    const state = res.status === 204 ? null : await res.json()
    if (canTrack()) applyState(state)
  }

  function scheduleFlush() {
    if (saveTimer || !canTrack()) return
    saveTimer = setTimeout(() => {
      saveTimer = null
      void flushIfDirty()
    }, SAVE_THROTTLE_MS)
  }

  function update(assetId: string, positionSeconds: number) {
    if (!canTrack()) return
    pending = {
      assetId,
      positionMs: Math.max(0, Math.round(positionSeconds * 1000)),
      capturedAt: new Date().toISOString(),
      operationId: createUuid(),
    }
    scheduleFlush()
  }

  function settle(write: PendingWrite) {
    if (pending === write) pending = null
  }

  function clampToAsset(write: PendingWrite): number {
    const durationMs = unref(options.assets)?.find((asset) => asset.assetId === write.assetId)?.durationMs
    return typeof durationMs === 'number' ? Math.min(write.positionMs, durationMs) : write.positionMs
  }

  function send(write: PendingWrite, manifestRevision: string, baseRevision: number) {
    const body = JSON.stringify({
      assetId: write.assetId,
      positionMs: clampToAsset(write),
      capturedAt: write.capturedAt,
      operationId: write.operationId,
      baseRevision,
      manifestRevision,
    })
    return api(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body,
    })
  }

  async function flushIfDirty() {
    if (!canTrack()) return
    const write = pending
    if (write === null || saving) return
    const manifestRevision = unref(options.manifestRevision)
    // A 412 means this manifest is gone; hold the write until the view loads the new one.
    if (manifestRevision === staleManifestRevision) return
    saving = true
    try {
      const res = await send(write, manifestRevision, revision.value)
      if (!canSave()) return
      if (res.ok) {
        const state: AudiobookPlaybackState = await res.json()
        if (!canSave()) return
        if (disposed) {
          // A pause or track end can arrive behind the last throttled PUT.
          if (pending && pending !== write) await send(pending, manifestRevision, state.revision)
          return
        }
        applyState(state)
        settle(write)
      } else if (disposed) {
        return
      } else if (res.status === 409) {
        const current = await api(url)
        if (!current.ok || !canTrack()) return
        if (current.status === 204) {
          // Another client cleared the position. Retrying at revision zero would recreate it.
          pending = null
          applyState(null)
          return
        }
        const server: AudiobookPlaybackState = await current.json()
        if (!canTrack()) return
        applyState(server)
        if (Date.parse(server.capturedAt) >= Date.parse(write.capturedAt)) settle(write)
      } else if (res.status === 412) {
        staleManifestRevision = manifestRevision
        options.onManifestStale?.()
      } else if (res.status < 500 && res.status !== 429) {
        settle(write)
      }
    } catch {
      // Network failure: keep the write and retry it with the same operationId.
    } finally {
      saving = false
      if (pending !== null && unref(options.manifestRevision) !== staleManifestRevision) scheduleFlush()
    }
  }

  function flush() {
    if (saveTimer) {
      clearTimeout(saveTimer)
      saveTimer = null
    }
    void flushIfDirty()
  }

  onUnmounted(() => {
    flush()
    disposed = true
  })

  return { resumeAssetId, resumePosition, revision, loaded, load, update, flush }
}
