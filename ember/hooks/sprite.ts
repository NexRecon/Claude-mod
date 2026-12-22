import type { Mood } from '../types'

export const COLUMNS = 12
const PIXELS = `
..H....H....
..GGGGGG....
.GKGGGGKG...
.GGGggGGG...
R.GYYYYG.R..
RRGYYYYGRR..
..GYYYYGgg..
..gg..gg....`.trim().split('\n')

const COLORS: Record<string, string> = {
  H: '#ffb84d', G: '#4fc3a1', g: '#2e8b73', K: '#1b1b2f', W: '#ffffff', Y: '#ffe29a', R: '#f2777a',
  F: '#ff7a1a', f: '#ffd23f', E: '#ff3860', A: '#00f0ff', M: '#ff2bd6', Z: '#9fb4ff', V: '#ff4f81', T: '#f4f4f4',
}

/** The sprite as rows of colors, one per pixel; undefined is see-through. */
export function pixels(mood: Mood, tick: number, isMuted: boolean): (string | undefined)[][] {
  const grid = PIXELS.map(row => [...row])
  const set = (y: number, x: number, text: string) =>
    [...text].forEach((c, i) => {
      if (c !== ' ') grid[y]![x + i] = c
    })
  const eyes = (left: string, right = left) => (set(2, 2, left), set(2, 7, right))
  const isOdd = tick % 2 === 1

  if (mood === 'idle' && tick % 9 === 8) eyes('g')
  if (mood === 'work') set(5, 10, isOdd ? 'F' : 'f')
  if (mood === 'alert') for (const y of [0, 1, 3]) set(y, 10, isOdd ? 'F' : 'E')
  if (mood === 'party') {
    set(tick % 3, 0, 'M')
    set((tick + 1) % 3, 10, 'A')
    set((tick + 2) % 4, 11, 'f')
  }
  if (mood === 'dizzy') isOdd ? eyes('W', 'K') : eyes('K', 'W')
  if (mood === 'sleep') {
    eyes('g')
    set(tick % 4 < 2 ? 0 : 1, 10, 'Z')
  }
  if (mood === 'love') {
    set(0, 9, 'V V')
    set(1, 9, 'VVV')
    set(2, 10, 'V')
  }
  if (isMuted) set(3, 3, 'TTTT')

  return grid.map(row => row.map(c => COLORS[c]))
}

export type Run = { text: string; color?: string; backgroundColor?: string }

/** Two pixel rows make one text row: the glyph is the upper or lower half of the cell. */
export function textRows(grid: (string | undefined)[][]): Run[][] {
  const rows: Run[][] = []
  for (let y = 0; y < grid.length; y += 2) {
    const row: Run[] = []
    grid[y]!.forEach((up, x) => {
      const low = grid[y + 1]![x]
      const cell: Run = up
        ? { text: up === low ? '█' : '▀', color: up, backgroundColor: up === low ? undefined : low }
        : { text: low ? '▄' : ' ', color: low }
      const last = row.at(-1)
      const isSame = last?.color === cell.color && last?.backgroundColor === cell.backgroundColor && last?.text.at(-1) === cell.text
      if (last && isSame) last.text += cell.text
      else row.push(cell)
    })
    rows.push(row)
  }
  return rows
}

/** The mouth, in text cells. */
export const isMouth = (x: number, y: number) => y === 1 && x >= 3 && x <= 6
