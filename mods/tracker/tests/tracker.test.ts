import { describe, expect, test } from 'claude-code/testing'

import { gradient, openByDefault, parseTracker, progressOf, splitRight } from '../hooks/parse'

const FENCE = [
  '● **Avatar Polish · 24 Colours & Ink Text**                    3 / 3 done · 100%',
  '████████████████████████',
  'Live on example.com · sha deb5ce4 · 24 tones · 2m 8s',
  '',
  '● 1. Expand to 24 colours with app ink text                  [24 tones ✓]',
  '● 2. Run tests, lint & typecheck                             [4/4 · 0 errs ✓]',
  '● 3. Commit, push & deploy to production                     [live · deb5ce4 ✓]',
  '     Committed (deb5ce4), pushed to origin/main in 2m 8s.',
].join('\n')

describe('tracker parse', () => {
  test('reads header, metrics, steps and detail', () => {
    const t = parseTracker(FENCE)!
    expect(t.title).toBe('Avatar Polish · 24 Colours & Ink Text')
    expect(t.metrics).toBe('Live on example.com · sha deb5ce4 · 24 tones · 2m 8s')
    expect(t.steps.length).toBe(3)
    expect(t.steps[1]!.badge).toBe('4/4 · 0 errs ✓')
    expect(t.steps[2]!.detail).toEqual(['Committed (deb5ce4), pushed to origin/main in 2m 8s.'])
    expect(progressOf(t)).toEqual({ done: 3, total: 3, percent: 100 })
    expect(openByDefault(t.steps)).toBe(2)
  })

  test('counts from the steps when the header has no count', () => {
    const t = parseTracker('◐ Ship it\n● 1. Build | ok\n◐ 2. Test | running\n  vitest\n○ 3. Deploy | queued')!
    expect(progressOf(t)).toEqual({ done: 1, total: 3, percent: 33 })
    expect(t.steps[2]!.status).toBe('queued')
    expect(openByDefault(t.steps)).toBe(1)
  })

  test('refuses text with no steps', () => {
    expect(parseTracker('just code')).toBe(null)
  })

  test('splits right side three ways', () => {
    expect(splitRight('a b  [x]')).toEqual({ left: 'a b', right: 'x' })
    expect(splitRight('a b | x y')).toEqual({ left: 'a b', right: 'x y' })
    expect(splitRight('a b    x y')).toEqual({ left: 'a b', right: 'x y' })
  })

  test('gradient ends on its stops', () => {
    expect(gradient(['#000000', '#ffffff'], 0)).toBe('#000000')
    expect(gradient(['#000000', '#ffffff'], 1)).toBe('#ffffff')
  })
})
