<script setup lang="ts">
defineProps<{ zoom: number }>()
defineEmits<{ (e: 'in'): void; (e: 'out'): void; (e: 'center'): void }>()
</script>

<template>
  <div class="zoom-controls" role="group" aria-label="Zoom">
    <button type="button" aria-label="Zoom arrière" @click="$emit('out')">−</button>
    <span class="value" aria-live="off">{{ Math.round(zoom * 100) }} %</span>
    <button
      type="button"
      class="center"
      aria-label="Recentrer la carte"
      title="Recentrer la carte"
      @click="$emit('center')"
    >
      ⌖
    </button>
    <button type="button" aria-label="Zoom avant" @click="$emit('in')">+</button>
  </div>
</template>

<style scoped>
.zoom-controls {
  position: absolute;
  right: 16px;
  bottom: 16px;
  display: flex;
  align-items: center;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 3px;
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);
  backdrop-filter: blur(8px);
}
button {
  all: unset;
  box-sizing: border-box;
  min-width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  border-radius: 9px;
  color: var(--text);
  font: 500 16px var(--f-body);
  cursor: pointer;
  transition: background 0.15s;
}
button:hover {
  background: var(--surface-2);
}
button:focus-visible {
  outline: 2px solid var(--accent);
}
.value {
  min-width: 56px;
  font-size: 12.5px;
  color: var(--text-muted);
  text-align: center;
}
.center {
  font-size: 15px;
  color: var(--text-muted);
}
</style>
