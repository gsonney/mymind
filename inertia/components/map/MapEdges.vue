<script setup lang="ts">
import { computed } from 'vue'
import { edgeAnchors, edgeWidths, taperPath, type Box } from '~/lib/edge_path'
import type { LayoutResult } from '~/lib/layout'
import { branchColor, type ThemeName } from '~/lib/palette'

const props = defineProps<{ layout: LayoutResult; theme: ThemeName }>()

const box = (n: Box): Box => ({ x: n.x, y: n.y, w: n.w, h: n.h, side: n.side })

const edges = computed(() => {
  const out: { id: string; d: string; color: string }[] = []
  for (const id of props.layout.order) {
    const child = props.layout.nodes.get(id)!
    const parent = child.parentId ? props.layout.nodes.get(child.parentId) : undefined
    if (!parent) continue
    const { from, to } = edgeAnchors(box(parent), box(child))
    const [w0, w1] = edgeWidths(child.depth)
    out.push({ id, d: taperPath(from, to, w0, w1), color: branchColor(props.theme, child.branch) })
  }
  return out
})
</script>

<template>
  <g class="map-edges" :filter="`url(#${theme}-glow)`">
    <path v-for="e in edges" :key="e.id" :d="e.d" :fill="e.color" />
  </g>
</template>
