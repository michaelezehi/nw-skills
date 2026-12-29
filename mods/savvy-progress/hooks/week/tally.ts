// The past week, read off this machine: which projects were worked in, and what their commits say was
// done there. From it come the ten busiest areas and the "Have you thought of" ideas.

export const DAY_MS = 86_400_000
export const WEEK_MS = 7 * DAY_MS

export type Commit = { project: string; hash: string; subject: string }
export type Area = { project: string; area: string; count: number; /** The newest few subjects, without their prefix. */ latest: string[] }

/** The projects somebody typed in since `from`, busiest first. The first line of a cut file is dropped. */
export function projectsSince(history: string, from: number, isCut: boolean): string[] {
  const seen = new Map<string, number>()
  const lines = history.split('\n')
  for (const line of isCut ? lines.slice(1) : lines) {
    if (!line) continue
    try {
      const { project, timestamp } = JSON.parse(line) as { project?: unknown; timestamp?: unknown }
      if (typeof project === 'string' && project && typeof timestamp === 'number' && timestamp >= from) seen.set(project, (seen.get(project) ?? 0) + 1)
    } catch {
      // A line still being written.
    }
  }
  return [...seen].sort((a, b) => b[1] - a[1]).map(([project]) => project)
}

/** `git log --format=%h%x09%s` as commits of one project. */
export const commitsOf = (project: string, log: string): Commit[] =>
  log.split('\n').flatMap(line => {
    const at = line.indexOf('\t')
    return at > 0 ? [{ project, hash: line.slice(0, at), subject: line.slice(at + 1).trim() }] : []
  })

const PREFIX = /^(\w+)(?:\(([^)]+)\))?!?:\s*(.+)$/

/** The busiest areas: a project and the part of it the commit names. A commit seen in two worktrees counts once. */
export function topAreas(commits: readonly Commit[], most = 10): Area[] {
  const areas = new Map<string, Area>()
  const seen = new Set<string>()
  for (const { project, hash, subject } of commits) {
    if (seen.has(hash)) continue
    seen.add(hash)
    const [, kind = '', scope = '', text = subject] = PREFIX.exec(subject) ?? []
    const area = (scope || kind || 'other').split(/[,/]/)[0]!.trim().toLowerCase()
    const key = `${project}\t${area}`
    const known = areas.get(key) ?? { project, area, count: 0, latest: [] }
    known.count++
    if (known.latest.length < 4) known.latest.push(text)
    areas.set(key, known)
  }
  return [...areas.values()].sort((a, b) => b.count - a.count || a.area.localeCompare(b.area)).slice(0, most)
}

export const MOST_IDEA = 84

export const askFor = (areas: readonly Area[]): string =>
  [
    'These are the ten areas a small team worked on most this week, with the number of commits and a few of the newest.',
    '',
    ...areas.map((a, i) => `${i + 1}. ${a.project} / ${a.area}: ${a.count} commits. Newest: ${a.latest.join('; ')}`),
    '',
    'Write 14 ideas for what they could do next. Each one finishes the sentence "Have you thought of ..." and names the thing it is about.',
    'Build on what is listed: a gap it leaves, two areas that would work well joined, something to measure, something to show people, something to simplify or remove. Make two of them playful.',
    `One idea a line, at most ${MOST_IDEA - 14} characters, starting with a verb ending in -ing, lower case, plain words. No numbers, bullets, quotes, dashes or emoji. Only the 14 lines.`,
  ].join('\n')

/** The reply's lines as ideas, whatever it put round them. */
export const ideasFrom = (reply: string): string[] =>
  reply
    .split('\n')
    .map(l => l.replace(/^[\s\-*•\d.)"“]+/, '').replace(/^have you thought of\s*/i, '').replace(/\s*[\u2013\u2014]\s*/g, ', ').replace(/["”?.\s]+$/, '').trim())
    .filter(l => l.length > 8 && l.length <= MOST_IDEA)

const PLAIN: readonly ((a: Area) => string)[] = [
  a => `showing somebody new what ${a.area} does, start to finish`,
  a => `writing down what ${a.count} commits to ${a.area} taught you`,
  a => `using ${a.area} yourself for a day and noting every snag`,
  a => `timing the slowest part of ${a.area}`,
  a => `taking one thing out of ${a.area}`,
]

/** Ideas made without asking anybody, for when no model may be asked or none answered. */
export const plainIdeas = (areas: readonly Area[]): string[] => areas.map((a, i) => PLAIN[i % PLAIN.length]!(a)).filter(l => l.length <= MOST_IDEA)

const base = (path: string): string => path.split('/').filter(Boolean).at(-1) ?? path

/** The whole week in words, for the command. */
export function reportOf(areas: readonly Area[], ideas: readonly string[]): string {
  if (areas.length === 0) return 'No commits in the past seven days in any project you typed in.'
  const wide = Math.max(...areas.map(a => String(a.count).length))
  return [
    'Top 10 this week, by commits',
    ...areas.map((a, i) => `${String(i + 1).padStart(2)}. ${String(a.count).padStart(wide)}  ${a.area} in ${base(a.project)}`),
    '',
    'Have you thought of',
    ...ideas.map(i => `  · ${i}?`),
  ].join('\n')
}
