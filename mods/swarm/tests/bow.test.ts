import { describe, expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import type { SwarmActor, SwarmEvent } from '../types'
import { QUIET_MS } from '../hooks/curtain'
import { sinceAct } from '../hooks/events'
import { ONE_CALL, doing, drawFold, drawScene, lineUp, phaseOf } from '../hooks/finale'

const crew = (n: number): SwarmActor[] => Array.from({ length: n }, (_, i) => ({ id: `a${i}`, type: `kind-${i % 5}`, title: `Job ${i}`, status: 'done' }))
const words = (cells: string): Uint32Array => new Uint32Array(Uint8Array.from(atob(cells), ch => ch.charCodeAt(0)).buffer)

describe('the show', () => {
  test('it folds, plays, rests, and comes back for one more', () => {
    expect(phaseOf('finale', 0)).toMatchObject({ stage: 'fold', fold: 0 })
    expect(phaseOf('finale', ONE_CALL).stage).toBe('scene')
    const still = [...Array(200).keys()].map(s => phaseOf('finale', s * 1000)).filter(p => p.isStill)
    expect(still.length).toBeGreaterThan(60)
    for (const p of still) expect(p.left > 0 && p.left <= 30_000).toBe(true)
    expect(phaseOf('bye', 0).stage).toBe('scene')
    expect(phaseOf('bye', 4_500).stage).toBe('unfold')
    expect(phaseOf('bye', 9_000).stage).toBe('over')
  })

  test('everyone waves, then everyone is bowed at the same moment, then they cheer', () => {
    const all = (t: number): string[] => [-1, -0.5, 0, 0.5, 1].map(far => doing(t, far).move)
    expect(new Set(all(2_000))).toEqual(new Set(['wave']))
    expect(new Set(all(5_200))).toEqual(new Set(['bow']))
    expect([-1, 0, 1].some(far => doing(7_000, far).hop > 0)).toBe(true)
  })

  test('the crew stands inside the stage and clear of each other, for any count and size', () => {
    for (const [columns, rows] of [[48, 18], [58, 24], [76, 34], [110, 36]] as const) {
      for (const n of [1, 2, 5, 9, 22, 60]) {
        const { spots, lead, ground, size } = lineUp(columns, rows, crew(n))
        expect(spots.length > 0 && spots.length <= n).toBe(true)
        expect(ground).toBeGreaterThan(10)
        const wide = { tiny: 5, small: 8, full: 12 }[size]
        for (const s of spots) {
          expect(s.x - wide / 2 >= 0 && s.x + wide / 2 <= columns && s.y < lead.y).toBe(true)
          for (const o of spots) if (o !== s && o.row === s.row) expect(Math.abs(o.x - s.x)).toBeGreaterThanOrEqual(wide)
        }
      }
    }
  })

  test('every frame is a whole picture, and a still one stays the same', () => {
    for (let t = 0; t < 20_000; t += 700) for (const kind of ['finale', 'bye'] as const) expect(words(drawScene({ columns: 60, rows: 24, kind, t, cast: crew(7) })).length).toBe(60 * 24 * 3)
    const at = (t: number) => drawScene({ columns: 60, rows: 24, kind: 'finale', t, cast: crew(7), isStill: true })
    expect(at(50_000)).toBe(at(58_000))
    expect(words(drawFold({ columns: 60, rows: 24, cells: [], fold: 0.5 })).length).toBe(60 * 24 * 3)
  })

  test('who finished before a run began is gone from it, until written to again', () => {
    const ev = (at: number, kind: SwarmEvent['kind'], id: string): SwarmEvent => ({ at, kind, id, text: '' })
    const list = [ev(1, 'start', 'a'), ev(2, 'done', 'a'), ev(3, 'tool', 'main'), ev(10, 'start', 'b')]
    expect(sinceAct(list, 0)).toBe(list)
    expect(sinceAct(list, 10).map(e => e.id)).toEqual(['b'])
    expect(sinceAct([...list, ev(12, 'message', 'a')], 10).map(e => e.id)).toEqual(['a', 'a', 'b', 'a'])
  })
})

const PANE = { title: 'Swarm', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 56 } }
type Engine = Parameters<Parameters<typeof test>[1]>[0]

