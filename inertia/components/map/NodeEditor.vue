<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { editorFocused, typedSeed } from '~/composables/use_keyboard'
import type { LaidNode } from '~/lib/layout'
import { branchColor, nodeStyle, type ThemeName } from '~/lib/palette'
import { canvasWidthOf, measureNode, NODE_METRICS } from '~/lib/text_measure'

const props = defineProps<{
  node: LaidNode
  text: string
  /** Frappe d'un caractère : le texte repart du caractère tapé. */
  replace: boolean
  theme: ThemeName
  zoom: number
  toScreen: (x: number, y: number) => { x: number; y: number }
}>()
const emit = defineEmits<{
  (e: 'commit', text: string): void
  (e: 'cancel'): void
}>()

const area = ref<HTMLTextAreaElement | null>(null)
const draft = ref('')
let done = false

const metrics = computed(() => NODE_METRICS[Math.min(props.node.depth, 2) as 0 | 1 | 2])
const color = computed(() => branchColor(props.theme, Math.max(0, props.node.branch)))
const style = computed(() => nodeStyle(props.theme, props.node.depth, color.value))
const measured = computed(() => measureNode(draft.value, props.node.depth, canvasWidthOf()))
// +2 px de marge : évite qu'un arrondi fasse re-couper une ligne autrement que la mesure
const size = computed(() => ({
  w: Math.max(measured.value.w, props.node.w) + 2,
  h: Math.max(measured.value.h, props.node.h),
}))
const background = computed(() => {
  const s = style.value
  if (s.fillOpacity >= 1) return s.fill
  const base = props.theme === 'nuit' ? '#0d1020' : '#ffffff'
  return `color-mix(in srgb, ${s.fill} ${Math.round(s.fillOpacity * 100)}%, ${base})`
})
const boxStyle = computed(() => {
  const c = props.toScreen(props.node.x + props.node.w / 2, props.node.y)
  return {
    left: `${c.x}px`,
    top: `${c.y}px`,
    width: `${size.value.w}px`,
    height: `${size.value.h}px`,
    transform: `translate(-50%, -50%) scale(${props.zoom})`,
    font: metrics.value.font,
    lineHeight: `${metrics.value.lineH}px`,
    padding: `${(size.value.h - measured.value.lines.length * metrics.value.lineH) / 2}px ${metrics.value.padX}px`,
    color: style.value.text,
    background: background.value,
    borderRadius: `${Math.min(style.value.rx, size.value.h / 2)}px`,
    boxShadow: `0 0 0 2px ${color.value}, 0 6px 24px rgba(0,0,0,.25)`,
  }
})

function finish(commit: boolean) {
  if (done) return
  done = true
  if (commit) emit('commit', draft.value)
  else emit('cancel')
}

function onKeyDown(e: KeyboardEvent) {
  e.stopPropagation()
  if (e.isComposing || e.keyCode === 229) return
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    finish(true)
  } else if (e.key === 'Escape') {
    e.preventDefault()
    finish(false)
  }
}

onMounted(() => {
  draft.value = props.replace ? typedSeed.value : props.text
  typedSeed.value = ''
  const el = area.value
  if (!el) return
  el.value = draft.value
  el.focus() // synchrone : une touche morte / composition en cours atterrit ici
  el.setSelectionRange(draft.value.length, draft.value.length)
  editorFocused.value = true
})
onBeforeUnmount(() => {
  editorFocused.value = false
})
</script>

<template>
  <textarea
    ref="area"
    v-model="draft"
    class="node-editor"
    :style="boxStyle"
    rows="1"
    spellcheck="false"
    @keydown="onKeyDown"
    @blur="finish(true)"
    @pointerdown.stop
    @wheel.stop
  />
</template>

<style scoped>
.node-editor {
  position: fixed;
  z-index: 20;
  box-sizing: border-box;
  border: 0;
  outline: 0;
  resize: none;
  overflow: hidden;
  text-align: center;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: normal;
  caret-color: currentColor;
  transform-origin: center;
}
</style>
