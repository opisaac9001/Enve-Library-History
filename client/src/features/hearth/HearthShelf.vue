<script setup lang="ts">
import { BookOpen, Headphones, Speech } from '@lucide/vue'
import HearthCover from './HearthCover.vue'
import type { ShelfBook } from './catalog'

defineProps<{ books: ShelfBook[]; title: string; compact?: boolean }>()
</script>

<template>
  <section v-if="books.length" class="min-w-0">
    <h2 class="mb-3 font-serif text-[22px] font-semibold">{{ title }}</h2>
    <div class="hearth-ledge flex snap-x gap-4 overflow-x-auto overscroll-x-contain px-1 pt-1 pb-3" tabindex="0" :aria-label="title">
      <div
        v-for="book in books"
        :key="book.id"
        class="shrink-0 snap-start"
        :class="compact ? 'w-32 sm:w-40 xl:w-[calc((100%_-_5rem)/6)]' : 'w-[min(94%,25rem)] xl:w-[calc((100%_-_2rem)/3)]'"
      >
        <article :class="compact ? 'relative' : 'hearth-card relative flex gap-4 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-[18px]'">
          <HearthCover :book="book" :class="compact ? 'w-full' : 'w-[36%] self-center'" />
          <div class="flex min-w-0 flex-1 flex-col gap-1" :class="compact ? 'mt-3' : 'py-1'">
            <span v-if="!compact" class="text-[11px] font-semibold uppercase tracking-widest text-primary">{{ book.formats.join(' · ') }}</span>
            <h3 class="mt-1 line-clamp-2 font-serif leading-tight font-semibold" :class="compact ? 'text-base' : 'text-xl sm:text-[22px]'">
              <RouterLink
                :to="'/book/' + book.id"
                class="hover:text-primary after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-primary"
                >{{ book.title }}</RouterLink
              >
            </h3>
            <p class="mt-1 line-clamp-2 text-[13px] text-muted-foreground">{{ book.byline }}</p>
            <div v-if="!compact && book.actions?.length" class="mt-auto grid gap-2 pt-3">
              <RouterLink
                v-for="action in book.actions"
                :key="action.label"
                :to="{
                  name: 'reader',
                  params: { bookId: book.id, fileId: action.fileId },
                  query: { format: action.format, readAlong: action.label === 'Read along' ? '1' : undefined },
                }"
                :aria-label="action.label + ' ' + book.title + (action.percentage == null ? '' : ', ' + Math.round(action.percentage) + '%')"
                class="relative flex min-h-11 min-w-0 items-center gap-2 overflow-hidden rounded-xl border border-primary/25 bg-primary/5 px-3 text-sm font-semibold hover:bg-primary/15 focus-visible:outline-primary"
              >
                <component
                  :is="action.label === 'Read' ? BookOpen : action.label === 'Listen' ? Headphones : Speech"
                  :size="16"
                  class="shrink-0 text-primary"
                  aria-hidden="true"
                />
                {{ action.label }}
                <template v-if="action.percentage != null">
                  <span class="ml-auto text-xs tabular-nums">{{ Math.round(action.percentage) }}%</span>
                  <span class="absolute bottom-0 left-0 h-0.5 bg-primary" :style="{ width: action.percentage + '%' }" />
                </template>
              </RouterLink>
            </div>
            <span v-else-if="!compact" class="mt-auto inline-flex min-h-11 items-center pt-3 text-sm font-semibold text-primary">Open book</span>
          </div>
        </article>
        <RouterLink
          v-if="!compact"
          :to="{ name: 'clubs', query: { book: book.id } }"
          class="inline-flex min-h-10 items-center px-3 text-sm font-medium text-primary hover:underline"
          :aria-label="'Read with a club · ' + book.title"
          >Read with a club</RouterLink
        >
      </div>
    </div>
  </section>
</template>