function world(on: On) {
  mock.env(on, {})
  const blits: string[] = []
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('command.register', ($, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: { isPlaced: true } }) as never)
  on('ui.panes', () => ({ value: [{ id: 'swarm', title: 'Swarm', isShown: true, isFocused: false, isPlaced: true }] }) as never)
  on('ui.blit', ($, e) => {
    blits.push(e.key)
    return { value: {} } as never
  })
  on('agent.spawn', ($, e) => ({ model: 'claude-opus-5-6', agentId: `id-${e.description}` }))
  on('tool.call', () => ({ result: 'ok' }) as never)
  on('tool.register', ($, e) => ({ value: { tool: `mcp__swarm__${e.name}` } }) as never)
  on('turn.start', ($, e) => ({ turnId: e.turnId }) as never)
  on('turn.complete', () => ({ text: '' }))
  return { clock: mock.clock(on, { now: 1_000_000 }), blits }
}
const pane = ($: Engine) => $.ui.mount({ plugin: 'swarm', surface: 'terminal', component: 'Pane', requestId: 'swarm', props: PANE } as never)
const spawn = ($: Engine, description: string) => $.agent.spawn({ prompt: 'x', description, subagentType: 'Explore', tool_use_id: `t-${description}`, background: true, fork: false } as never)
const finish = ($: Engine, description?: string) => $.turn.complete({ reason: 'answer', answer: 'ok', durationMs: 1, turnId: 't', isAborted: false, ...(description ? { agentId: `id-${description}` } : {}) } as never)
const begin = ($: Engine) => $.turn.start({ text: 'next', turnId: 'u' } as never)

