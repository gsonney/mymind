import { describe, expect, it } from 'vitest'
import { PALETTES, branchColor, nodeStyle } from './palette'

describe('palette', () => {
  it('branchColor est cyclique', () => {
    expect(branchColor('nuit', 7)).toBe(PALETTES.nuit[1])
    expect(branchColor('jour', 0)).toBe(PALETTES.jour[0])
  })
  it('branchColor −1 donne la première couleur', () => {
    expect(branchColor('nuit', -1)).toBe(PALETTES.nuit[0])
  })
  it('nodeStyle jour : branche pleine', () => {
    const c = PALETTES.jour[2]
    const s = nodeStyle('jour', 1, c)
    expect(s.fill).toBe(c)
    expect(s.fillOpacity).toBe(1)
    expect(s.strokeWidth).toBe(0)
    expect(s.text).toBe('#ffffff')
    expect(s.glow).toBe(true)
  })
  it('nodeStyle racine : pastille avec halo', () => {
    const s = nodeStyle('nuit', 0, '#7c8cff')
    expect(s.text).toBe('#ffffff')
    expect(s.glow).toBe(true)
  })
  it('nodeStyle nuit : branche translucide', () => {
    const s = nodeStyle('nuit', 1, '#7c8cff')
    expect(s.fillOpacity).toBe(0.16)
    expect(s.strokeOpacity).toBe(0.9)
    expect(s.strokeWidth).toBe(1.2)
    expect(s.text).toBe('#f1f3ff')
    expect(s.glow).toBe(true)
  })
  it('nodeStyle jour : feuille blanche', () => {
    const s = nodeStyle('jour', 2, '#5b6cff')
    expect(s.fill).toBe('#ffffff')
    expect(s.fillOpacity).toBe(1)
    expect(s.strokeOpacity).toBe(0.55)
    expect(s.text).toBe('#262c3d')
    expect(s.glow).toBe(false)
  })
  it('nodeStyle nuit : feuille sans halo', () => {
    const s = nodeStyle('nuit', 3, '#7c8cff')
    expect(s.fill).toBe('#ffffff')
    expect(s.fillOpacity).toBe(0.04)
    expect(s.stroke).toBe('#7c8cff')
    expect(s.rx).toBe(8)
    expect(s.glow).toBe(false)
  })
})
