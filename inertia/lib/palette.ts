export type ThemeName = 'nuit' | 'jour'

export interface NodeStyle {
  fill: string
  fillOpacity: number
  stroke: string
  strokeOpacity: number
  strokeWidth: number
  text: string
  rx: number
  glow: boolean
}

export const PALETTES: Record<ThemeName, string[]> = {
  nuit: ['#7c8cff', '#3ee0c5', '#ff7fa8', '#ffc35c', '#b48cff', '#5cc8ff'],
  jour: ['#5b6cff', '#12b8a0', '#f0507e', '#f2a516', '#9b5cf0', '#1e9be8'],
}

export const GLOW: Record<ThemeName, { std: number; alpha: number }> = {
  nuit: { std: 4.5, alpha: 1 },
  jour: { std: 5, alpha: 0.45 },
}

export function branchColor(theme: ThemeName, branch: number): string {
  const colors = PALETTES[theme]
  if (branch < 0) return colors[0]
  return colors[branch % colors.length]
}

/**
 * Style d'un nœud : profondeur 0 = racine (pastille), 1 = branche, ≥ 2 = feuille.
 * Racine : le fill renvoyé est un repli ; le rendu doit utiliser `url(#<theme>-rootFill)` (SvgDefs).
 * Les arêtes (toutes) reçoivent le filtre `url(#<theme>-glow)`, en plus des nœuds où `glow` est vrai.
 */
export function nodeStyle(theme: ThemeName, depth: number, color: string): NodeStyle {
  if (depth === 0) {
    return {
      fill: color,
      fillOpacity: 1,
      stroke: color,
      strokeOpacity: 0,
      strokeWidth: 0,
      text: '#ffffff',
      rx: 999,
      glow: true,
    }
  }
  if (depth === 1) {
    return theme === 'nuit'
      ? {
          fill: color,
          fillOpacity: 0.16,
          stroke: color,
          strokeOpacity: 0.9,
          strokeWidth: 1.2,
          text: '#f1f3ff',
          rx: 11,
          glow: true,
        }
      : {
          fill: color,
          fillOpacity: 1,
          stroke: color,
          strokeOpacity: 0,
          strokeWidth: 0,
          text: '#ffffff',
          rx: 11,
          glow: true,
        }
  }
  return theme === 'nuit'
    ? {
        fill: '#ffffff',
        fillOpacity: 0.04,
        stroke: color,
        strokeOpacity: 0.4,
        strokeWidth: 1,
        text: '#c9cef0',
        rx: 9,
        glow: false,
      }
    : {
        fill: '#ffffff',
        fillOpacity: 1,
        stroke: color,
        strokeOpacity: 0.55,
        strokeWidth: 1.2,
        text: '#262c3d',
        rx: 9,
        glow: false,
      }
}
