<script setup lang="ts">
import { computed } from 'vue'
import { LockKeyhole, MessageCircle } from '@lucide/vue'
import { CLUB_CHECKPOINTS, type ClubRoom } from '@bookorbit/types'
const props = defineProps<{ current: NonNullable<ClubRoom['current']>; busy: boolean; checkpoint: number }>()
const emit = defineEmits<{ post: []; select: [point: number] }>()
const message = defineModel<string>({ required: true })
const posts = computed(() => props.current.posts.filter((entry) => entry.checkpoint === props.checkpoint))
function selectCheckpoint(point: number) {
  emit('select', point)
}
function post() {
  emit('post')
}
const field = 'min-w-0 min-h-11 rounded-xl border border-input bg-background px-3 text-sm'
const button =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50'
const secondary =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-input px-4 text-sm font-medium hover:bg-accent disabled:opacity-50'
const card = 'hearth-card min-w-0 space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6'
function dateLabel(date: string) {
  return new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}
</script>
<template>
  <section :class="card">
    <h3 class="flex items-center gap-2 font-serif text-xl font-semibold"><MessageCircle :size="20" />Discussion</h3>
    <p class="text-sm text-muted-foreground">Each conversation opens when you reach that point in the book. Keep later spoilers in later chapters.</p>
    <div class="flex flex-wrap gap-1.5" role="group" aria-label="Discussion checkpoints">
      <button
        v-for="point in CLUB_CHECKPOINTS"
        :key="point"
        :class="checkpoint === point ? button : secondary"
        class="px-3"
        :aria-pressed="checkpoint === point"
        :disabled="point > current.progress || busy"
        @click="selectCheckpoint(point)"
      >
        <LockKeyhole v-if="point > current.progress" :size="12" />{{ point ? point + '%' : 'Before reading' }}
      </button>
    </div>
    <form class="space-y-2" @submit.prevent="post">
      <textarea
        v-model="message"
        :class="field"
        class="w-full py-3"
        rows="3"
        :disabled="busy"
        maxlength="2000"
        required
        aria-label="Discussion message"
        placeholder="What stood out to you?"
      />
      <button :class="button" :disabled="busy || !message.trim()">Post to club</button>
    </form>
    <article v-for="entry in posts" :key="entry.id" class="space-y-2 border-t border-border pt-4">
      <p class="text-sm font-semibold">
        {{ entry.author }} <span class="font-normal text-muted-foreground"> · {{ dateLabel(entry.postedAt) }}</span>
      </p>
      <p class="whitespace-pre-wrap break-words">{{ entry.body }}</p>
    </article>
    <p v-if="!posts.length" class="text-sm text-muted-foreground">No posts at this checkpoint yet.</p>
  </section>
</template>
