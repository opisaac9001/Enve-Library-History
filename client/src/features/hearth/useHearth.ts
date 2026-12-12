import { computed, ref, watch } from 'vue'
import { api } from '@/lib/api'
import { useCurrentlyReadingWidget } from '@/features/dashboard/composables/useCurrentlyReadingWidget'
import { useDashboardScroller } from '@/features/dashboard/composables/useDashboardScroller'
import { localBook, type ShelfBook } from './catalog'

export function useHearth() {
  const current = useCurrentlyReadingWidget()
  const additions = useDashboardScroller('recently-added', 12)
  const query = ref('')
  const term = ref('')
  const localBusy = ref(false)
  const localError = ref(false)
  const hits = ref<ShelfBook[]>([])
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

  const books = computed(() => (term.value ? hits.value : (current.data.value?.books ?? []).map(localBook)))
  const added = computed(() => additions.books.value.map(localBook))
  const busy = computed(() => (term.value ? localBusy.value : current.loading.value))
  const error = computed(() => (term.value ? localError.value : current.error.value || additions.error.value))
  return { query, term, books, added, busy, error }
}
