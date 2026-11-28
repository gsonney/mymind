import { onScopeDispose, shallowRef, watch, type Ref } from 'vue'
import type { LaidNode, LayoutResult } from './layout'

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Position de départ d'un nœud : la sienne, sinon celle de son plus proche ancêtre déjà présent. */
function startOf(id: string, from: LayoutResult, to: LayoutResult): LaidNode | null {
  let cur: LaidNode | undefined = to.nodes.get(id)
  while (cur) {
    const prev = from.nodes.get(cur.id)
    if (prev) return prev
    cur = cur.parentId ? to.nodes.get(cur.parentId) : undefined
  }
  return null
}

/** Interpole deux mises en page ; t ∈ [0,1] (l'easing est appliqué par l'appelant). */
export function interpolateLayout(
  from: LayoutResult | null,
  to: LayoutResult,
  t: number
): LayoutResult {
  if (!from || t >= 1) return to
  const nodes = new Map<string, LaidNode>()
  for (const id of to.order) {
    const target = to.nodes.get(id)!
    const start = startOf(id, from, to)
    if (!start) {
      nodes.set(id, target)
      continue
    }
    nodes.set(id, { ...target, x: lerp(start.x, target.x, t), y: lerp(start.y, target.y, t) })
  }
  const a = from.bounds
  const b = to.bounds
  return {
    nodes,
    order: to.order,
    bounds: {
      x0: lerp(a.x0, b.x0, t),
      y0: lerp(a.y0, b.y0, t),
      x1: lerp(a.x1, b.x1, t),
      y1: lerp(a.y1, b.y1, t),
    },
  }
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)

/** Mise en page animée (200 ms par défaut) ; instantanée si prefers-reduced-motion. */
export function useAnimatedLayout(
  target: Ref<LayoutResult | null>,
  ms = 200
): Ref<LayoutResult | null> {
  const shown = shallowRef<LayoutResult | null>(target.value)
  let raf = 0
  const stop = () => {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
  }
  const reduced = () => {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches
    } catch {
      return false
    }
  }
  watch(target, (to) => {
    stop()
    const from = shown.value
    if (!to || !from || ms <= 0 || reduced() || typeof requestAnimationFrame === 'undefined') {
      shown.value = to
      return
    }
    const t0 = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms)
      shown.value = interpolateLayout(from, to, easeOut(t))
      raf = t < 1 ? requestAnimationFrame(step) : 0
    }
    raf = requestAnimationFrame(step)
  })
  onScopeDispose(stop)
  return shown as Ref<LayoutResult | null>
}
