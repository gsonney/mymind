import { describe, expect, it } from 'vitest'
import { MAX_TEXT_W, NODE_METRICS, measureNode, type WidthOf } from './text_measure'

const widthOf: WidthOf = (t) => t.length * 8

describe('measureNode', () => {
  it('texte court : une ligne', () => {
    const m = measureNode('Bonjour', 0, widthOf)
    expect(m.lines).toEqual(['Bonjour'])
    expect(m.w).toBe(8 * 7 + 2 * NODE_METRICS[0].padX)
    expect(m.h).toBe(NODE_METRICS[0].minH)
  })

  it('texte long : lignes ≤ MAX_TEXT_W et hauteur cohérente', () => {
    const text = Array.from({ length: 400 }, () => 'mot5').join(' ')
    const m = measureNode(text, 1, widthOf)
    expect(m.lines.length).toBeGreaterThan(1)
    for (const l of m.lines) expect(widthOf(l, '')).toBeLessThanOrEqual(MAX_TEXT_W)
    expect(m.h).toBeGreaterThanOrEqual(m.lines.length * NODE_METRICS[1].lineH)
    const dense = measureNode('x'.repeat(2000), 2, widthOf)
    for (const l of dense.lines) expect(widthOf(l, '')).toBeLessThanOrEqual(MAX_TEXT_W)
  })

  it('mot de 80 caractères coupé', () => {
    const m = measureNode('a'.repeat(80), 0, widthOf)
    expect(m.lines.length).toBeGreaterThan(1)
    expect(m.lines.join('')).toBe('a'.repeat(80))
    for (const l of m.lines) expect(widthOf(l, '')).toBeLessThanOrEqual(MAX_TEXT_W)
  })

  it('emoji conservé', () => {
    const m = measureNode('ok 🚀 go', 2, widthOf)
    expect(m.lines.join(' ')).toContain('🚀')
    const cut = measureNode('🚀'.repeat(40), 2, (t) => Array.from(t).length * 8)
    expect(cut.lines.join('')).toBe('🚀'.repeat(40))
  })

  it('retour à la ligne explicite', () => {
    expect(measureNode('a\nb', 1, widthOf).lines).toEqual(['a', 'b'])
  })

  it('texte vide : boîte visible', () => {
    const m = measureNode('', 1, widthOf)
    expect(m.lines).toEqual([' '])
    expect(m.w).toBeGreaterThan(2 * NODE_METRICS[1].padX)
  })

  it('profondeur ≥ 2 : métriques 2', () => {
    expect(measureNode('x', 5, widthOf).w).toBe(measureNode('x', 2, widthOf).w)
  })
})
