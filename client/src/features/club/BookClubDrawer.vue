<script setup lang="ts">
import { ref, defineAsyncComponent } from 'vue'
import { Users } from '@lucide/vue'
const BookClubPanel = defineAsyncComponent(() => import('./BookClubPanel.vue'))
defineProps<{ bookId: number }>()
const open = ref(false)
function toggle() {
  open.value = !open.value
}
</script>
<template>
  <div class="min-w-0">
    <button
      class="flex min-h-10 w-full items-center justify-center gap-2 rounded-full border border-input bg-card text-sm font-medium hover:bg-accent"
      :aria-expanded="open"
      @click="toggle"
    >
      <Users :size="16" />Read with a club
    </button>
    <BookClubPanel v-if="open" :key="bookId" :book-id="bookId" />
  </div>
</template>
