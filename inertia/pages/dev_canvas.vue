<script setup lang="ts">
// Page de démonstration temporaire (dev uniquement) : la carte de la maquette dans les deux thèmes.
import { computed, onMounted, ref } from 'vue'
import type { MapDocument, MapNode, Side } from '#shared/map_document'
import MapCanvas from '~/components/map/MapCanvas.vue'
import { useAnimatedLayout } from '~/lib/animate_layout'
import { layoutMap, type LayoutResult } from '~/lib/layout'
import type { ThemeName } from '~/lib/palette'
import { canvasWidthOf, NODE_METRICS } from '~/lib/text_measure'

const params =
  typeof window === 'undefined'
    ? new URLSearchParams()
    : new URLSearchParams(window.location.search)
const only = params.get('theme') as ThemeName | null
const themes: ThemeName[] = only === 'nuit' || only === 'jour' ? [only] : ['nuit', 'jour']

const leaf = (id: string, text: string): MapNode => ({ id, text, children: [] })
const branch = (
  id: string,
  text: string,
  side: Side,
  kids: MapNode[],
  collapsed?: boolean
): MapNode => ({
  id,
  text,
  side,
  collapsed,
  children: kids,
})

const collapsed = ref<Set<string>>(new Set(params.get('collapse') ? [params.get('collapse')!] : []))
const doc = computed<MapDocument>(() => ({
  format: 1,
  title: 'Projet mymind',
  createdAt: '',
  updatedAt: '',
  root: {
    id: 'root',
    text: 'Projet mymind',
    children: [
      branch(
        'design',
        'Design',
        'right',
        [leaf('d1', 'Thèmes'), leaf('d2', 'Typographie'), leaf('d3', 'Animations')],
        collapsed.value.has('design')
      ),
      branch(
        'edit',
        'Édition',
        'right',
        [leaf('e1', 'Raccourcis clavier'), leaf('e2', 'Glisser-déposer')],
        collapsed.value.has('edit')
      ),
      branch(
        'data',
        'Données',
        'left',
        [leaf('j1', 'Un JSON par carte'), leaf('j2', 'Versions Git')],
        collapsed.value.has('data')
      ),
      branch(
        'ideas',
        'Idées',
        'left',
        [leaf('i1', 'Mode focus'), leaf('i2', 'Export PNG'), leaf('i3', 'Icônes')],
        collapsed.value.has('ideas')
      ),
    ],
  },
}))

const ready = ref(false)
const target = computed<LayoutResult | null>(() =>
  ready.value ? layoutMap(doc.value, canvasWidthOf()) : null
)
const layout = useAnimatedLayout(target)
const selection = ref<string | null>(params.get('select'))

onMounted(async () => {
  await Promise.all(Object.values(NODE_METRICS).map((m) => document.fonts.load(m.font)))
  await document.fonts.ready
  ready.value = true
})

function toggle(id: string) {
  const next = new Set(collapsed.value)
  if (!next.delete(id)) next.add(id)
  collapsed.value = next
}
</script>

<template>
  <main class="dev" :class="{ single: themes.length === 1 }">
    <section v-for="t in themes" :key="t" :data-theme-board="t">
      <MapCanvas
        :layout="layout"
        :theme="t"
        :selection="selection"
        :editing-id="null"
        @select="selection = $event"
        @edit="toggle"
      />
    </section>
  </main>
</template>

<style scoped>
.dev {
  display: grid;
  grid-template-rows: 1fr 1fr;
  height: 100vh;
}
.dev.single {
  grid-template-rows: 1fr;
}
section {
  min-height: 0;
}
</style>
