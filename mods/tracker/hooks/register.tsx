// tracker: a ```tracker fence in a reply draws as a progress card (card.tsx). A step with detail
// lines opens on a click; the active step (or the last finished one) starts open. Only the
// newest card is drawn whole: a later one says all an earlier one did.
//
// The fence is taken out of the reply here and not left to `CodeBlock` alone: a mod that draws
// replies itself (skins) draws the fence as code, and `CodeBlock` is then never asked. For the
// same reason this mod must come before such a mod in enabledPlugins.
import { atom, memberOf, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import { trackerCard } from './card'
import { lastFence, parseTracker, splitFences } from './parse'

const flippedAtom = atom({ plugin: 'tracker', key: 'flipped' } as const, [] as number[])
const latestAtom = atom({ plugin: 'tracker', key: 'latest' } as const, '')

const toggled = (list: number[], id: number): number[] => (list.includes(id) ? list.filter(x => x !== id) : [...list, id])

export const register: Register = on => {
  // A step's text is whole before its rows settle, mid-turn replies included.
  on('turn.step', async function* ($, e, next) {
    const result = yield* next(e)
    const fence = e.agentId === undefined ? lastFence(result.answer) : null
    if (fence !== null) await update($, latestAtom, () => fence)
    return result
  })

  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    const parts = splitFences(e.props.text)
    if (!parts.some(p => p.kind === 'tracker')) return next(e)
    const ui = $.ui.resolve(e)
    const mine = memberOf(flippedAtom, e)
    const flipped = new Set(await read($, mine))
    const latest = await read($, latestAtom)
    const drawn: JSX.Element[] = []
    let card = 0
    for (const [i, part] of parts.entries()) {
      if (part.kind === 'markdown') {
        const props = { ...e.props, text: part.text, isFirstOfReply: e.props.isFirstOfReply && i === 0 }
        drawn.push(<ui.Box key={`md-${i}`}>{await next({ ...e, props })}</ui.Box>)
      } else {
        const isOld = latest !== '' && latest !== part.source
        drawn.push(trackerCard(ui, { t: part.tracker, card: card++, isOld, flipped, flip: id => void update($, mine, list => toggled(list, id)) }))
      }
    }
    return (
      <ui.Box key="tracker-message" flexDirection="column" rowGap={1}>
        {drawn}
      </ui.Box>
    )
  }).catch(($, e, next) => next(e))

  // While the reply streams, and where nothing above draws the fence.
  on('ui.render', { component: 'CodeBlock', props: { language: 'tracker' } }, async ($, e, next) => {
    const t = e.props.isClosed ? parseTracker(e.props.source) : null
    if (!t) return next(e)
    const mine = memberOf(flippedAtom, e)
    const latest = await read($, latestAtom)
    return trackerCard($.ui.resolve(e), {
      t,
      card: 0,
      isOld: latest !== '' && latest !== e.props.source.trim(),
      flipped: new Set(await read($, mine)),
      flip: id => void update($, mine, list => toggled(list, id)),
    })
  })
}
