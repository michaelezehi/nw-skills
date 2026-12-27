// A made-up run, for seeing the hive without sending any agents out.
import type { SwarmEvent, SwarmEventKind } from '../types'

const RUN: readonly [number, SwarmEventKind, string, string, (string | number)?, number?][] = [
  [0, 'tool', 'main', 'Read the brief'],
  [4, 'start', 'form', 'Build the sign-up form', 'savvy-flow:savvy-careful'],
  [5, 'start', 'api', 'Add the invite API', 'savvy-flow:savvy-medium'],
  [6, 'start', 'map', 'Map the routes', 'Explore'],
  [9, 'step', 'form', 'Reading the design', 0, 4],
  [10, 'tool', 'map', 'Grep router'],
  [12, 'step', 'api', 'Writing the schema', 0, 3],
  [15, 'tool', 'map', 'Read app/routes.ts'],
  [18, 'file', 'api', '/demo/api/schema.ts'],
  [20, 'step', 'form', 'Laying out fields', 1, 4],
  [23, 'done', 'map', ''],
  [25, 'start', 'test', 'Write the tests', 'savvy-flow:savvy-light'],
  [27, 'step', 'api', 'Adding the route', 1, 3],
  [30, 'file', 'form', '/demo/web/SignUp.tsx'],
  [32, 'message', 'form', ''],
  [34, 'step', 'form', 'Checking errors', 2, 4],
  [36, 'step', 'test', 'Planning cases', 0, 3],
  [39, 'file', 'api', '/demo/api/invite.ts'],
  [41, 'step', 'api', 'Limiting retries', 2, 3],
  [44, 'file', 'test', '/demo/api/invite.test.ts'],
  [46, 'step', 'test', 'Running them', 1, 3],
  [49, 'file', 'form', '/demo/web/fields.ts'],
  [51, 'step', 'form', 'Polishing', 3, 4],
  [54, 'done', 'api', ''],
  [57, 'step', 'test', 'Fixing one', 2, 3],
  [60, 'done', 'form', ''],
  [63, 'file', 'test', '/demo/web/SignUp.test.tsx'],
  [66, 'done', 'test', ''],
  [68, 'tool', 'main', 'Reading each result'],
]

export const DEMO: readonly SwarmEvent[] = RUN.map(([at, kind, id, text, extra, total]) => ({
  at: at * 1000,
  kind,
  id,
  text,
  ...(kind === 'start' ? { type: String(extra) } : {}),
  ...(kind === 'step' ? { done: Number(extra), total } : {}),
}))
