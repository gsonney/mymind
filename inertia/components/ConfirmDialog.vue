<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

const emit = defineEmits<{ (e: 'confirm'): void; (e: 'cancel'): void }>()

const props = defineProps<{
  message: string
  confirmLabel: string
  cancelLabel?: string
  danger?: boolean
}>()
const confirmButton = ref<HTMLButtonElement | null>(null)
const cancelButton = ref<HTMLButtonElement | null>(null)

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    emit('cancel')
  }
}
onMounted(async () => {
  window.addEventListener('keydown', onKey)
  await nextTick()
  ;(props.danger ? cancelButton : confirmButton).value?.focus()
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="scrim" @pointerdown.self="emit('cancel')">
    <div class="dialog" role="dialog" aria-modal="true" :aria-label="message">
      <p>{{ message }}</p>
      <div class="actions">
        <button ref="cancelButton" type="button" class="ghost" @click="emit('cancel')">
          {{ cancelLabel ?? 'Annuler' }}
        </button>
        <button
          ref="confirmButton"
          type="button"
          class="primary"
          :class="{ danger }"
          @click="emit('confirm')"
        >
          {{ confirmLabel }}
        </button>
      </div>
    </div>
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
  width: min(420px, calc(100vw - 32px));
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
p {
  margin: 0 0 20px;
  font-size: 14.5px;
  line-height: 1.5;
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
button.primary.danger {
  background: var(--danger-solid);
}
button.primary:hover {
  filter: brightness(1.08);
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
