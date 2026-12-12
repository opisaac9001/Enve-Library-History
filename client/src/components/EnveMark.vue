<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 24 })
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path d="M12 8.6C10 7 7 6.4 3 6.7v11.6c4-.3 7 .3 9 1.9" />
    <path d="M12 8.6c2-1.6 5-2.2 9-1.9v11.6c-4-.3-7 .3-9 1.9" />
    <path d="M12 8.6v11.6" />
    <path d="M12 2.2c.9 1 1.5 1.9 1.5 2.7a1.5 1.5 0 0 1-3 0c0-.8.6-1.7 1.5-2.7Z" fill="currentColor" stroke="none" />
  </svg>
</template>
