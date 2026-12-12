import { computed, onScopeDispose, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ENVE_DISCOVERY_MODES, type EnveDiscovery, type EnveDiscoveryMode } from '@bookorbit/types'
import { useAuth } from '@/features/auth/composables/useAuth'
import { api } from '@/lib/api'

const limit = 18
export const durations = [30, 60, 120, 240, 480, 720]

export function useDiscover() {
  const route = useRoute()
  const router = useRouter()
  const { user } = useAuth()
  const search = computed(() => (typeof route.query.q === 'string' ? route.query.q.slice(0, 200) : ''))
  const query = ref(search.value)
  const mode = computed(() => ENVE_DISCOVERY_MODES.find((value) => value === route.query.mode) ?? 'all')
  const timed = computed(() => mode.value === 'listen' || mode.value === 'paired')
  const minutes = computed(() => (timed.value ? durations.find((value) => String(value) === route.query.maxMinutes) : undefined))
  const page = computed(() => {
    const value = Number(route.query.page)
    return Number.isInteger(value) && value > 0 && value <= 100000 ? value : 1
  })
  const data = ref<EnveDiscovery>()
  const busy = ref(false)
  const failed = ref(false)
  let request: AbortController | undefined

  function location(selected: EnveDiscoveryMode, number = 1, maxMinutes = minutes.value) {
    return {
      name: 'discover',
      query: {
        mode: selected === 'all' ? undefined : selected,
        q: query.value.trim() || undefined,
        maxMinutes: selected === 'listen' || selected === 'paired' ? maxMinutes || undefined : undefined,
        page: number === 1 ? undefined : number,
      },
    }
  }

  function changeDuration(event: Event) {
    void router.replace(location(mode.value, 1, Number((event.target as HTMLSelectElement).value)))
  }

  function clearSearch() {
    query.value = ''
  }

  function submit() {
    void router.replace(location(mode.value))
  }

  async function refresh() {
    request?.abort()
    if (!user.value) return
    const controller = new AbortController()
    request = controller
    busy.value = true
    failed.value = false
    const params = new URLSearchParams({ mode: mode.value, offset: String((page.value - 1) * limit), limit: String(limit) })
    if (search.value) params.set('q', search.value)
    if (minutes.value) params.set('maxMinutes', String(minutes.value))
    try {
      const response = await api('/api/v1/enve/discover?' + params, { signal: controller.signal, cache: 'no-store' })
      if (!response.ok) throw new Error()
      const result: EnveDiscovery = await response.json()
      if (!controller.signal.aborted) data.value = result
    } catch {
      if (!controller.signal.aborted) {
        failed.value = true
        data.value = undefined
      }
    } finally {
      if (!controller.signal.aborted) busy.value = false
    }
  }

  watch(search, (value) => {
    query.value = value
  })
  watch(query, (_, __, onCleanup) => {
    if (query.value.trim() === search.value) return
    const timer = setTimeout(submit, 300)
    onCleanup(() => clearTimeout(timer))
  })
  watch(
    [() => user.value?.id, search, mode, minutes, page],
    () => {
      data.value = undefined
      busy.value = failed.value = false
      void refresh()
    },
    { immediate: true },
  )
  onScopeDispose(() => request?.abort())
  return { data, query, mode, minutes, timed, page, busy, failed, refresh, changeDuration, clearSearch, submit, location }
}
