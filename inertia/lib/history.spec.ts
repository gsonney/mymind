import { describe, expect, it } from 'vitest'
import type { MapDocument } from '#shared/map_document'
import { History, type Snapshot } from './history'

function snap(title: string, selection: string | null = null): Snapshot {
  const doc = { title } as unknown as MapDocument
  return { doc, selection }
}

describe('History', () => {
  it('undo restaure le snapshot poussé, redo le rétablit', () => {
    const h = new History()
    h.push(snap('A'))
    const back = h.undo(snap('B'))
    expect(back).toEqual(snap('A'))
    expect(h.canUndo).toBe(false)
    expect(h.canRedo).toBe(true)
    const forward = h.redo(snap('A'))
    expect(forward).toEqual(snap('B'))
    expect(h.canRedo).toBe(false)
    expect(h.canUndo).toBe(true)
  })

  it('un push après undo vide la pile rétablir', () => {
    const h = new History()
    h.push(snap('A'))
    h.undo(snap('B'))
    expect(h.canRedo).toBe(true)
    h.push(snap('C'))
    expect(h.canRedo).toBe(false)
    expect(h.redo(snap('X'))).toBeNull()
  })

  it('la limite évince le snapshot le plus ancien', () => {
    const h = new History(3)
    h.push(snap('1'))
    h.push(snap('2'))
    h.push(snap('3'))
    h.push(snap('4'))
    expect(h.undo(snap('cur'))).toEqual(snap('4'))
    expect(h.undo(snap('cur'))).toEqual(snap('3'))
    expect(h.undo(snap('cur'))).toEqual(snap('2'))
    expect(h.canUndo).toBe(false)
    expect(h.undo(snap('cur'))).toBeNull()
  })

  it('undo sur une pile vide renvoie null', () => {
    const h = new History()
    expect(h.canUndo).toBe(false)
    expect(h.undo(snap('B'))).toBeNull()
  })

  it('la limite par défaut est de 200', () => {
    const h = new History()
    for (let i = 0; i < 201; i++) h.push(snap(String(i)))
    let count = 0
    while (h.undo(snap('cur'))) count++
    expect(count).toBe(200)
  })

  it('la sélection voyage avec le snapshot', () => {
    const h = new History()
    h.push(snap('A', 'node-1'))
    const back = h.undo(snap('B', 'node-2'))
    expect(back?.selection).toBe('node-1')
    expect(h.redo(snap('A', 'node-1'))?.selection).toBe('node-2')
  })

  it('clear vide les deux piles', () => {
    const h = new History()
    h.push(snap('A'))
    h.undo(snap('B'))
    h.clear()
    expect(h.canUndo).toBe(false)
    expect(h.canRedo).toBe(false)
  })
})
