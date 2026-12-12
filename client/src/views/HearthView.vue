<script setup lang="ts">
import { ref, watch } from 'vue'
import { Flame, Users, Search, BookOpen, NotebookPen, ChartColumn, X, LockKeyhole, ArrowUpRight } from '@lucide/vue'
import PageTitleRow from '@/components/page-header/PageTitleRow.vue'
import HearthShelf from '@/features/hearth/HearthShelf.vue'
import { useHearth, grimmory, club } from '@/features/hearth/useHearth'
import { SECRET_INPUT_ATTRS } from '@/lib/secret-input'
import { useThemeStore } from '@/stores/theme'
import { useLegalNotices } from '@/components/legal/useLegalNotices'

const theme = useThemeStore()
const { openLegalNotices } = useLegalNotices()
const { query, term, books, added, busy, error, token, lock, unlock, loginError, signingIn, remoteError } = useHearth()
const showLogin = ref(false)
const palette = ref(document.documentElement.dataset.hearth ?? 'parchment')
const here = window.location.origin
const sources = [
  ...(club ? [{ name: 'Book Club', url: club }] : []),
  { name: 'BookOrbit', url: here },
  ...(grimmory ? [{ name: 'Grimmory', url: grimmory }] : []),
]
const dock = [
  { to: '/hearth', label: 'Hearth', icon: Flame },
  { to: '/libraries', label: 'Library', icon: BookOpen },
  { to: '/annotations', label: 'Notebook', icon: NotebookPen },
  { to: '/statistics', label: 'Stats', icon: ChartColumn },
]
watch(palette, (value) => {
  document.documentElement.dataset.hearth = value
  localStorage.setItem('enve-palette', value)
  if (value === 'oled') theme.setTheme('dark')
  if (value === 'eink') theme.setTheme('light')
})
function changeMode(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (value === 'system' || value === 'dark' || value === 'light') {
    if (palette.value === 'oled' || palette.value === 'eink') palette.value = 'parchment'
    theme.setTheme(value)
  }
}
function toggleLogin() {
  if (token.value) {
    lock()
    showLogin.value = false
  } else showLogin.value = !showLogin.value
}
function clearSearch() {
  query.value = ''
}
</script>

