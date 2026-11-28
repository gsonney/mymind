export class MapNotFoundError extends Error {
  constructor(message = 'Carte introuvable.') {
    super(message)
    this.name = 'MapNotFoundError'
  }
}

export class MapConflictError extends Error {
  constructor(public currentHash: string) {
    super('La carte a été modifiée entre-temps.')
    this.name = 'MapConflictError'
  }
}
