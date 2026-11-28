import { describe, expect, it } from 'vitest'
import { edgeAnchors, edgeWidths, taperPath } from './edge_path'

describe('edge_path', () => {
  it('edgeWidths', () => {
    expect(edgeWidths(1)).toEqual([11, 3.6])
    expect(edgeWidths(2)).toEqual([4.2, 1.4])
    expect(edgeWidths(3)).toEqual([4.2, 1.4])
  })
  it('taperPath est une forme pleine à deux courbes', () => {
    const d = taperPath({ x: 0, y: 0 }, { x: 100, y: 50 }, 10, 4)
    expect(d.startsWith('M')).toBe(true)
    expect(d.endsWith('Z')).toBe(true)
    expect(d.match(/C/g)).toHaveLength(2)
  })
  it('edgeAnchors depuis la racine et depuis une branche', () => {
    const root = { x: -60, y: 0, w: 120, h: 40, side: null }
    const right = { x: 100, y: 30, w: 80, h: 30, side: 'right' as const }
    const left = { x: -200, y: -30, w: 80, h: 30, side: 'left' as const }
    expect(edgeAnchors(root, right)).toEqual({ from: { x: 46, y: 0 }, to: { x: 103, y: 30 } })
    expect(edgeAnchors(root, left)).toEqual({ from: { x: -46, y: 0 }, to: { x: -123, y: -30 } })
    const leaf = { x: 300, y: 60, w: 60, h: 26, side: 'right' as const }
    expect(edgeAnchors(right, leaf).from).toEqual({ x: 176, y: 30 })
  })
})
