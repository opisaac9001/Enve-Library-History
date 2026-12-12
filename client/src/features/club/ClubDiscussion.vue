<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { LockKeyhole, MessageCircle } from '@lucide/vue'
import { CLUB_CHECKPOINTS, type ClubRead } from '@bookorbit/types'
const props = defineProps<{ current: ClubRead; archived?: boolean; host: boolean; busy: boolean; checkpoint: number }>()
const emit = defineEmits<{ post: []; offline: [point: number]; remove: [id: number]; select: [point: number] }>()
const message = defineModel<string>({ required: true })
const limit = computed(() => Math.max(props.current.progress, props.current.offline))
const point = ref(0)
const removing = ref<number>()
watch(
  () => props.current,
  (read) => {
    point.value = read.offline
    removing.value = undefined
  },
  { immediate: true },
)
function applyCheckpoint() {
  emit('offline', point.value)
}
function remove(id: number) {
  if (removing.value === id) {
    emit('remove', id)
    removing.value = undefined
  } else removing.value = id
}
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
        :disabled="point > limit || busy"
        @click="selectCheckpoint(point)"
      >
        <LockKeyhole v-if="point > limit" :size="12" />{{ point ? point + '%' : 'Before reading' }}
      </button>
    </div>
    <details class="text-sm">
      <summary class="cursor-pointer font-medium">
        {{ current.offline ? 'Read elsewhere through ' + current.offline + '%' : 'Reading a print copy or another edition?' }}
      </summary>
      <form class="mt-3 space-y-2" @submit.prevent="applyCheckpoint">
        <p class="text-muted-foreground">
          Only unlock what you’ve read. This private setting applies to this discussion and leaves your saved reading and listening positions alone.
        </p>
        <div class="flex flex-wrap gap-2">
          <select v-model.number="point" aria-label="Read elsewhere through" :class="field" class="max-w-full">
            <option v-for="value in CLUB_CHECKPOINTS" :key="value" :value="value">{{ value ? value + '%' : 'Use saved progress' }}</option>
          </select>
          <button :class="secondary" :disabled="busy || current.offline === point">Update access</button>
        </div>
      </form>
    </details>
    <form v-if="!archived" class="space-y-2" @submit.prevent="post">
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
      <button v-if="entry.mine || host" :disabled="busy" class="min-h-10 text-sm text-muted-foreground hover:underline" @click="remove(entry.id)">
        {{ removing === entry.id ? 'Confirm removal' : 'Remove post' }}
      </button>
    </article>
    <p v-if="!posts.length" class="text-sm text-muted-foreground">No posts at this checkpoint yet.</p>
  </section>
</template>
