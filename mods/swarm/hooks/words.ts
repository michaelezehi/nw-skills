// Tool calls, paths and tasks as words short enough to show.
export const short = (path: string): string => path.split('/').slice(-2).join('/')

/** A tool call in a few words. */
export function sayTool(tool: string, input: Record<string, unknown>): string {
  const name = /^mcp__.*__(.+)$/.exec(tool)?.[1] ?? tool
  const target = ['file_path', 'notebook_path', 'pattern', 'query', 'url', 'skill'].map(k => input[k]).find((v): v is string => typeof v === 'string')
  const words = typeof input.description === 'string' ? input.description : target ? short(target) : ''
  return words ? (typeof input.description === 'string' ? words : `${name} ${words}`) : name
}

/** Text as a terminal may show it: no escape codes, tabs as spaces, and only so much. */
export const clean = (text: string, most: number): string => {
  // eslint-disable-next-line no-control-regex
  const plain = text.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\t/g, '  ').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, '').trim()
  return plain.length > most ? `${plain.slice(0, most)}…` : plain
}

/** The whole of a call: its command, path or question. */
export function fullOf(input: Record<string, unknown>): string {
  const say = ['command', 'file_path', 'notebook_path', 'url', 'query', 'pattern', 'skill', 'prompt'].map(k => input[k]).find((v): v is string => typeof v === 'string')
  const where = typeof input.pattern === 'string' && typeof input.path === 'string' ? `  in ${input.path}` : ''
  return say ? clean(say, 600) + where : ''
}

/** What `/swarm <task>` asks of Claude. */
export const brief = (task: string): string =>
  [
    task,
    '',
    'Work on this as a swarm: I am asking for several agents in parallel.',
    '- Split it into 2 to 6 pieces that can be done independently, each owning its own files. Say the split in one short list first.',
    '- Report the plan with the savvy-progress `progress` tool if it is there, each task title equal to the agent description you will use.',
    '- Start the independent pieces together, in one message. Keep each description under six words: it names the bee.',
    '- Tell each agent which paths it owns, what done looks like, and to report its steps with the savvy-progress `step` tool if it is there.',
    '- If a piece depends on another, start it when that one is done. If the task is too small to split, say so and do it yourself.',
    '- Read each result and its diff before you accept it, then finish with one summary.',
  ].join('\n')
