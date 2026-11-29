<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps<{ initial: string; busy?: boolean; error?: string | null }>()
const emit = defineEmits<{ (e: 'confirm', message: string): void; (e: 'cancel'): void }>()

const message = ref(props.initial)
const input = ref<HTMLInputElement | null>(null)

function submit() {
  const value = message.value.trim()
  if (value && !props.busy) emit('confirm', value)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation() // le tiroir dessous ne doit pas se fermer
    emit('cancel')
  }
}
onMounted(async () => {
  window.addEventListener('keydown', onKey, true)
  await nextTick()
  input.value?.focus()
  input.value?.select()
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <div class="scrim" @pointerdown.self="emit('cancel')">
    <form
      class="dialog"
      role="dialog"
      aria-modal="true"
      aria-label="Enregistrer une version"
      @submit.prevent="submit"
    >
      <label for="version-message">Enregistrer une version</label>
      <input
        id="version-message"
        ref="input"
        v-model="message"
        type="text"
        autocomplete="off"
        spellcheck="false"
        placeholder="Décris ce qui a changé"
      />
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="actions">
        <button type="button" class="ghost" @click="emit('cancel')">Annuler</button>
        <button type="submit" class="primary" :disabled="busy || !message.trim()">
          Enregistrer
        </button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.scrim {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--bg-app) 55%, transparent);
  backdrop-filter: blur(6px);
  animation: fade 160ms ease-out;
}
.dialog {
  width: min(440px, calc(100vw - 32px));
  box-sizing: border-box;
  padding: 22px 24px 18px;
  border-radius: 16px;
  background: color-mix(in srgb, var(--surface) 92%, transparent);
  border: 1px solid var(--border);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.35);
  color: var(--text);
  font-family: var(--f-body);
  animation: pop 180ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
label {
  display: block;
  margin-bottom: 12px;
  font: 600 15px var(--f-head);
}
input {
  width: 100%;
  box-sizing: border-box;
  padding: 10px 12px;
  margin-bottom: 18px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--surface-2);
  color: var(--text);
  font: 400 14px var(--f-body);
}
input:focus {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}
.error {
  margin: -6px 0 14px;
  font-size: 12.5px;
  color: var(--danger);
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
button {
  font: 500 13px var(--f-body);
  padding: 8px 14px;
  border-radius: 10px;
  border: 1px solid var(--border);
  cursor: pointer;
  color: var(--text);
  background: transparent;
  transition:
    background 120ms,
    filter 120ms;
}
button.ghost:hover {
  background: var(--surface-2);
}
button.primary {
  background: var(--accent);
  border-color: transparent;
  color: #fff;
}
button.primary:hover:not(:disabled) {
  filter: brightness(1.08);
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
@keyframes fade {
  from {
    opacity: 0;
  }
}
@keyframes pop {
  from {
    opacity: 0;
    transform: translateY(6px) scale(0.98);
  }
}
</style>
