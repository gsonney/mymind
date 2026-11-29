<script setup lang="ts">
import { computed } from 'vue'
import type { LaidNode } from '~/lib/layout'
import { branchColor, nodeStyle, type ThemeName } from '~/lib/palette'
import { NODE_METRICS } from '~/lib/text_measure'

const props = defineProps<{
  node: LaidNode
  theme: ThemeName
  selected: boolean
  editing: boolean
}>()
const emit = defineEmits<{
  (e: 'press', id: string, ev: PointerEvent): void
  (e: 'edit', id: string): void
}>()

const metrics = computed(() => NODE_METRICS[Math.min(props.node.depth, 2) as 0 | 1 | 2])
const color = computed(() => branchColor(props.theme, props.node.branch))
const style = computed(() => nodeStyle(props.theme, props.node.depth, color.value))
const fill = computed(() =>
  props.node.depth === 0 ? `url(#${props.theme}-rootFill)` : style.value.fill
)
const filter = computed(() => (style.value.glow ? `url(#${props.theme}-glow)` : undefined))
const rx = computed(() => Math.min(style.value.rx, props.node.h / 2))

const textLines = computed(() => {
  const { lines, h } = props.node
  const lh = metrics.value.lineH
  return lines.map((text, i) => ({ text, y: h / 2 + (i - (lines.length - 1) / 2) * lh }))
})

const badge = computed(() => {
  const n = props.node
  if (!n.hiddenCount) return null
  const label = `+${n.hiddenCount}`
  const w = Math.max(24, label.length * 7 + 12)
  const left = n.side === 'left'
  return { label, w, x: left ? -w - 6 : n.w + 6 }
})
</script>

<template>
  <g
    class="map-node"
    :data-id="node.id"
    :transform="`translate(${node.x} ${node.y - node.h / 2})`"
    @pointerdown="emit('press', node.id, $event)"
    @dblclick.stop="emit('edit', node.id)"
  >
    <rect
      v-if="selected"
      class="ring"
      :x="-4"
      :y="-4"
      :width="node.w + 8"
      :height="node.h + 8"
      :rx="rx + 4"
      fill="none"
      :stroke="color"
      stroke-width="2"
      :filter="`url(#${theme}-glow)`"
    />
    <rect
      :width="node.w"
      :height="node.h"
      :rx="rx"
      :fill="fill"
      :fill-opacity="style.fillOpacity"
      :stroke="style.stroke"
      :stroke-opacity="style.strokeOpacity"
      :stroke-width="style.strokeWidth"
      :filter="filter"
    />
    <text
      v-if="!editing"
      :x="node.w / 2"
      text-anchor="middle"
      dominant-baseline="central"
      :fill="style.text"
      :style="{ font: metrics.font, pointerEvents: 'none', userSelect: 'none' }"
    >
      <tspan v-for="(l, i) in textLines" :key="i" :x="node.w / 2" :y="l.y">{{ l.text }}</tspan>
    </text>
    <g v-if="badge" class="badge" :transform="`translate(${badge.x} ${node.h / 2 - 9})`">
      <rect
        :width="badge.w"
        height="18"
        rx="9"
        :fill="color"
        :fill-opacity="theme === 'nuit' ? 0.22 : 1"
        :stroke="color"
        :stroke-opacity="theme === 'nuit' ? 0.9 : 0"
        stroke-width="1"
      />
      <text
        :x="badge.w / 2"
        y="9"
        text-anchor="middle"
        dominant-baseline="central"
        :fill="theme === 'nuit' ? '#f1f3ff' : '#ffffff'"
        style="font: 600 10.5px 'Inter'; pointer-events: none; user-select: none"
        >{{ badge.label }}</text
      >
    </g>
  </g>
</template>
