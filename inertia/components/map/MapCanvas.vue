<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { LaidNode, LayoutResult } from '~/lib/layout'
import { branchColor, type ThemeName } from '~/lib/palette'
import MapEdges from './MapEdges.vue'
import MapNode from './MapNode.vue'
import SvgDefs from './SvgDefs.vue'
import ZoomControls from './ZoomControls.vue'

const props = defineProps<{
  layout: LayoutResult | null
  theme: ThemeName
  selection: string | null
  editingId: string | null
  readonly?: boolean
  dropTarget?: { parentId: string; indicator: { x: number; y: number; w: number } } | null
}>()
const emit = defineEmits<{
  (e: 'select', id: string | null): void
  (e: 'edit', id: string): void
  (e: 'dragNode', id: string, point: { x: number; y: number }): void
  (e: 'dropNode', id: string, point: { x: number; y: number }): void
  (e: 'cancelDrag'): void
}>()

const MIN_ZOOM = 0.2
const MAX_ZOOM = 3
const DRAG_THRESHOLD = 4

const svg = ref<SVGSVGElement | null>(null)
const zoom = ref(1)
const pan = ref({ x: 0, y: 0 })
const size = ref({ w: 800, h: 600 })
const grabbing = ref(false)
const spaceDown = ref(false)
/** Vrai si un déplacement du fond a eu lieu pendant que Espace était maintenu (le repli ne doit pas se déclencher). */
const panned = ref(false)
let hasCentered = false
const dragState = ref<{ id: string; point: { x: number; y: number } } | null>(null)

const ghost = computed<LaidNode | null>(() => {
  const d = dragState.value
  const n = d && props.layout?.nodes.get(d.id)
  return n && d ? { ...n, x: d.point.x - n.w / 2, y: d.point.y } : null
})
const indicator = computed(() => {
  const t = props.dropTarget
  const l = props.layout
  if (!t || !l || !dragState.value) return null
  const parent = l.nodes.get(t.parentId)
  const own = l.nodes.get(dragState.value.id)
  const branch = parent && parent.branch >= 0 ? parent.branch : (own?.branch ?? 0)
  return { ...t.indicator, color: branchColor(props.theme, Math.max(0, branch)) }
})

const clamp = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z))

function rect() {
  return svg.value?.getBoundingClientRect() ?? ({ left: 0, top: 0 } as DOMRect)
}
function toMap(clientX: number, clientY: number) {
  const r = rect()
  return {
    x: (clientX - r.left - pan.value.x) / zoom.value,
    y: (clientY - r.top - pan.value.y) / zoom.value,
  }
}
function toScreen(x: number, y: number) {
  const r = rect()
  return { x: x * zoom.value + pan.value.x + r.left, y: y * zoom.value + pan.value.y + r.top }
}

function center() {
  if (!props.layout) return
  const { x0, y0, x1, y1 } = props.layout.bounds
  const pad = 56
  const w = Math.max(1, x1 - x0)
  const h = Math.max(1, y1 - y0)
  const z = clamp(Math.min(1, (size.value.w - 2 * pad) / w, (size.value.h - 2 * pad) / h))
  zoom.value = z
  pan.value = {
    x: size.value.w / 2 - ((x0 + x1) / 2) * z,
    y: size.value.h / 2 - ((y0 + y1) / 2) * z,
  }
}

function zoomAt(factor: number, cx = size.value.w / 2, cy = size.value.h / 2) {
  const z = clamp(zoom.value * factor)
  const k = z / zoom.value
  pan.value = { x: cx - (cx - pan.value.x) * k, y: cy - (cy - pan.value.y) * k }
  zoom.value = z
}

function onWheel(e: WheelEvent) {
  const r = rect()
  const k = e.ctrlKey ? 0.012 : 0.0015
  zoomAt(Math.exp(-e.deltaY * k), e.clientX - r.left, e.clientY - r.top)
}

// ---- pointeurs : déplacement du fond, pincement, glisser de nœud
const pointers = new Map<number, { x: number; y: number }>()
let pinchDist = 0
let panStart: { px: number; py: number; ox: number; oy: number; moved: boolean } | null = null
let drag: { id: string; sx: number; sy: number; active: boolean } | null = null

function onPointerDown(e: PointerEvent) {
  if ((e.target as Element).closest('.map-node') && !spaceDown.value) return
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()]
    pinchDist = Math.hypot(a.x - b.x, a.y - b.y)
    panStart = null
  } else if (e.button === 0) {
    panStart = { px: e.clientX, py: e.clientY, ox: pan.value.x, oy: pan.value.y, moved: false }
  }
  svg.value?.setPointerCapture(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  if (!pointers.has(e.pointerId)) return
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()]
    const d = Math.hypot(a.x - b.x, a.y - b.y)
    if (pinchDist > 0) {
      const r = rect()
      zoomAt(d / pinchDist, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top)
    }
    pinchDist = d
    return
  }
  if (!panStart) return
  const dx = e.clientX - panStart.px
  const dy = e.clientY - panStart.py
  if (!panStart.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
  panStart.moved = true
  if (spaceDown.value) panned.value = true
  grabbing.value = true
  pan.value = { x: panStart.ox + dx, y: panStart.oy + dy }
}

