<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import type { SaveState } from '~/composables/use_editor'
import type { ThemeName } from '~/lib/palette'

const props = defineProps<{
  title: string
  saveState: SaveState
  theme: ThemeName
  disabled?: boolean
  retrying?: boolean
}>()
const emit = defineEmits<{
  (e: 'openVersions'): void
  (e: 'import', file: File): void
  (e: 'export'): void
  (e: 'rename', title: string): void
  (e: 'toggleTheme'): void
}>()

const editing = ref(false)
const draft = ref('')
const input = ref<HTMLInputElement | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const menuOpen = ref(false)
const menuRoot = ref<HTMLElement | null>(null)

async function startRename() {
  if (props.disabled) return
  draft.value = props.title
  editing.value = true
  await nextTick()
  input.value?.focus()
  input.value?.select()
}
function finishRename(save: boolean) {
  if (!editing.value) return
  editing.value = false
  const next = draft.value.trim()
  if (save && next && next !== props.title) emit('rename', next)
}
function onFile(e: Event) {
  const el = e.target as HTMLInputElement
  const file = el.files?.[0]
  el.value = ''
  menuOpen.value = false
  if (file) emit('import', file)
}
function onDocPointer(e: PointerEvent) {
  if (menuOpen.value && !menuRoot.value?.contains(e.target as Node)) menuOpen.value = false
}
function onDocKey(e: KeyboardEvent) {
  if (e.key === 'Escape') menuOpen.value = false
}
onMounted(() => {
  document.addEventListener('pointerdown', onDocPointer)
  document.addEventListener('keydown', onDocKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointer)
  document.removeEventListener('keydown', onDocKey)
})

const stateLabel = (s: SaveState) =>
  s === 'saved'
    ? 'Enregistré'
    : s === 'pending' || s === 'saving'
      ? 'Enregistrement…'
      : s === 'error'
        ? props.retrying
          ? 'Erreur d’enregistrement — nouvel essai…'
          : 'Erreur d’enregistrement'
        : 'Conflit'
</script>

<template>
  <header class="topbar">
    <div class="title-wrap">
      <input
        v-if="editing"
        ref="input"
        v-model="draft"
        class="title-input"
        aria-label="Titre de la carte"
        @keydown.enter.prevent="finishRename(true)"
        @keydown.esc.prevent="finishRename(false)"
        @blur="finishRename(true)"
      />
      <h1 v-else class="title" title="Double-clic pour renommer" @dblclick="startRename">
        {{ title }}
      </h1>
      <span class="state" :class="saveState" role="status">
        <i class="dot" />{{ stateLabel(saveState) }}
      </span>
    </div>

    <div class="tools">
      <button
        type="button"
        class="icon"
        :aria-label="theme === 'nuit' ? 'Passer au thème Jour' : 'Passer au thème Nuit'"
        :title="theme === 'nuit' ? 'Thème Jour' : 'Thème Nuit'"
        @click="emit('toggleTheme')"
      >
        <svg v-if="theme === 'nuit'" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.8" />
          <path
            d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
          />
        </svg>
        <svg v-else viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path
            d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linejoin="round"
          />
        </svg>
      </button>
      <button type="button" class="text" :disabled="disabled" @click="emit('openVersions')">
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path
            d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5M12 8v4.2l2.8 1.7"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        Versions
      </button>
      <div ref="menuRoot" class="menu-root">
        <button
          type="button"
          class="icon"
          aria-label="Plus d’actions"
          aria-haspopup="menu"
          :aria-expanded="menuOpen"
          @click="menuOpen = !menuOpen"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <circle cx="5.5" cy="12" r="1.6" fill="currentColor" />
            <circle cx="12" cy="12" r="1.6" fill="currentColor" />
            <circle cx="18.5" cy="12" r="1.6" fill="currentColor" />
          </svg>
        </button>
        <div v-if="menuOpen" class="menu" role="menu">
          <button type="button" role="menuitem" @click="fileInput?.click()">
            Importer un JSON…
          </button>
          <button
            type="button"
            role="menuitem"
            :disabled="disabled"
            @click="((menuOpen = false), emit('export'))"
          >
            Exporter en JSON
          </button>
        </div>
        <input
          ref="fileInput"
          type="file"
          accept="application/json,.json"
          hidden
          @change="onFile"
        />
      </div>
    </div>
  </header>
</template>

<style scoped>
.topbar {
  display: flex;
  align-items: center;
  gap: 14px;
  height: 42px;
  width: fit-content;
  max-width: 100%;
  padding: 0 6px 0 18px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--surface) 55%, transparent);
  backdrop-filter: blur(16px) saturate(1.2);
  border: 1px solid var(--border);
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.14);
  color: var(--text);
  font-family: var(--f-body);
  pointer-events: auto;
}
.title-wrap {
  display: flex;
  align-items: baseline;
  gap: 14px;
  min-width: 0;
}
.title,
.title-input {
  margin: 0;
  font: 600 16px var(--f-head);
  letter-spacing: -0.01em;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 30vw;
}
.title {
  cursor: text;
}
.title-input {
  background: var(--surface-2);
  border: 1px solid var(--accent);
  border-radius: 8px;
  padding: 3px 8px;
  outline: none;
  min-width: 220px;
}
.state {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-muted);
  opacity: 0.85;
  white-space: nowrap;
}
.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--success);
  transition: background 200ms;
}
.state.pending .dot,
.state.saving .dot {
  background: var(--warning);
}
.state.error .dot,
.state.conflict .dot {
  background: var(--danger);
}
.tools {
  padding-left: 8px;
  border-left: 1px solid var(--border);
  display: flex;
  align-items: center;
  gap: 4px;
}
button {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 30px;
  padding: 0 10px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--text-muted);
  font: 500 13px var(--f-body);
  cursor: pointer;
  transition:
    background 120ms,
    color 120ms;
}
button.icon {
  width: 30px;
  padding: 0;
  justify-content: center;
}
button:hover:not(:disabled) {
  background: var(--surface-2);
  color: var(--text);
}
button:disabled {
  opacity: 0.4;
  cursor: default;
}
button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}
.menu-root {
  position: relative;
}
.menu {
  position: absolute;
  right: 0;
  top: 38px;
  min-width: 190px;
  padding: 6px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--surface) 92%, transparent);
  backdrop-filter: blur(16px);
  border: 1px solid var(--border);
  box-shadow: 0 18px 44px rgba(0, 0, 0, 0.3);
  display: flex;
  flex-direction: column;
  animation: pop 140ms ease-out;
}
.menu button {
  width: 100%;
  justify-content: flex-start;
  color: var(--text);
}
@keyframes pop {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
}
</style>