<template>
  <div class="mx-auto w-full max-w-6xl space-y-6 px-2 pb-28 sm:px-6 sm:pt-3">
    <PageTitleRow title="Hearth" :icon="Flame" eyebrow="Enve Library">
      <template #inline>
        <div class="flex w-full items-center justify-end gap-1 text-[13px] font-medium">
          <select v-model="palette" class="min-h-10 rounded-full border border-border bg-card px-2" aria-label="Hearth palette">
            <option value="parchment">Parchment</option>
            <option value="classic">Classic</option>
            <option value="oled">OLED</option>
            <option value="eink">E-ink</option>
            <option value="custom">Custom</option>
          </select>
          <select :value="theme.theme" class="min-h-10 rounded-full border border-border bg-card px-2" aria-label="Brightness" @change="changeMode">
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </div>
      </template>
    </PageTitleRow>
    <div class="flex flex-wrap items-center gap-3">
      <label
        class="flex min-h-12 min-w-48 flex-1 items-center gap-3 rounded-full border border-input bg-card px-4 focus-within:ring-2 focus-within:ring-ring"
      >
        <Search :size="18" aria-hidden="true" />
        <input
          v-model="query"
          type="text"
          maxlength="500"
          class="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
          aria-label="Search books"
          placeholder="Title, author or series"
          @keydown.esc="clearSearch"
        />
        <button v-if="query" type="button" aria-label="Clear search" @click="clearSearch"><X :size="18" /></button>
      </label>
      <button
        v-if="grimmory"
        type="button"
        class="flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium hover:bg-accent"
        @click="toggleLogin"
      >
        <LockKeyhole :size="15" aria-hidden="true" />{{ token ? 'Lock second catalog' : showLogin ? 'Cancel' : 'Unlock second catalog' }}
      </button>
    </div>
    <form
      v-if="!token && showLogin"
      class="hearth-card flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card p-5 text-sm"
      @submit.prevent="unlock"
    >
      <p class="w-full">
        Use your local account at <strong class="break-all">{{ grimmory }}</strong>. Access lasts until you leave Hearth or the session expires.
      </p>
      <label class="flex min-w-0 flex-1 flex-col gap-1"
        >Username<input required name="username" autocomplete="off" class="min-h-11 rounded-lg border border-input bg-background px-3"
      /></label>
      <label class="flex min-w-0 flex-1 flex-col gap-1"
        >Password<input
          required
          name="password"
          type="text"
          v-bind="SECRET_INPUT_ATTRS"
          class="input-secret min-h-11 rounded-lg border border-input bg-background px-3"
      /></label>
      <button :disabled="signingIn" class="min-h-11 rounded-full bg-primary px-6 font-semibold text-primary-foreground">
        {{ signingIn ? 'Connecting…' : 'Unlock' }}
      </button>
    </form>
    <p v-if="loginError || remoteError" role="alert">{{ loginError || remoteError }}</p>
    <p v-if="error" role="alert">Some Enve Library books could not load. Refresh to try again.</p>
    <HearthShelf :books="books" :token="token" :title="term ? 'Search results' : 'Continue reading'" />
    <p v-if="busy" role="status" class="text-sm text-muted-foreground">Loading books…</p>
    <p v-else-if="term && !books.length && !error" role="status">No matches in your unlocked libraries.</p>
    <HearthShelf v-if="!term" :books="added" :token="token" title="Recently added" compact />
    <div
      v-if="!term && !busy && !books.length && !added.length && !error"
      class="hearth-card rounded-2xl border border-border bg-card px-6 py-9 sm:p-10"
    >
      <p class="text-[11px] font-semibold tracking-[.15em] text-primary uppercase">Your first shelf</p>
      <h2 class="mt-2 font-serif text-3xl font-semibold">Make room for a good book.</h2>
      <p class="mt-2 text-muted-foreground">Add a library or ask your administrator for access. Your next read will appear here.</p>
      <RouterLink
        to="/dashboard"
        class="mt-5 inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
        >Open dashboard</RouterLink
      >
    </div>
    <a
      v-if="club && !term"
      :href="club"
      target="_blank"
      rel="noopener noreferrer"
      class="hearth-card flex items-center gap-4 rounded-2xl border border-border bg-card p-5 hover:border-primary"
    >
      <Users :size="24" class="shrink-0 text-primary" aria-hidden="true" />
      <div class="flex-1">
        <h2 class="font-serif text-xl font-semibold">Enve Book Club</h2>
        <p class="mt-1 text-sm text-muted-foreground">
          Plan a group read, vote on the next book or catch up on discussions. Sign in separately with your club account.
        </p>
      </div>
      <ArrowUpRight :size="20" aria-hidden="true" />
    </a>
    <details class="rounded-xl border border-border bg-card p-4 text-sm">
      <summary class="cursor-pointer font-semibold">Connect Enve Book Player</summary>
      <p class="mt-3 text-muted-foreground">
        In Enve, choose the matching provider for each library. Add Book Club separately in Book Clubs settings. Use an address your phone can reach.
      </p>
      <a
        v-for="source in sources"
        :key="source.name"
        class="mt-3 flex flex-wrap items-center gap-2 hover:underline"
        :href="source.url"
        rel="noopener noreferrer"
        target="_blank"
        ><strong>{{ source.name }}</strong
        ><span class="break-all">{{ source.url }}</span
        ><ArrowUpRight :size="15"
      /></a>
    </details>
    <footer class="flex flex-wrap gap-5 text-[13px] text-muted-foreground">
      <RouterLink to="/dashboard">Dashboard</RouterLink><RouterLink to="/settings">Settings</RouterLink
      ><button @click="openLegalNotices">Legal notices &amp; source</button>
    </footer>
    <nav
      aria-label="Library shortcuts"
      class="hearth-dock sticky bottom-3 z-10 mx-auto flex w-fit max-w-full gap-1 rounded-full border border-border bg-card p-1.5 shadow-lg"
    >
      <RouterLink
        v-for="item in dock"
        :key="item.to"
        :to="item.to"
        class="flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-full px-2 text-[11px] font-medium hover:bg-accent sm:flex-row sm:gap-2 sm:px-5 sm:text-sm"
        :class="item.label === 'Hearth' ? 'bg-primary text-primary-foreground hover:bg-primary' : ''"
        ><component :is="item.icon" :size="17" aria-hidden="true" />{{ item.label }}</RouterLink
      >
      <a
        v-if="club"
        :href="club"
        rel="noopener noreferrer"
        target="_blank"
        aria-label="Open Book Club"
        class="flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-full px-2 text-[11px] font-medium hover:bg-accent sm:flex-row sm:gap-2 sm:px-5 sm:text-sm"
      >
        <Users :size="17" aria-hidden="true" />Clubs
      </a>
    </nav>
  </div>
</template>
