<script setup lang="ts">
import { ref, watch } from 'vue'
import { useCoverVersions } from '@/features/book/composables/useCoverVersions'
import BookCoverArtwork from '@/features/book/components/BookCoverArtwork.vue'
import { grimmory } from './useHearth'
import type { ShelfBook } from './catalog'

const props = defineProps<{ book: ShelfBook; token: string }>()
const { coverUrl } = useCoverVersions()
const image = ref<string | null>(null)
const element = ref<HTMLElement>()
watch(
  () => [props.book.id, props.token, element.value],
  (_, __, cleanup) => {
    if (!element.value || props.book.provider !== 'Grimmory' || !props.token) return
    const controller = new AbortController()
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      observer.disconnect()
      void load()
    })
    observer.observe(element.value)
    async function load() {
      try {
        const res = await fetch(grimmory + '/api/v1/media/book/' + props.book.id + '/thumbnail', {
          headers: { Authorization: 'Bearer ' + props.token },
          credentials: 'omit',
          redirect: 'error',
          cache: 'no-store',
          signal: controller.signal,
        })
        if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) return
        const blob = await res.blob()
        if (!controller.signal.aborted) image.value = URL.createObjectURL(blob)
      } catch {
        /* Keep the typeset cover when artwork is unavailable. */
      }
    }
    cleanup(() => {
      controller.abort()
      observer.disconnect()
      if (image.value) URL.revokeObjectURL(image.value)
      image.value = null
    })
  },
)
</script>

<template>
  <span ref="element" class="hearth-cover relative block aspect-[2/3] shrink-0 overflow-hidden">
    <BookCoverArtwork
      :src="book.provider === 'Grimmory' ? image : coverUrl(book.id)"
      :has-cover="book.provider === 'Grimmory' ? !!image : book.hasCover"
      :title="book.title"
      :author-line="book.byline"
      :seed="book.provider + book.id"
    />
  </span>
</template>
