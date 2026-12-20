# Waterfall control technical reference

Exact data contracts for `copilot-graph.json` v1, the Rust-to-WASM ABI, the
voice execution FSM, speed profiles, the React/Radix DOM driver, and the
progressive WebMCP bridge.

## 1. `copilot-graph.json` v1 schema

All object keys and identifier values must be printable ASCII (`0x20..0x7E`).

```json
{
  "schemaVersion": 1,
  "gitSha": "f89a1e213bfd55c6e07bb2a048c368f0f6e2ba2f",
  "generatedAt": "2026-12-20T21:35:00Z",
  "routes": [
    {
      "id": "page.records",
      "pattern": "/:workspaceSlug/records",
      "nodes": [
        {
          "anchorId": "records-add-btn",
          "testId": "records-add-btn",
          "role": "button",
          "i18nKey": "records.add",
          "action": "click",
          "mutates": false,
          "synonyms": ["add-record"]
        },
        {
          "anchorId": "record-save-btn",
          "testId": "record-save-btn",
          "role": "button",
          "i18nKey": "common.save",
          "action": "click",
          "mutates": true
        }
      ]
    }
  ]
}
```

### Field rules

| Field | Type | Constraints |
|---|---|---|
| `schemaVersion` | `number` | Must equal `1`. Reject unknown versions with `UNSUPPORTED_SCHEMA_VERSION`. |
| `gitSha` | `string` | Non-empty ASCII git SHA. Runtime checks prefix match (`>= 7` chars) when `expectedGitSha` is supplied. |
| `generatedAt` | `string` | UTC ISO-8601 timestamp (`YYYY-MM-DDTHH:MM:SSZ`). |
| `routes[].id` | `string` | Unique ASCII route slug (`page.records`, `html.index`). |
| `routes[].pattern` | `string` | Normalized route pattern using `:param` for dynamic segments and `*` for catch-all. |
| `nodes[].anchorId` | `string` | Unique ASCII identifier within the route. |
| `nodes[].testId` | `string?` | Primary selector (`data-testid`). Highest match priority. |
| `nodes[].id` | `string?` | Secondary selector (`id`). |
| `nodes[].role` | `string?` | ARIA role (`button`, `link`, `textbox`, `combobox`, `checkbox`, `switch`, `tab`, `menuitem`). |
| `nodes[].i18nKey` | `string?` | Locale-neutral translation key paired with `role` (`data-i18n-key`). |
| `nodes[].ariaControls` | `string?` | Target ID for portaled dialog or listbox resolution. |
| `nodes[].action` | `string` | One of `click`, `type`, `select`, `toggle`, `inspect`. |
| `nodes[].mutates` | `boolean` | `true` for Save, Submit, Create, Delete, Archive, Approve, Reject, or Publish controls. Forces confirmation gate. |
| `nodes[].synonyms` | `string[]?` | Optional ASCII intent aliases (stripped of PII). |

### Anchor resolution priority

1. `testId` exact match (visible element first, hidden fallback second)
2. `id` exact match
3. `role` + `i18nKey` exact match
4. `ariaControls` exact match

## 2. Rust-to-WASM ABI contract

Expose identical JSON-envelope functions via `wasm_bindgen` and raw C ABI linear
memory exports so callers can load the `.wasm` binary directly with
`WebAssembly.instantiate` or fall back to a mirror TypeScript implementation:

| Function (`wasm_bindgen`) | Linear-memory C export | Responsibility |
|---|---|---|
| `load_graph(json)` | `copilot_load_graph(ptr, len)` | Parse and validate v1 graph, return `{ routeCount, nodeCount, gitSha }`. |
| `resolve_anchor(json)` | `copilot_resolve_anchor(ptr, len)` | Match route pattern, verify `gitSha`, return `{ matched, strategy, handleId, node }`. |
| `validate_dom_delta(json)` | `copilot_validate_dom_delta(ptr, len)` | Compare live DOM snapshot against graph anchors, report matched and missing anchors. |
| `redact_and_scan_text(json)` | `copilot_redact_and_scan_text(ptr, len)` | Redact PII/secrets and run Aho-Corasick + regex + zero-width prompt-injection detection. |
| `check_policy_route(json)` | `copilot_check_policy_route(ptr, len)` | Evaluate compile-time restricted route, table, and command denylists before cursor motion. |