describe('the curtain call', () => {
  test('a minute after all is done the hive folds, and the crew takes the stage', async ($, on) => {
    const { clock, blits } = world(on)
    await begin($)
    await spawn($, 'One')
    await spawn($, 'Two')
    const view = await pane($)
    await finish($, 'One')
    await clock.advance(QUIET_MS + 10_000)
    expect(await view.find({ key: 'swarm-show' })).toBeUndefined()
    await finish($, 'Two')
    // The main session is still at it, so nobody bows yet.
    await clock.advance(QUIET_MS + 10_000)
    expect(await view.find({ key: 'swarm-show' })).toBeUndefined()
    await finish($)
    await view.drawn()
    await clock.advance(QUIET_MS - 2_000)
    expect(await view.find({ key: 'hive' })).toBeDefined()
    await clock.advance(6_000)
    const drawn = JSON.stringify(await view.drawn())
    expect(await view.find({ key: 'swarm-show' })).toBeDefined()
    expect(drawn).toContain('2 agents done')
    await clock.advance(3_000)
    expect(blits.length).toBeGreaterThan(10)
  })

  test('new work sends the finished crew off, and the hive opens without them', async ($, on) => {
    const { clock } = world(on)
    await spawn($, 'One')
    await finish($, 'One')
    await finish($)
    const view = await pane($)
    await clock.advance(QUIET_MS + 6_000)
    expect(await view.find({ key: 'swarm-show' })).toBeDefined()
    await begin($)
    await spawn($, 'Three')
    expect(JSON.stringify(await view.drawn())).toContain('says goodbye')
    await clock.advance(8_000)
    const drawn = JSON.stringify(await view.drawn())
    expect(await view.find({ key: 'swarm-show' })).toBeUndefined()
    expect(drawn).toContain('1 working')
    expect(drawn).not.toContain('1 done')
    await $.command.run({ command: 'swarm', args: 'all' } as never)
    expect(JSON.stringify(await view.drawn())).toContain('1 done')
  })

  test('work that goes on inside the minute keeps everyone in the hive', async ($, on) => {
    const { clock } = world(on)
    await spawn($, 'One')
    await finish($, 'One')
    await finish($)
    const view = await pane($)
    await clock.advance(QUIET_MS / 2)
    await begin($)
    await spawn($, 'Two')
    const drawn = JSON.stringify(await view.drawn())
    expect(drawn).toContain('1 working')
    expect(drawn).toContain('1 done')
  })

  test('one of the crew is a click away from its page, which the show leaves alone', async ($, on) => {
    const { clock } = world(on)
    await spawn($, 'One')
    await finish($, 'One')
    await finish($)
    const view = await pane($)
    await clock.advance(QUIET_MS + 6_000)
    const { columns, rows } = ((await view.find({ key: 'hive-show' })) as unknown as { props: { columns: number; rows: number } }).props
    const spot = lineUp(columns, rows, [{ id: 'id-One', type: 'Explore', title: 'One', status: 'done' }]).spots[0]!
    const hands = view as unknown as { pointer: (e: object) => Promise<void> }
    const at = { x: Math.floor(spot.x), y: Math.floor((spot.y - 3) / 2) }
    await hands.pointer({ type: 'move', ...at })
    expect(JSON.stringify(await view.drawn())).toContain('One · click for what it did')
    await hands.pointer({ type: 'down', button: 'left', ...at })
    expect(await view.find({ key: 'page-back' })).toBeDefined()
    // New work does not close what the person is reading.
    await begin($)
    await clock.advance(10_000)
    expect(await view.find({ key: 'page-back' })).toBeDefined()
    await view.press({ key: 'page-back' })
    expect(await view.find({ key: 'hive' })).toBeDefined()
  })

  test('Back to the hive stays there until the next run', async ($, on) => {
    const { clock } = world(on)
    await spawn($, 'One')
    await finish($, 'One')
    await finish($)
    const view = await pane($)
    await clock.advance(QUIET_MS + 6_000)
    await view.press({ key: 'show-hive' })
    expect(await view.find({ key: 'hive' })).toBeDefined()
    await clock.advance(QUIET_MS * 3)
    expect(await view.find({ key: 'swarm-show' })).toBeUndefined()
  })

  test('/swarm bow brings them out at once, and says so when nobody has finished', async ($, on) => {
    const { clock } = world(on)
    expect(JSON.stringify(await $.command.run({ command: 'swarm', args: 'bow' } as never))).toContain('Nobody has finished')
    await spawn($, 'One')
    await finish($, 'One')
    await $.command.run({ command: 'swarm', args: 'bow' } as never)
    const view = await pane($)
    await clock.advance(4_000)
    expect(await view.find({ key: 'swarm-show' })).toBeDefined()
  })

  test('files never cost the hive its picture, at any width that can hold one', async ($, on) => {
    const { clock } = world(on)
    await spawn($, 'One')
    await spawn($, 'Two')
    for (let i = 0; i < 6; i++) await $.tool.call({ tool: 'Write', file_path: `/repo/src/f${i}.ts`, content: '', agentId: 'id-One' } as never)
    await clock.settle()
    for (const bodyColumns of [56, 66, 72, 80, 88, 100, 140]) {
      const view = await $.ui.mount({ plugin: 'swarm', surface: 'terminal', component: 'Pane', requestId: 'swarm', props: { ...PANE, bodyColumns } } as never)
      expect((await view.find({ key: 'hive' }))?.type).toBe('Raster')
      await (view as unknown as { unmount: () => Promise<void> }).unmount()
    }
  })

  test('the sample run ends with the bow and the goodbye', async ($, on) => {
    const { clock } = world(on)
    await $.command.run({ command: 'swarm', args: 'demo' } as never)
    const view = await pane($)
    const seen = new Set<string>()
    for (let i = 0; i < 70; i++) {
      await clock.advance(1_000)
      const drawn = JSON.stringify(await view.drawn())
      seen.add(drawn.includes('says goodbye') ? 'bye' : drawn.includes('agents done') ? 'bow' : 'hive')
    }
    expect([...seen]).toEqual(['hive', 'bow', 'bye'])
    expect(await view.find({ key: 'hive' })).toBeDefined()
  })
})
