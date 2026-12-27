import { describe, expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { barText } from '../hooks/draw'
import { fitFlow } from '../hooks/flow-layout'
import { parseFlow } from '../hooks/flow-parse'
import { fitColumns, parseBlocks, readChart, spansOf, splitCells } from '../hooks/parse'
import { ROLES, THEMES, pastelInks, toneOf } from '../hooks/theme'

const TABLE = '| Area | Checks | State |\n|---|---|---|\n| Forms | 12 | done |\n| Uploads | 1,204 | blocked |'
const REPLY = `Here is where it stands.\n\n${TABLE}\n\n- ${'a long point about one thing '.repeat(3)}\n- ${'a long point about another '.repeat(3)}\n\n\`\`\`sh\nls\n\n# | a | b |\n\`\`\`\n\nDone.`

const kinds = (text: string) => parseBlocks(text).map(b => b.kind)
const texts = (text: string) => parseBlocks(text).map(b => (b.kind === 'markdown' ? b.text : b.kind))

describe('parse', () => {
  test('a reply splits into paragraphs, a table, long items and a fence kept whole', () => {
    expect(kinds(REPLY)).toEqual(['markdown', 'table', 'markdown', 'markdown', 'code', 'markdown'])
    expect(parseBlocks(REPLY)[4]).toEqual({ kind: 'code', lang: 'sh', code: 'ls\n\n# | a | b |' })
    expect(kinds('```mermaid\nflowchart TD\n a --> b\n```')).toEqual(['flow'])
    expect(kinds('```mermaid\nsequenceDiagram\n A->>B: hi\n```')).toEqual(['markdown'])
  })

  test('a short list stays together, and a nested one stays with its item', () => {
    expect(texts('- one\n- two\n- three')).toEqual(['- one\n- two\n- three'])
    const long = 'x'.repeat(80)
    expect(texts(`- ${long}\n  - inner\n\n  more\n- ${long}`)).toEqual([`- ${long}\n  - inner\n\n  more`, `- ${long}`])
  })

  test('numbers line up right, and a pipe in code or escaped is text', () => {
    const [b] = parseBlocks(TABLE)
    expect(b?.kind === 'table' && b.table.align).toEqual(['left', 'right', 'left'])
    expect(splitCells('| `a|b` | c\\|d | |')).toEqual(['`a|b`', 'c|d', ''])
  })

  test('text with a pipe and no divider is not a table', () => {
    expect(kinds('a | b\nc | d')).toEqual(['markdown'])
  })

  test('reads a pie and one row of bars, and leaves the rest to the engine', () => {
    expect(readChart('pie title Spend\n "Build" : 40\n "Test" : 60')).toEqual({ title: 'Spend', unit: 'share', bars: [{ label: 'Build', value: 40 }, { label: 'Test', value: 60 }] })
    expect(readChart('xychart-beta\n title "Runs"\n x-axis [Mon, "Tue, am"]\n y-axis "Count" 0 --> 9\n bar [3, 9]')?.bars).toEqual([{ label: 'Mon', value: 3 }, { label: 'Tue, am', value: 9 }])
    expect(readChart('xychart-beta\n x-axis [a, b]\n bar [1, 2]\n line [1, 2]')).toBeNull()
    expect(readChart('xychart-beta\n x-axis [a, b]\n bar [1, -2]')).toBeNull()
    expect(readChart('flowchart TD\n a --> b')).toBeNull()
  })

  test('columns keep their width when they fit, share when they do not, and give up when too many', () => {
    const table = { header: ['a', 'b'], rows: [['x', 'y'.repeat(90)]], align: ['left', 'left'] as ('left')[] }
    expect(fitColumns(table, 100)).toEqual([3, 90])
    expect(fitColumns(table, 50)).toEqual([3, 47])
    const many = { header: Array(9).fill('h'), rows: [Array(9).fill('z'.repeat(40))], align: Array(9).fill('left') }
    expect(fitColumns(many, 60)).toBeNull()
  })

  test('only a cell that is a status alone gets its colour', () => {
    expect(toneOf('done')).toBe('good')
    expect(toneOf('Blocked')).toBe('bad')
    expect(toneOf('needs you')).toBe('wait')
    expect(toneOf('done by Friday')).toBeNull()
    expect(toneOf('0')).toBeNull()
    expect(spansOf('see `x` and **y**').map(s => s.kind)).toEqual(['plain', 'code', 'plain', 'bold'])
    expect(barText(0.5, 8)).toBe('████')
    expect(barText(1 / 16, 2)).toBe('▏')
  })
})

function world(on: On) {
  mock.store(on)
  const asked: string[] = []
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('command.register', ($, e) => ({ value: { command: e.name } }))
  on('ui.render', { component: 'AssistantMessage' }, ($, e) => {
    asked.push(e.props.text)
    const { Box, Button, Text } = $.ui.resolve(e)
    return (
      <Box>
        <Text>{e.props.text}</Text>
        <Button key="copy-0" label="Copy" plain onPress={() => undefined} />
      </Box>
    )
  })
  return { asked }
}

const CHART = `flowchart LR
 code["Your app's code"] --> scan[Rust scanner] --> map[Map of pages]
 map --> eng[Rust engine]
 req[You type a request] --> eng
 eng --> ok{Clear and safe?}
 ok -->|Yes| open[Cursor opens the form]
 ok -->|Changes data| ask[Asks you first]
 ok -- Not clear --> which[Asks which one]`

describe('flowchart', () => {
  test('reads shapes, chains, groups and both ways to write a label', () => {
    const f = parseFlow(CHART)!
    expect(f.nodes.map(n => n.text)).toEqual(["Your app's code", 'Rust scanner', 'Map of pages', 'Rust engine', 'You type a request', 'Clear and safe?', 'Cursor opens the form', 'Asks you first', 'Asks which one'])
    expect(f.links.map(l => l.label).filter(Boolean)).toEqual(['Yes', 'Changes data', 'Not clear'])
    expect(f.nodes.find(n => n.id === 'ok')?.isChoice).toBe(true)
    expect(parseFlow('graph TD; a & b -.-> c([End]); c --- d')?.links.map(l => [l.from, l.to, l.isDotted, l.hasHead])).toEqual([['a', 'c', true, true], ['b', 'c', true, true], ['c', 'd', false, false]])
    expect(parseFlow('flowchart TD\n subgraph one\n a --> b\n end')).toBeNull()
    expect(parseFlow('sequenceDiagram')).toBeNull()
  })

  test('a long name stays whole, and a chain runs level', () => {
    const p = fitFlow(parseFlow('flowchart LR\n a[Truncate, then createCleanBuffer.push merges redraws] --> b[rawLines] --> c[LogLine calls classifyLogLine on it] --> d[Draw]')!, 130)!
    expect(p.boxes.flatMap(b => b.lines).join(' ')).toContain('createCleanBuffer.push')
    expect(new Set(p.cells.map(c => c.y)).size).toBe(1)
  })

  test('it turns to run down the page when it is too wide to run across', () => {
    const f = parseFlow(CHART)!
    const wide = fitFlow(f, 200)!
    const thin = fitFlow(f, 90)!
    expect(wide.width <= 200 && thin.width <= 90).toBe(true)
    expect(wide.cells.some(c => c.glyph === '►')).toBe(true)
    expect(thin.cells.some(c => c.glyph === '▼')).toBe(true)
  })

  test('on 400 made-up charts, each line starts at its box, ends at its box and crosses none', () => {
    let seed = 7
    const rand = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n
    let drawn = 0
    for (let k = 0; k < 400; k++) {
      const n = 2 + rand(8)
      const links = new Set<string>()
      for (let i = 1; i < n; i++) links.add(`n${rand(i)} -->${rand(3) === 0 ? '|some words|' : ''} n${i}`)
      for (let i = rand(4); i > 0; i--) links.add(`n${rand(n)} --> n${rand(n)}`)
      const f = parseFlow(`flowchart ${k % 2 ? 'LR' : 'TD'}\n${[...links].join('\n')}`)!
      const p = fitFlow(f, 160)
      if (!p) continue
      drawn++
      const line = new Map(p.cells.map(c => [`${c.x},${c.y}`, c]))
      const beside = (b: (typeof p.boxes)[number]) => p.cells.filter(c => ((c.x === b.x - 1 || c.x === b.x + b.width) && c.y >= b.y && c.y < b.y + b.height) || ((c.y === b.y - 1 || c.y === b.y + b.height) && c.x >= b.x && c.x < b.x + b.width))
      for (const b of p.boxes) {
        for (const c of p.cells) expect(c.x >= b.x && c.x < b.x + b.width && c.y >= b.y && c.y < b.y + b.height).toBe(false)
        for (const o of p.boxes) if (o !== b) expect(b.x < o.x + o.width && o.x < b.x + b.width && b.y < o.y + o.height && o.y < b.y + b.height).toBe(false)
        const heads = beside(b).filter(c => '►▼▲◄'.includes(c.glyph)).length
        if (f.links.some(l => l.to === b.id)) expect(heads).toBeGreaterThan(0)
        if (f.links.some(l => l.from === b.id)) expect(beside(b).some(c => c.from === b.id)).toBe(true)
      }
      // No loose ends: every cell of line touches another, or a box.
      for (const c of p.cells) {
        const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, y]) => line.has(`${c.x + x!},${c.y + y!}`))
        expect(near || p.boxes.some(b => beside(b).includes(c))).toBe(true)
      }
    }
    expect(drawn).toBeGreaterThan(300)
  })
})

