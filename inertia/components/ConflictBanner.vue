<script setup lang="ts">
defineEmits<{ (e: 'reload'): void; (e: 'keep'): void }>()
</script>

<template>
  <div class="banner" role="alert">
    <span>Cette carte a changé ailleurs.</span>
    <button type="button" @click="$emit('reload')">Recharger</button>
    <button type="button" class="strong" @click="$emit('keep')">Garder ma version</button>
  </div>
</template>

<style scoped>
.banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 8px 8px 16px;
  border-radius: 14px;
  background: color-mix(in srgb, var(--surface) 82%, transparent);
  backdrop-filter: blur(14px);
  border: 1px solid color-mix(in srgb, var(--warning) 55%, var(--border));
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.25);
  color: var(--text);
  font: 500 13px var(--f-body);
}
span {
  margin-right: 6px;
}
button {
  font: 500 12.5px var(--f-body);
  padding: 6px 12px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text);
  cursor: pointer;
}
button:hover {
  background: var(--surface-2);
}
button.strong {
  background: var(--accent);
  border-color: transparent;
  color: #fff;
}
button.strong:hover {
  background: var(--accent);
  filter: brightness(1.08);
}
</style>
