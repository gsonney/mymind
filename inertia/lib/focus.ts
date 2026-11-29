/** Un clic souris sur un bouton du chrome ne doit pas garder le focus : les raccourcis clavier doivent continuer à marcher. */
export function shouldRefocusCanvas(event: Pick<MouseEvent, 'detail' | 'target'>): boolean {
  if (event.detail === 0) return false // activation au clavier : le focus reste où il est
  const target = event.target
  return target instanceof Element && !!target.closest('button, [role="menuitem"]')
}

/** Redonne le focus au conteneur du canevas, sauf si un champ de saisie vient de le prendre. */
export function focusCanvas(root: ParentNode = document): void {
  const active = document.activeElement
  if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) return
  const canvas = root.querySelector<HTMLElement>('.map-canvas')
  canvas?.focus({ preventScroll: true })
}