describe('drawing', () => {
  const mount = ($: Parameters<Parameters<typeof test>[1]>[0], text: string, columns = 120) =>
    $.ui.mount({ plugin: 'roomy', surface: 'terminal', component: 'AssistantMessage', requestId: 'm', viewport: { columns, rows: 40 }, props: { text, isFirstOfReply: true } } as never)

  test('pastel rows take turns, meet in a seam of both colours, and hold every cell', async ($, on) => {
    world(on)
    const msg = await mount($, TABLE)
    const [a, b] = THEMES.aurora.pastel.rows
    expect((await msg.find({ key: 'table-0-row-0' }))?.props.backgroundColor).toBe(a)
    expect((await msg.find({ key: 'table-0-row-1' }))?.props.backgroundColor).toBe(b)
    const drawn = JSON.stringify(await msg.drawn())
    expect(drawn).toContain(`"color":"${a}","backgroundColor":"${b}"`)
    for (const cell of ['Forms', '1,204', 'blocked']) expect(drawn).toContain(cell)
    expect(await msg.find({ key: 'table-0-frame' })).toBeUndefined()
  })

  test('every word on a pastel is black, 7 to 1 or better', () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
    }
    const ratio = (x: string, y: string) => (Math.max(lum(x), lum(y)) + 0.05) / (Math.min(lum(x), lum(y)) + 0.05)
    for (const t of Object.values(THEMES)) {
      const ink = pastelInks(t)
      // Black and nothing else, header and status labels too.
      expect([ink.text, ink.name, ink.code, ink.label, ink.onTone]).toEqual(Array(5).fill('#000000'))
      for (const fill of [...t.pastel.rows, t.pastel.head, ...Object.values(ink.tones), ...Object.values(ROLES)]) expect(ratio('#000000', fill)).toBeGreaterThan(7)
    }
  })

  test('the airy table draws framed with a filled header; the engine draws the rest, each button its own key', async ($, on) => {
    const { asked } = world(on)
    await $.command.run({ command: 'tables', args: 'airy' } as never)
    const msg = await mount($, REPLY)
    expect((await msg.find({ key: 'table-1-frame' }))?.props.borderStyle).toBe('round')
    expect((await msg.find({ key: 'table-1-head' }))?.props.backgroundColor).toBe('#5fd7d7')
    expect(asked.some(t => t.includes('| Area |'))).toBe(false)
    expect(await msg.find({ key: 'copy-0~0' })).toBeDefined()
    expect(await msg.find({ key: 'copy-0~5' })).toBeDefined()
    expect(await msg.find({ key: 'code-4-copy' })).toBeDefined()
  })

  test('a table too wide for the terminal turns into cards and keeps every cell', async ($, on) => {
    world(on)
    const wide = `| A | B | C | D |\n|---|---|---|---|\n| ${['one', 'two', 'three', 'four'].map(w => `${w} `.repeat(12)).join('|')} |`
    const msg = await mount($, wide, 48)
    expect(await msg.find({ key: 'table-0-card-0' })).toBeDefined()
    const drawn = JSON.stringify(await msg.drawn())
    for (const w of ['one', 'two', 'three', 'four']) expect(drawn).toContain(w)
  })

  test('/tables sets theme and variant together, and says so for a word it does not know', async ($, on) => {
    world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    const msg = await mount($, TABLE)
    await $.command.run({ command: 'tables', args: 'sunset cards' } as never)
    expect(await msg.find({ key: 'table-0-card-1' })).toBeDefined()
    const said = await $.command.run({ command: 'tables', args: 'neon' } as never)
    expect(JSON.stringify(said)).toContain('No theme or variant called neon')
  })

  test('long code folds, opens on a click, and copies whole', async ($, on) => {
    world(on)
    const copied: string[] = []
    on('ui.copy', ($, e) => {
      copied.push(e.text)
      return { value: { isCopied: true } } as never
    })
    on('ui.toast', () => ({ value: undefined }) as never)
    const code = Array.from({ length: 40 }, (_, i) => `const line${i} = ${i}`).join('\n')
    const msg = await mount($, `\`\`\`ts\n${code}\n\`\`\``)
    expect(JSON.stringify(await msg.drawn())).toContain('16 more lines')
    expect(JSON.stringify(await msg.drawn())).not.toContain('line39')
    await msg.press({ key: 'code-0-fold' })
    expect(JSON.stringify(await msg.drawn())).toContain('line39')
    await msg.press({ key: 'code-0-copy' })
    expect(copied).toEqual([code])
  })

  test('a flowchart draws here, and one too knotted for clear lines becomes a list of steps', async ($, on) => {
    const { asked } = world(on)
    const msg = await mount($, `\`\`\`mermaid\n${CHART}\n\`\`\``, 200)
    expect(await msg.find({ key: 'flow-0-chart' })).toBeDefined()
    expect(asked).toEqual([])
    const twice = await $.ui.mount({ plugin: 'roomy', surface: 'terminal', component: 'AssistantMessage', requestId: 'm2', viewport: { columns: 100, rows: 40 }, props: { text: '```mermaid\nflowchart LR\n a[One] --> b[Two]\n a --> b\n```', isFirstOfReply: true } } as never)
    expect(JSON.stringify(await twice.find({ key: 'flow-0-list' }))).toContain('Two')
  })

  test('a chart draws a bar for each value', async ($, on) => {
    world(on)
    const msg = await mount($, '```mermaid\npie title Spend\n "Build" : 30\n "Test" : 70\n```')
    expect(await msg.find({ key: 'chart-0-bar-1' })).toBeDefined()
    expect(JSON.stringify(await msg.drawn())).toContain('70%')
  })

  test('one plain paragraph is left to the engine', async ($, on) => {
    world(on)
    expect(await (await mount($, 'Hello.')).find({ key: 'roomy' })).toBeUndefined()
  })
})
