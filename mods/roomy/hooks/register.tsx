// roomy: a reply with room in it. Tables, simple charts and code draw here, in the theme the person
// picked; every other block goes to whatever draws replies beneath, one at a time, with a
// blank row between. List it before `skins` in enabledPlugins, which draws whole replies.
import { atom, memberOf, read, update } from 'claude-code'
import type { Register, RenderNode } from 'claude-code'

import type { ThemeName, Variant } from '../types'
import { chartBlock, codeBlock, tableBlock } from './draw'
import { flowBlock, flowList } from './flow-draw'
import { fitFlow } from './flow-layout'
import { parseBlocks } from './parse'
import { THEMES, VARIANTS } from './theme'

const themeAtom = atom({ plugin: 'roomy', key: 'theme' } as const, 'aurora' as ThemeName)
const variantAtom = atom({ plugin: 'roomy', key: 'variant' } as const, 'pastel' as Variant)

const openAtom = atom({ plugin: 'roomy', key: 'open' } as const, [] as number[])

const isTheme = (v: unknown): v is ThemeName => typeof v === 'string' && v in THEMES
const isVariant = (v: unknown): v is Variant => VARIANTS.includes(v as Variant)

/** Cells the transcript keeps for itself beside a reply, and ours at each side. */
const GUTTER = 6

/**
 * A drawing with its buttons' keys made its own: two code blocks drawn apart would each bring
 * a `copy-0`, and a surface cannot tell two buttons with one key apart.
 */
export function rekey(node: RenderNode, at: number): RenderNode {
  if (typeof node === 'string' || !node) return node
  const n = node as unknown as { type: string; props?: Record<string, unknown>; children?: RenderNode[] }
  const props = n.type === 'Button' && n.props ? { ...n.props, key: `${String(n.props.key)}~${at}` } : n.props
  return { ...n, ...(props ? { props } : {}), ...(n.children ? { children: n.children.map(c => rekey(c, at)) } : {}) } as unknown as RenderNode
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    const theme = await $.store.get('theme').catch(() => undefined)
    const variant = await $.store.get('variant').catch(() => undefined)
    if (isTheme(theme)) await update($, themeAtom, () => theme)
    if (isVariant(variant)) await update($, variantAtom, () => variant)
    await $.command
      .register({ name: 'tables', description: 'How tables and charts look: a theme, a variant, or both', argumentHint: '[aurora | ocean | sunset | forest | mono] [pastel | airy | stripes | cards]' })
      .catch(() => undefined)
    return started
  })

  on('command.run', { command: 'tables' }, async ($, e) => {
    const words = String(e.args ?? '').toLowerCase().split(/\s+/).filter(Boolean)
    const unknown = words.filter(w => !isTheme(w) && !isVariant(w))
    for (const w of unknown.length ? [] : words) {
      if (isTheme(w)) {
        await update($, themeAtom, () => w)
        await $.store.set('theme', w)
      } else if (isVariant(w)) {
        await update($, variantAtom, () => w)
        await $.store.set('variant', w)
      }
    }
    const now = `Tables are ${await read($, themeAtom)}, ${await read($, variantAtom)}.`
    const help = `Themes: ${Object.keys(THEMES).join(', ')}. Variants: ${VARIANTS.join(', ')}.`
    return { text: unknown.length ? `No theme or variant called ${unknown.join(', ')}. ${help}` : `${now} ${help}` }
  })

  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)
    const blocks = parseBlocks(e.props.text)
    if (blocks.length < 2 && (blocks[0]?.kind ?? 'markdown') === 'markdown') return next(e)
    const ui = $.ui.resolve(e)
    const theme = THEMES[await read($, themeAtom)]
    const variant = await read($, variantAtom)
    const columns = Math.max(30, (e.viewport?.columns ?? 100) - GUTTER)
    const mine = memberOf(openAtom, e)
    const open = await read($, mine)
    const drawn: JSX.Element[] = []
    for (const [i, b] of blocks.entries()) {
      if (b.kind === 'table') drawn.push(tableBlock(ui, theme, variant, b.table, columns, `table-${i}`))
      else if (b.kind === 'chart') drawn.push(chartBlock(ui, theme, b.chart, columns, `chart-${i}`))
      else if (b.kind === 'flow') {
        const picture = fitFlow(b.flow, columns)
        drawn.push(
          <ui.Box key={`flow-${i}`} flexDirection="column">
            {picture ? flowBlock(ui, theme, b.flow, picture, `flow-${i}-chart`) : flowList(ui, b.flow, columns, `flow-${i}-list`)}
            <ui.Button key={`flow-${i}-copy`} label="Copy chart" plain dimColor onPress={() => $.ui.copy({ text: b.source, surface: e.surface }).then(r => $.ui.toast(r.isCopied ? 'Copied' : 'Could not copy here'))} />
          </ui.Box>,
        )
      } else if (b.kind === 'code') {
        const { lang, code } = b
        drawn.push(
          codeBlock(
            ui,
            theme,
            {
              lang,
              code,
              isOpen: open.includes(i),
              toggle: () => void update($, mine, list => (list.includes(i) ? list.filter(x => x !== i) : [...list, i])).catch(() => undefined),
              copy: () => void $.ui.copy({ text: code, surface: e.surface }).then(r => $.ui.toast(r.isCopied ? 'Copied' : 'Could not copy here')).catch(() => undefined),
            },
            `code-${i}`,
          ),
        )
      } else {
        const props = { ...e.props, text: b.text, isFirstOfReply: e.props.isFirstOfReply && i === 0 }
        drawn.push(<ui.Box key={`block-${i}`}>{rekey((await next({ ...e, props })) as RenderNode, i) as JSX.Element}</ui.Box>)
      }
    }
    return (
      <ui.Box key="roomy" flexDirection="column" rowGap={1} paddingRight={2}>
        {drawn}
      </ui.Box>
    )
  }).catch(($, e, next) => next(e))
}
