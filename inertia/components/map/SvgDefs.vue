<script setup lang="ts">
import { computed } from 'vue'
import { GLOW, PALETTES, type ThemeName } from '~/lib/palette'

const props = defineProps<{ theme: ThemeName }>()

const BG: Record<ThemeName, [string, string]> = {
  nuit: ['#1c2352', '#090c1a'],
  jour: ['#ffffff', '#ffffff'],
}

const bg = computed(() => BG[props.theme])
// arrêt intermédiaire : le bord reste proche du centre (dégradé doux, comme la maquette)
const mid = computed(() => (props.theme === 'nuit' ? '#161c43' : '#ffffff'))
const rootStart = computed(() => PALETTES[props.theme][0])
const glow = computed(() => GLOW[props.theme])
</script>

<template>
  <defs>
    <radialGradient :id="`${theme}-bg`" cx="50%" cy="45%" r="110%">
      <stop offset="0" :stop-color="bg[0]" />
      <stop offset="0.55" :stop-color="mid" />
      <stop offset="1" :stop-color="bg[1]" />
    </radialGradient>
    <linearGradient :id="`${theme}-rootFill`" x1="0" x2="1" y1="0" y2="1">
      <stop offset="0" :stop-color="rootStart" />
      <stop offset="1" stop-color="#b07cff" />
    </linearGradient>
    <filter :id="`${theme}-glow`" x="-30%" y="-80%" width="160%" height="260%">
      <feGaussianBlur in="SourceGraphic" :stdDeviation="glow.std" result="b" />
      <feComponentTransfer in="b" result="g">
        <feFuncA type="linear" :slope="glow.alpha * 1.6" />
      </feComponentTransfer>
      <feMerge>
        <feMergeNode in="g" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </defs>
</template>
