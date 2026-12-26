declare module 'claude-code' {
  interface PluginState {
    calm: {
      /** Counts the person's own prompts: a reply first drawn under an earlier count is an old one. */
      epoch: number
      /** Folding is off for this person (/calm). */
      isOff: boolean
      /** Old replies the person opened, one value per message. */
      isOpen: boolean
      /** The rule suggestions are open above the prompt. */
      showRules: boolean
      /** Sections of the Plan pane the person folded, by heading. */
      folded: string[]
    }
  }
}
