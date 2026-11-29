export type WidthOf = (text: string, font: string) => number

export const NODE_METRICS: Record<
  0 | 1 | 2,
  { font: string; padX: number; minH: number; lineH: number }
> = {
  0: { font: "600 18.5px 'Space Grotesk'", padX: 26, minH: 50, lineH: 24 },
  1: { font: "600 15.5px 'Space Grotesk'", padX: 16, minH: 35, lineH: 21 },
  2: { font: "400 13.75px 'Inter'", padX: 12, minH: 29, lineH: 19 },
}

export const MAX_TEXT_W = 286

export interface Measured {
  lines: string[]
  w: number
  h: number
}

const NBSP = ' '

function wrapParagraph(par: string, font: string, widthOf: WidthOf): string[] {
  const lines: string[] = []
  let cur = ''
  const push = () => {
    lines.push(cur)
    cur = ''
  }
  for (const word of par.split(' ')) {
    if (word === '') continue
    const candidate = cur ? `${cur} ${word}` : word
    if (widthOf(candidate, font) <= MAX_TEXT_W) {
      cur = candidate
      continue
    }
    if (cur) push()
    if (widthOf(word, font) <= MAX_TEXT_W) {
      cur = word
      continue
    }
    // mot trop large : coupe par caractères (points de code, emoji intacts)
    for (const ch of Array.from(word)) {
      if (cur && widthOf(cur + ch, font) > MAX_TEXT_W) push()
      cur += ch
    }
  }
  if (cur || lines.length === 0) push()
  return lines
}

export function measureNode(text: string, depth: number, widthOf: WidthOf): Measured {
  const m = NODE_METRICS[Math.min(Math.max(depth, 0), 2) as 0 | 1 | 2]
  const lines = (text === '' ? NBSP : text)
    .split('\n')
    .flatMap((p) => (p.trim() === '' ? [NBSP] : wrapParagraph(p, m.font, widthOf)))
  const textW = Math.max(...lines.map((l) => widthOf(l, m.font)))
  return {
    lines,
    w: Math.ceil(textW) + 2 * m.padX,
    h: Math.max(m.minH, lines.length * m.lineH + (m.minH - m.lineH)),
  }
}

let cached: WidthOf | null = null

/** Mesure via canvas 2D (navigateur uniquement ; ne pas appeler à l'import). */
export function canvasWidthOf(): WidthOf {
  if (cached) return cached
  const ctx = document.createElement('canvas').getContext('2d')!
  cached = (text, font) => {
    ctx.font = font
    return ctx.measureText(text).width
  }
  return cached
}
