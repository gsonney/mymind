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

export class GitCommandError extends Error {
  constructor(
    public detail: string,
    public exitCode: number | string | undefined,
    public stderr = '',
    public stdout = ''
  ) {
    super(`Échec de la commande git : ${detail}`)
    this.name = 'GitCommandError'
  }
}
