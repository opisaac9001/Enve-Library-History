import { computed, onScopeDispose, ref, watch } from 'vue'
import { api } from '@/lib/api'
import { useAuth } from '@/features/auth/composables/useAuth'
import { useCurrentlyReadingWidget } from '@/features/dashboard/composables/useCurrentlyReadingWidget'
import { useDashboardScroller } from '@/features/dashboard/composables/useDashboardScroller'
import { combineShelves, localBook, remoteBook, type ShelfBook } from './catalog'

const clubAddress = import.meta.env.VITE_CLUB_URL
export const club = clubAddress ? new URL(clubAddress).origin : ''
const address = import.meta.env.VITE_GRIMMORY_URL
export const grimmory = address ? new URL(address).origin : ''

export function useHearth() {
  const { user } = useAuth()
  const current = useCurrentlyReadingWidget()
  const additions = useDashboardScroller('recently-added', 12)
  const query = ref('')
  const term = ref('')
  const token = ref('')
  const loginError = ref('')
  const signingIn = ref(false)
  const remoteError = ref('')
  const remoteBusy = ref(false)
  const localBusy = ref(false)
  const localError = ref(false)
  const hits = ref<ShelfBook[]>([])
  const remote = ref<ShelfBook[]>([])
  const recent = ref<ShelfBook[]>([])
  let login: AbortController | undefined

  function lock() {
    login?.abort()
    token.value = ''
    loginError.value = ''
    remoteError.value = ''
    remote.value = []
    recent.value = []
  }

  watch(() => user.value?.id, lock, { flush: 'sync' })
  onScopeDispose(lock)

  async function unlock(event: Event) {
    if (!grimmory || signingIn.value) return
    const form = event.currentTarget as HTMLFormElement
    const body = JSON.stringify(Object.fromEntries(new FormData(form)))
    form.reset()
    loginError.value = ''
    signingIn.value = true
    const controller = new AbortController()
    login = controller
    try {
      const response = await fetch(grimmory + '/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
      })
      if (!response.ok) {
        loginError.value = response.status === 429 ? 'Too many attempts. Try again later.' : 'Check your second catalog login and try again.'
        return
      }
      const result = await response.json()
      if (controller.signal.aborted) return
      if (result.isDefaultPassword || !result.accessToken) {
        loginError.value = 'Finish setting up your second account first.'
        return
      }
      token.value = result.accessToken
    } catch {
      if (!controller.signal.aborted) loginError.value = 'Could not reach the second catalog. Check the server address and connection.'
    } finally {
      signingIn.value = false
    }
  }

  watch(query, (value, _, cleanup) => {
    const timer = window.setTimeout(() => {
      term.value = value.trim()
    }, 250)
    cleanup(() => window.clearTimeout(timer))
  })

  watch(term, async (value, _, cleanup) => {
    hits.value = []
    localError.value = false
    localBusy.value = !!value
    if (!value) return
    const controller = new AbortController()
    cleanup(() => controller.abort())
    try {
      const result = await api('/api/v1/books/search?limit=20&q=' + encodeURIComponent(value), { signal: controller.signal })
      if (!result.ok) {
        localError.value = true
        return
      }
      const books = await result.json()
      if (!controller.signal.aborted) hits.value = books.map(localBook)
    } catch {
      if (!controller.signal.aborted) localError.value = true
    } finally {
      if (!controller.signal.aborted) localBusy.value = false
    }
  })

  watch(
    [token, term],
    async ([key, value], _, cleanup) => {
      remote.value = []
      recent.value = []
      remoteError.value = ''
      remoteBusy.value = !!key
      if (!key) return
      const controller = new AbortController()
      cleanup(() => controller.abort())
      async function load(params: string, destination: typeof remote, reading: boolean) {
        try {
          const result = await fetch(grimmory + '/api/v1/books/page?size=20&' + params, {
            headers: { Authorization: 'Bearer ' + key },
            credentials: 'omit',
            redirect: 'error',
            cache: 'no-store',
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
          })
          if (controller.signal.aborted) return
          if (result.status === 401) {
            lock()
            loginError.value = 'Your second session expired. Unlock it again to continue.'
            return
          }
          if (!result.ok) {
            remoteError.value = 'The second catalog could not load this shelf.'
            return
          }
          const { content } = await result.json()
          if (!controller.signal.aborted) destination.value = content.map((item: Parameters<typeof remoteBook>[0]) => remoteBook(item, reading))
        } catch {
          if (!controller.signal.aborted) remoteError.value = 'The second catalog is unavailable. Your other books are still here.'
        }
      }
      if (value) await load('query=' + encodeURIComponent(value), remote, false)
      else
        await Promise.all([
          load('facet=read_status:READING&facet=read_status:RE_READING&sort=-lastReadTime', remote, true),
          load('sort=-addedOn', recent, false),
        ])
      if (!controller.signal.aborted) remoteBusy.value = false
    },
    { flush: 'sync' },
  )

  const books = computed(() => combineShelves(term.value ? hits.value : (current.data.value?.books ?? []).map(localBook), remote.value, !!term.value))
  const added = computed(() => combineShelves(additions.books.value.map(localBook), recent.value, false))
  const busy = computed(() => (term.value ? localBusy.value : current.loading.value) || remoteBusy.value)
  const error = computed(() => (term.value ? localError.value : current.error.value || additions.error.value))
  return { query, term, books, added, busy, error, token, unlock, lock, loginError, signingIn, remoteError }
}
