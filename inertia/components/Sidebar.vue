<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import type { MapSummary } from '#shared/map_document'

defineProps<{ maps: MapSummary[]; current: string | null; collapsed: boolean }>()
const emit = defineEmits<{
  (e: 'open', slug: string): void
  (e: 'create'): void
  (e: 'rename', slug: string, title: string): void
  (e: 'duplicate', slug: string): void
  (e: 'remove', slug: string): void
  (e: 'toggle'): void
}>()

const menuFor = ref<string | null>(null)
const renaming = ref<string | null>(null)
const draft = ref('')
const input = ref<HTMLInputElement[] | HTMLInputElement | null>(null)

async function startRename(map: MapSummary) {
  menuFor.value = null
  draft.value = map.title
  renaming.value = map.slug
  await nextTick()
  const el = Array.isArray(input.value) ? input.value[0] : input.value
  el?.focus()
  el?.select()
}
function finishRename(map: MapSummary, save: boolean) {
  if (renaming.value !== map.slug) return
  renaming.value = null
  const next = draft.value.trim()
  if (save && next && next !== map.title) emit('rename', map.slug, next)
}
function pick(action: 'duplicate' | 'remove', slug: string) {
  menuFor.value = null
  if (action === 'duplicate') emit('duplicate', slug)
  else emit('remove', slug)
}
function onDocPointer(e: PointerEvent) {
  if (menuFor.value && !(e.target as Element).closest?.('.row-menu, .more')) menuFor.value = null
}
onMounted(() => document.addEventListener('pointerdown', onDocPointer))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocPointer))
</script>

<template>
  <aside class="sidebar" :class="{ collapsed }" aria-label="Cartes">
    <button
      v-if="collapsed"
      type="button"
      class="fold solo"
      aria-label="Afficher les cartes"
      title="Afficher les cartes"
      @click="emit('toggle')"
    >
      <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
        <rect
          x="3.5"
          y="4.5"
          width="17"
          height="15"
          rx="3"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
        />
        <path d="M9.5 4.5v15" stroke="currentColor" stroke-width="1.8" />
      </svg>
    </button>

    <Transition name="slide">
      <div v-if="!collapsed" class="panel">
        <div class="head">
          <h2>Cartes</h2>
          <button
            type="button"
            class="fold"
            aria-label="Masquer les cartes"
            title="Masquer les cartes"
            @click="emit('toggle')"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <rect
                x="3.5"
                y="4.5"
                width="17"
                height="15"
                rx="3"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
              />
              <path d="M9.5 4.5v15" stroke="currentColor" stroke-width="1.8" />
            </svg>
          </button>
        </div>
        <ul>
          <li v-for="map in maps" :key="map.slug" :class="{ current: map.slug === current }">
            <input
              v-if="renaming === map.slug"
              ref="input"
              v-model="draft"
              class="rename"
              aria-label="Nom de la carte"
              @keydown.enter.prevent="finishRename(map, true)"
              @keydown.esc.prevent="finishRename(map, false)"
              @blur="finishRename(map, true)"
            />
            <template v-else>
              <button type="button" class="item" @click="emit('open', map.slug)">
                <span class="bullet" />
                <span class="name">{{ map.title }}</span>
              </button>
              <button
                type="button"
                class="more"
                :aria-label="`Actions pour ${map.title}`"
                aria-haspopup="menu"
                @click.stop="menuFor = menuFor === map.slug ? null : map.slug"
              >
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <circle cx="5.5" cy="12" r="1.5" fill="currentColor" />
                  <circle cx="12" cy="12" r="1.5" fill="currentColor" />
                  <circle cx="18.5" cy="12" r="1.5" fill="currentColor" />
                </svg>
              </button>
              <div v-if="menuFor === map.slug" class="row-menu" role="menu">
                <button type="button" role="menuitem" @click="startRename(map)">Renommer</button>
                <button type="button" role="menuitem" @click="pick('duplicate', map.slug)">
                  Dupliquer
                </button>
                <button
                  type="button"
                  role="menuitem"
                  class="danger"
                  @click="pick('remove', map.slug)"
                >
                  Supprimer
                </button>
              </div>
            </template>
          </li>
        </ul>
        <button type="button" class="new" @click="emit('create')">
          <span aria-hidden="true">+</span> Nouvelle carte
        </button>
      </div>
    </Transition>
  </aside>
</template>

<style scoped>
.sidebar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: var(--text);
  font-family: var(--f-body);
  pointer-events: none;
  max-height: 100%;
  min-height: 0;
}
.sidebar > * {
  pointer-events: auto;
}
.fold {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 9px;
  border: 0;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  transition:
    color 120ms,
    background 120ms;
}
.fold:hover {
  color: var(--text);
  background: var(--surface-2);
}
.fold.solo {
  width: 40px;
  height: 40px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface) 55%, transparent);
  backdrop-filter: blur(16px) saturate(1.2);
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: -6px 0 6px 0;
  padding-left: 10px;
}
.panel {
  width: 230px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 14px 8px 8px;
  border-radius: 16px;
  background: color-mix(in srgb, var(--surface) 55%, transparent);
  backdrop-filter: blur(16px) saturate(1.2);
  border: 1px solid var(--border);
}
h2 {
  margin: 0;
  font: 600 11px var(--f-head);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--text-muted);
}
ul {
  list-style: none;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
li {
  position: relative;
  display: flex;
  align-items: center;
  border-radius: 10px;
}
li:hover,
li.current {
  background: var(--surface-2);
}
.item {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 0;
  background: transparent;
  color: var(--text-muted);
  font: 500 13.5px var(--f-body);
  text-align: left;
  cursor: pointer;
}
li.current .item,
li:hover .item {
  color: var(--text);
}
.bullet {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: transparent;
  box-shadow: inset 0 0 0 1.5px var(--text-muted);
}
li.current .bullet {
  background: var(--accent);
  box-shadow: 0 0 8px var(--accent);
}
.name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.more {
  flex: none;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  margin-right: 4px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  opacity: 0;
  transition: opacity 120ms;
}
li:hover .more,
.more:focus-visible {
  opacity: 1;
}
.more:hover {
  color: var(--text);
}
.row-menu {
  position: absolute;
  right: 4px;
  top: 100%;
  z-index: 5;
  min-width: 140px;
  padding: 5px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--surface) 94%, transparent);
  backdrop-filter: blur(16px);
  border: 1px solid var(--border);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.3);
  display: flex;
  flex-direction: column;
}
.row-menu button {
  padding: 7px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--text);
  font: 500 13px var(--f-body);
  text-align: left;
  cursor: pointer;
}
.row-menu button:hover {
  background: var(--surface-2);
}
.row-menu .danger {
  color: var(--danger);
}
.rename {
  flex: 1;
  margin: 2px;
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px solid var(--accent);
  background: var(--surface);
  color: var(--text);
  font: 500 13.5px var(--f-body);
  outline: none;
}
.new {
  margin-top: 8px;
  padding: 9px 10px;
  border: 1px dashed var(--border);
  border-radius: 10px;
  background: transparent;
  color: var(--text-muted);
  font: 500 13px var(--f-body);
  text-align: left;
  cursor: pointer;
  transition:
    color 120ms,
    border-color 120ms,
    background 120ms;
}
.new:hover {
  color: var(--text);
  border-color: var(--accent);
  background: var(--surface-2);
}
button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}
.slide-enter-active {
  transition:
    opacity 180ms,
    transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
.slide-enter-from {
  opacity: 0;
  transform: translateX(-8px);
}
</style>
