/** One message the person typed. */
export type Mark = { id: string; text: string }

declare module 'claude-code' {
  interface PluginState {
    flags: {
      /** The person's messages, oldest first. */
      marks: Mark[]
      /** The flag last jumped to, by message id; '' at the foot of the chat. */
      at: string
      isListOpen: boolean
      /** A folded message the person opened, one value per message. */
      isOpen: boolean
    }
  }
}
