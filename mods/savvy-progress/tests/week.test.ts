import { describe, expect, mock, test } from 'claude-code/testing'

import { setBoard, sheetOf } from '../hooks/idle/board'
import { BOARD } from '../hooks/idle/acts'
import { cutTo, newShow, paintShow } from '../hooks/idle/show'
import { MOST_IDEA, askFor, commitsOf, ideasFrom, plainIdeas, projectsSince, reportOf, topAreas } from '../hooks/week/tally'

const LOG = ['a1\tfeat(cart): keep a basket for a week', 'a2\tfix(cart): count a refund once', 'a3\tfix(cart/total): round at the end', 'b1\tdocs: say how to start', 'c1\tTidy up'].join('\n')

describe('week', () => {
  test('the history says which projects were worked in, busiest first, and a cut line is not read', () => {
    const line = (project: string, timestamp: number): string => JSON.stringify({ display: 'x', project, timestamp })
    const text = [line('/cut', 900), line('/shop', 500), line('/shop', 700), line('/shop', 800), line('/site', 800), line('/old', 100), '{"half'].join('\n')
    expect(projectsSince(text, 400, true)).toEqual(['/shop', '/site'])
    expect(projectsSince(text, 400, false)).toEqual(['/shop', '/cut', '/site'])
  })

  test('commits fall into areas by the part they name, one seen twice counts once', () => {
    const commits = [...commitsOf('/shop', LOG), ...commitsOf('/shop-worktree', 'a1\tfeat(cart): keep a basket for a week')]
    const areas = topAreas(commits)
    expect(areas.map(a => [a.area, a.count])).toEqual([['cart', 3], ['docs', 1], ['other', 1]])
    expect(areas[0]!.latest[0]).toBe('keep a basket for a week')
    expect(topAreas(commits, 1).length).toBe(1)
  })

  test('ideas come out clean whatever the reply puts round them', () => {
    const reply = ['1. adding a gift note to the basket', '- "Have you thought of timing the refund page?"', '', 'joining cart \u2014 and checkout', 'x'.repeat(200)].join('\n')
    expect(ideasFrom(reply)).toEqual(['adding a gift note to the basket', 'timing the refund page', 'joining cart, and checkout'])
    const areas = topAreas(commitsOf('/shop', LOG))
    expect(askFor(areas)).toContain('/shop / cart: 3 commits')
    for (const idea of plainIdeas(areas)) expect(idea.length <= MOST_IDEA).toBe(true)
    expect(reportOf(areas, ['timing the refund page'])).toContain(' 1. 3  cart in shop')
    expect(reportOf([], [])).toContain('No commits')
  })

  test('the board shows ideas mostly and the list now and then, and comes round between the acts', () => {
    setBoard(null)
    expect(sheetOf(5)).toBeNull()
    const quiet = newShow(4)
    for (let i = 0; i < 9; i++) {
      cutTo(quiet, 100 + i)
      expect(quiet.act).not.toBe(BOARD)
    }
    const ideas = ['adding a gift note to the basket', 'timing the refund page', 'joining cart and checkout']
    setBoard({ ideas, areas: topAreas(commitsOf('/shop', LOG)) })
    const sheets = Array.from({ length: 80 }, (_, i) => sheetOf(i * 31 + 5)!)
    expect(new Set(sheets.map(s => s.idea)).size).toBe(4)
    const lists = sheets.filter(s => !s.idea).length
    expect(lists > 8 && lists < 36).toBe(true)

    const show = newShow(4)
    const names: boolean[] = []
    for (let i = 0; i < 6; i++) {
      cutTo(show, 100 + i)
      names.push(show.act === BOARD)
    }
    expect(names).toEqual([true, false, false, true, false, false])
    for (const [w, h] of [[36, 20], [66, 44], [160, 60]] as const) {
      const on = newShow(9, 'board')
      Object.assign(on, { wipe: 0, t: 300, tick: 300 })
      expect(paintShow(on, w, h).length).toBeGreaterThan(100)
    }
    setBoard(null)
  })

  test('/week reads history and git once, asks for ideas once, and says so when told to stay off', async ($, on) => {
    mock.clock(on, { now: 10 * 86_400_000 })
    mock.store(on)
    mock.env(on, { HOME: '/home/me' })
    const history = `${JSON.stringify({ display: 'x', project: '/shop', timestamp: 9 * 86_400_000 })}\n`
    on('fs.stat', () => ({ value: { size: history.length } }) as never)
    on('fs.read', () => ({ value: history }) as never)
    const ran: string[] = []
    on('process.run', ($, e) => {
      const argv = (e as unknown as { argv: string[] }).argv
      ran.push(argv.join(' '))
      return { value: { exitCode: 0, stdout: argv.includes('config') ? 'me@example.com\n' : LOG, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } } as never
    })
    let asked = 0
    on('model.complete', () => {
      asked++
      return { value: { isAnswered: true, text: 'adding a gift note\ntiming the refund page\njoining cart and checkout\ntaking one step out of checkout', usage: {} } } as never
    })
    const say = async (args: string): Promise<string> => String(((await $.command.run({ command: 'week', args } as never)) as { text?: string }).text)
    const first = await say('')
    expect(first).toContain('cart in shop')
    expect(first).toContain('timing the refund page?')
    expect(ran.every(r => r.startsWith('git -C /shop '))).toBe(true)
    await say('')
    expect(asked).toBe(1)
    expect(await say('off')).toContain('off')
    expect(await say('nonsense')).toContain('/week')
  })
})
