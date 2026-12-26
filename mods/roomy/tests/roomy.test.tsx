import { describe, expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { barText } from '../hooks/draw'
import { fitColumns, parseBlocks, readChart, spansOf, splitCells } from '../hooks/parse'
import { THEMES, pastelInks, toneOf } from '../hooks/theme'

const TABLE = '| Area | Checks | State |\n|---|---|---|\n| Forms | 12 | done |\n| Uploads | 1,204 | blocked |'
const REPLY = `Here is where it stands.\n\n${TABLE}\n\n- ${'a long point about one thing '.repeat(3)}\n- ${'a long point about another '.repeat(3)}\n\n\`\`\`sh\nls\n\n# | a | b |\n\`\`\`\n\nDone.`

const kinds = (text: string) => parseBlocks(text).map(b => b.kind)
const texts = (text: string) => parseBlocks(text).map(b => (b.kind === 'markdown' ? b.text : b.kind))

describe('parse', () => {
  test('a reply splits into paragraphs, a table, long items and a fence kept whole', () => {
    expect(kinds(REPLY)).toEqual(['markdown', 'table', 'markdown', 'markdown', 'code', 'markdown'])
    expect(parseBlocks(REPLY)[4]).toEqual({ kind: 'code', lang: 'sh', code: 'ls\n\n# | a | b |' })
    expect(kinds('```mermaid\nflowchart TD\n a --> b\n```')).toEqual(['markdown'])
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

  test('every theme reads on its pastels: 4.5 to 1 or better', () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
    }
    const ratio = (x: string, y: string) => (Math.max(lum(x), lum(y)) + 0.05) / (Math.min(lum(x), lum(y)) + 0.05)
    for (const t of Object.values(THEMES)) {
      const ink = pastelInks(t)
      expect(new Set([ink.text, ink.name, ink.code]).size).toBe(1)
      for (const row of t.pastel.rows) for (const c of [ink.text, ink.name, ink.label]) expect(ratio(c, row)).toBeGreaterThan(4.5)
      expect(ratio('#ffffff', t.pastel.deep)).toBeGreaterThan(4.5)
      for (const c of Object.values(ink.tones)) expect(ratio('#ffffff', c)).toBeGreaterThan(4.5)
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
