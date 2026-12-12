<script setup lang="ts">
import BookDetailHeader from './BookDetailHeader.vue'
import { coverTintVars, type CoverTint } from '@/features/book/lib/cover-tint'
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    bookId: number
    canEditMetadata?: boolean
    coverTint?: CoverTint | null
    hasChapters?: boolean
    parentLibrary?: { id: number; name: string } | null
  }>(),
  { coverTint: null, hasChapters: false, parentLibrary: null },
)

const tintVars = computed(() => coverTintVars(props.coverTint))
</script>

<template>
  <div :class="['mx-auto flex h-full max-w-[90rem] flex-col overflow-hidden', coverTint ? 'book-detail-cover-tint' : '']" :style="tintVars">
    <BookDetailHeader :book-id="bookId" :can-edit-metadata="canEditMetadata" :has-chapters="hasChapters" :parent-library="parentLibrary" />
    <main class="flex-1 overflow-y-auto overflow-x-hidden px-2 py-5 sm:p-6 sm:pt-8">
      <slot />
    </main>
  </div>
</template>
