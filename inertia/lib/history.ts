import type { MapDocument } from '#shared/map_document'

export interface Snapshot {
  doc: MapDocument
  selection: string | null
}

export class History {
  private past: Snapshot[] = []
  private future: Snapshot[] = []
  private readonly limit: number

  constructor(limit = 200) {
    this.limit = limit
  }

  push(before: Snapshot): void {
    this.past.push(before)
    if (this.past.length > this.limit) this.past.shift()
    this.future = []
  }

  undo(current: Snapshot): Snapshot | null {
    const previous = this.past.pop()
    if (!previous) return null
    this.future.push(current)
    return previous
  }

  redo(current: Snapshot): Snapshot | null {
    const next = this.future.pop()
    if (!next) return null
    this.past.push(current)
    return next
  }

  get canUndo(): boolean {
    return this.past.length > 0
  }

  get canRedo(): boolean {
    return this.future.length > 0
  }

  clear(): void {
    this.past = []
    this.future = []
  }
}
