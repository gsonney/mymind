<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import type { MapVersion } from '#shared/map_document'

defineProps<{
  versions: MapVersion[]
  enabled: boolean
  loading: boolean
  error: string | null
  active: string | null
}>()
const emit = defineEmits<{ (e: 'preview', sha: string): void; (e: 'close'): void }>()

const rtf = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' })
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31536000],
  ['month', 2592000],
  ['week', 604800],
  ['day', 86400],
  ['hour', 3600],
  ['minute', 60],
]
function relative(date: string): string {
  const seconds = (new Date(date).getTime() - Date.now()) / 1000
  if (Number.isNaN(seconds)) return date
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit)
  }
  return 'à l’instant'
}
function absolute(date: string): string {
  return new Date(date).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    emit('close')
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <aside class="panel" role="complementary" aria-label="Versions">
    <header>
      <h2>Versions</h2>
      <button type="button" class="close" aria-label="Fermer" @click="emit('close')">×</button>
    </header>
    <div class="body">
      <p v-if="error" class="note">{{ error }}</p>
      <p v-else-if="loading" class="note">Chargement…</p>
      <p v-else-if="!enabled" class="note">
        Les versions sont désactivées : le dossier des cartes n’est pas dans un dépôt Git.
      </p>
      <p v-else-if="!versions.length" class="note">
        Aucune version pour l’instant. Ctrl+S en enregistre une.
      </p>
      <ul v-else>
        <li v-for="v in versions" :key="v.sha">
          <button
            type="button"
            class="item"
            :class="{ active: v.sha === active }"
            :title="absolute(v.date)"
            @click="emit('preview', v.sha)"
          >
            <span class="when">{{ relative(v.date) }}</span>
            <span class="msg">{{ v.message }}</span>
          </button>
        </li>
      </ul>
    </div>
  </aside>
</template>

<style scoped>
.panel {
  position: absolute;
  top: 14px;
  right: 14px;
  bottom: 14px;
  width: min(320px, calc(100vw - 28px));
  z-index: 40;
  display: flex;
  flex-direction: column;
  border-radius: 18px;
  background: color-mix(in srgb, var(--surface) 86%, transparent);
  backdrop-filter: blur(18px);
  border: 1px solid var(--border);
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.3);
  color: var(--text);
  font-family: var(--f-body);
  animation: slide 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 12px 10px 20px;
}
h2 {
  margin: 0;
  font: 600 15px var(--f-head);
  letter-spacing: 0.01em;
}
.close {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: none;
  background: transparent;
  color: var(--text-muted);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}
.close:hover {
  background: var(--surface-2);
  color: var(--text);
}
.body {
  flex: 1;
  overflow-y: auto;
  padding: 0 10px 12px;
}
.note {
  margin: 8px 10px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--text-muted);
}
ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.item {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 2px;
  text-align: left;
  padding: 9px 12px;
  border-radius: 11px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text);
  font-family: var(--f-body);
  cursor: pointer;
  transition: background 120ms;
}
.item:hover {
  background: var(--surface-2);
}
.item.active {
  background: color-mix(in srgb, var(--accent) 16%, transparent);
  border-color: color-mix(in srgb, var(--accent) 40%, transparent);
}
.item:focus-visible,
.close:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}
.when {
  font-size: 11.5px;
  color: var(--text-muted);
}
.msg {
  font-size: 13.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@keyframes slide {
  from {
    opacity: 0;
    transform: translateX(14px);
  }
}
</style>
