// Which land a piece of work belongs to.
import type { MainThread } from '../../types'

import type { ViewName } from './lands'

const TESTS = /\b(vitest|jest|pytest|playwright test|rspec|go test|cargo test|tests?|typecheck|tsc|eslint|lint|validate|check)\b/i
const SHIPS = /\bgit (push|merge|tag|commit|rebase)\b|\b(deploy|ship|rsync|docker|ssh|release|publish)\b/i
const LOOKS = /^(grep|rg|find|fd|ag)\b/
const READS = /^(cat|head|tail|less|ls|tree|wc|sed -n|bat)\b/
const FETCHES = /^(curl|wget|gh|agent-reach)\b/

/** The land for a call, by its tool and, for a command, by what it runs. */
export function viewFor(tool: string, words = ''): ViewName {
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) return 'build'
  if (/^(Bash|BashOutput|Monitor|PowerShell)$/.test(tool)) {
    const command = words.trim()
    if (TESTS.test(command)) return 'test'
    if (SHIPS.test(command)) return 'ship'
    if (LOOKS.test(command)) return 'search'
    if (READS.test(command)) return 'read'
    return FETCHES.test(command) ? 'web' : 'command'
  }
  if (/^(Agent|Task|Workflow|SendMessage)/.test(tool)) return 'crew'
  if (/^Web|browser|navigate|fetch|screenshot|computer/i.test(tool)) return 'web'
  if (/^(Grep|LSP|ToolSearch)$|search|explore|recall|find/i.test(tool)) return 'search'
  if (/^(Read|Glob|LS|NotebookRead|Skill)$|read|guide|get_/i.test(tool)) return 'read'
  return tool === 'AskUserQuestion' ? 'write' : 'town'
}

/** The land for the main thread as it stands, or none while a call is only being written. */
export function viewOf(m: MainThread): ViewName | null {
  const call = m.active[0]
  // The command itself says more than its description.
  if (call) return viewFor(call.tool, call.detail ?? call.label)
  if (!m.phase || m.phase.kind === 'calling') return null
  return m.phase.kind === 'writing' ? 'write' : 'think'
}
