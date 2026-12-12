<script setup lang="ts">
import { NotebookPen } from '@lucide/vue'
import PageTitleRow from '@/components/page-header/PageTitleRow.vue'
import PrivateNotebook from '@/features/notebook/PrivateNotebook.vue'
</script>
<template>
  <div class="mx-auto w-full max-w-3xl space-y-5 px-2 pb-24 sm:px-6 sm:pt-3">
    <PageTitleRow title="My notebook" :icon="NotebookPen" eyebrow="Enve Library" />
    <PrivateNotebook />
  </div>
</template>