Memory helpers: `copilot_alloc(len)`, `copilot_dealloc(ptr, len)`,
`copilot_result_ptr()`, `copilot_result_len()`. All responses wrap in
`{ "ok": true, "data": ... }` or `{ "ok": false, "error": "CODE: message" }`.

## 3. Voice FSM transitions and timing

Allowed transitions:

| From state | Allowed next states | Mic capture state |
|---|---|---|
| `IDLE` | `LISTENING`, `PLANNING` | Paused |
| `LISTENING` | `PLANNING`, `IDLE` | Active (`command` mode; blocked in visual-only residency mode) |
| `PLANNING` | `EXECUTING`, `AWAITING_CONFIRM`, `IDLE` | Paused |
| `EXECUTING` | `AWAITING_CONFIRM`, `PAUSED`, `IDLE` | Strictly paused (drops cloud STT transcripts) |
| `AWAITING_CONFIRM` | `COMMITTING`, `PAUSED`, `IDLE` | Paused during TTS + 300 to 500ms (default 400ms) tail guard, then `confirm` mode |
| `COMMITTING` | `IDLE` | Paused |
| `PAUSED` | `EXECUTING`, `AWAITING_CONFIRM`, `IDLE` | Paused |

### Default speed profiles

| Profile | `glideMs` | `preClickDwellMs` | `typingDelayMs` | `stepPauseMs` | TTS `playbackRate` |
|---|---|---|---|---|---|
| `slow` | `1100` | `450` | `75` | `650` | `0.9` |
| `normal` | `600` | `200` | `35` | `300` | `1.0` |
| `fast` | `260` | `80` | `12` | `120` | `1.12` |

## 4. React 19 and Radix UI driver checklist

- **Controlled text inputs:** call `Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, nextValue)` (or `HTMLTextAreaElement.prototype`), call `el._valueTracker?.setValue(prevValue)`, and dispatch bubbling `InputEvent('input')` and `Event('change')`.
- **Radix dropdowns, selects, and comboboxes:** dispatch `pointerover`, `pointerenter`, `pointermove`, `pointerdown`, `mousedown`, `focus`, `pointerup`, `mouseup`, and `click` (skipping `click` when `pointerdown` is cancelled by `preventDefault()`). Locate the opened menu via the trigger's `aria-controls` ID or visible `[data-radix-popper-content-wrapper]` / `[role="listbox"]` / `[role="menu"]`.
- **Searchable comboboxes and RTL options:** when a search input exists inside the portal, write the query with the React setter, dispatch `Enter` if `searchOnEnter` is enabled, wait for options to settle, and match option text after stripping Unicode bidi control characters across `<bdi>` nodes.
- **Strict date pickers:** focus the input directly without triggering an outside document `pointerdown` dismiss listener and write the complete strict format (`yyyy-MM-dd` or `dd-MM-yyyy`) in one call.
- **Native `<input type="file">`:** browser security blocks synthetic file dialogs (`Event.isTrusted === false`); pause execution and prompt the person to pick the file.

## 5. Progressive WebMCP tool schema

Mirror graph actions as stage-only tools when `document.modelContext.registerTool`
is present:

```ts
const tool = {
  name: 'create_record_visual',
  description: 'Open the form and stage a new record for human confirmation before saving.',
  inputSchema: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'Display name.' },
      email: { type: 'string', description: 'Email address.' },
    },
    additionalProperties: false,
  },
  annotations: { readOnlyHint: false, destructiveHint: false },
  execute: async args => stageVisualCreateFlow(args),
};
```

Never allow a WebMCP `execute` handler to bypass confirmation or server-side
RBAC and audit checks.
