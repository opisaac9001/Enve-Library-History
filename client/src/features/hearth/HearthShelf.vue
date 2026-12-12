<script setup lang="ts">
import HearthCover from './HearthCover.vue'
import { grimmory, club } from './useHearth'
import type { ShelfBook } from './catalog'

defineProps<{ books: ShelfBook[]; token: string; title: string; compact?: boolean }>()
function clubDraft(book: ShelfBook) {
  return club + '/#' + new URLSearchParams({ view: 'books', draft: book.title.slice(0, 120) })
}
</script>

<template>
  <section v-if="books.length" class="min-w-0">
    <h2 class="mb-3 font-serif text-[22px] font-semibold">{{ title }}</h2>
    <div class="hearth-ledge flex snap-x gap-4 overflow-x-auto overscroll-x-contain px-1 pt-1 pb-3" tabindex="0" :aria-label="title">
      <div
        v-for="book in books"
        :key="book.provider + ':' + book.id"
        class="shrink-0 snap-start"
        :class="compact ? 'w-32 sm:w-40 xl:w-[calc((100%_-_5rem)/6)]' : 'w-[min(94%,25rem)] xl:w-[calc((100%_-_2rem)/3)]'"
      >
        <a
          :href="(book.provider === 'Grimmory' ? grimmory : '') + '/book/' + book.id"
          target="_blank"
          rel="noopener noreferrer"
          class="hearth-card group shrink-0 snap-start outline-offset-2 hover:text-primary focus-visible:outline-primary"
          :class="compact ? 'block' : 'flex gap-4 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-[18px]'"
        >
          <HearthCover :book="book" :token="token" :class="compact ? 'w-full' : 'w-[36%] self-center'" />
          <div class="flex min-w-0 flex-1 flex-col" :class="compact ? 'mt-3' : ''">
            <span class="text-[11px] font-semibold tracking-[.13em] text-primary uppercase">{{
              book.provider === 'BookOrbit' ? 'Main library' : 'Second catalog'
            }}</span>
            <h3 class="mt-1 line-clamp-2 font-serif leading-tight font-semibold" :class="compact ? 'text-base' : 'text-xl sm:text-[22px]'">
              {{ book.title }}
            </h3>
            <p class="mt-1 line-clamp-2 text-[13px] text-muted-foreground">{{ book.byline }}</p>
            <div v-if="!compact" class="mt-auto pt-3">
              <p class="truncate text-xs font-medium text-muted-foreground uppercase">{{ book.formats.join(' · ') }}</p>
              <div v-if="book.progress != null" class="mt-2 flex items-center gap-2">
                <progress max="100" :value="book.progress" class="h-1.5 min-w-0 flex-1 accent-primary" :aria-label="book.title" />
                <span class="text-[13px] tabular-nums">{{ Math.round(book.progress) }}%</span>
              </div>
              <span class="mt-3 inline-flex min-h-9 items-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground"
                >Open book</span
              >
            </div>
          </div>
        </a>
        <a
          v-if="club && !compact"
          :href="clubDraft(book)"
          rel="noopener noreferrer"
          target="_blank"
          class="inline-flex min-h-10 items-center px-3 text-sm font-medium text-primary hover:underline"
          :aria-label="'Find ' + book.title + ' in Book Club'"
          >Find in Book Club ↗</a
        >
      </div>
    </div>
  </section>
</template>