function onPointerUp(e: PointerEvent) {
  if (!pointers.delete(e.pointerId)) return
  if (pointers.size < 2) pinchDist = 0
  if (panStart && !panStart.moved && e.type === 'pointerup' && !spaceDown.value)
    emit('select', null)
  if (pointers.size === 0) panStart = null
  grabbing.value = false
}

function onNodePress(id: string, e: PointerEvent) {
  if (spaceDown.value || e.button !== 0) return
  emit('select', id)
  if (props.readonly || id === props.layout?.order[0]) return
  drag = { id, sx: e.clientX, sy: e.clientY, active: false }
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', onDragEnd)
  window.addEventListener('pointercancel', onDragEnd)
}

function onDragMove(e: PointerEvent) {
  if (!drag) return
  if (!drag.active && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < DRAG_THRESHOLD) return
  drag.active = true
  const point = toMap(e.clientX, e.clientY)
  dragState.value = { id: drag.id, point }
  emit('dragNode', drag.id, point)
}

function removeDragListeners() {
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragEnd)
  window.removeEventListener('pointercancel', onDragEnd)
}

function onDragEnd(e: PointerEvent) {
  removeDragListeners()
  if (drag?.active && e.type === 'pointerup') emit('dropNode', drag.id, toMap(e.clientX, e.clientY))
  drag = null
  dragState.value = null
}

// ---- Espace + glisser
const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && drag?.active) {
    removeDragListeners()
    drag = null
    dragState.value = null
    emit('cancelDrag')
    return
  }
  if (e.code !== 'Space' || isTyping(e.target)) return
  if (!e.repeat) panned.value = false
  spaceDown.value = true
}
function onKeyUp(e: KeyboardEvent) {
  if (e.code === 'Space') spaceDown.value = false
}

let ro: ResizeObserver | null = null
onMounted(() => {
  const el = svg.value!
  const measure = () => {
    size.value = { w: el.clientWidth || 800, h: el.clientHeight || 600 }
  }
  measure()
  ro = new ResizeObserver(measure)
  ro.observe(el)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  if (props.layout) {
    hasCentered = true
    center()
  }
})
onBeforeUnmount(() => {
  ro?.disconnect()
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragEnd)
  window.removeEventListener('pointercancel', onDragEnd)
})

// recentre au premier rendu d'une carte (layout passé de null à non-null)
watch(
  () => props.layout,
  async (now, before) => {
    if (!now) {
      hasCentered = false
      return
    }
    if (!hasCentered && !before) {
      hasCentered = true
      await nextTick()
      center()
    }
  }
)

defineExpose({ center, toMap, toScreen, zoom, panned })
</script>

<template>
  <div class="map-canvas" :data-theme="theme" :class="{ grabbing, space: spaceDown }">
    <svg
      ref="svg"
      width="100%"
      height="100%"
      @wheel.prevent="onWheel"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <SvgDefs :theme="theme" />
      <rect class="bg" width="100%" height="100%" :fill="`url(#${theme}-bg)`" />
      <g v-if="layout" :transform="`translate(${pan.x} ${pan.y}) scale(${zoom})`">
        <MapEdges :layout="layout" :theme="theme" />
        <MapNode
          v-for="id in layout.order"
          :key="id"
          :node="layout.nodes.get(id)!"
          :theme="theme"
          :selected="selection === id"
          :editing="editingId === id"
          @press="onNodePress"
          @edit="(nid) => emit('edit', nid)"
        />
        <g v-if="ghost" class="drag-ghost" opacity="0.55" pointer-events="none">
          <MapNode :node="ghost" :theme="theme" :selected="false" :editing="false" />
        </g>
        <rect
          v-if="indicator"
          class="drop-indicator"
          :x="indicator.x"
          :y="indicator.y - 1.5"
          :width="indicator.w"
          height="3"
          rx="1.5"
          :fill="indicator.color"
          :filter="`url(#${theme}-glow)`"
          pointer-events="none"
        />
      </g>
    </svg>
    <ZoomControls :zoom="zoom" @in="zoomAt(1.2)" @out="zoomAt(1 / 1.2)" @center="center" />
  </div>
</template>

<style scoped>
.map-canvas {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}
svg {
  display: block;
  touch-action: none;
  cursor: default;
}
.space svg {
  cursor: grab;
}
.grabbing svg {
  cursor: grabbing;
}
.map-node {
  cursor: pointer;
}
.space .map-node {
  cursor: grab;
}
</style>
