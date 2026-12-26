export type ThemeName = 'aurora' | 'ocean' | 'sunset' | 'forest' | 'mono'

/** `pastel` two soft fills taking turns, `airy` rules between rows, `stripes` a band on every other row, `cards` a block a row with dashed lines between. */
export type Variant = 'pastel' | 'airy' | 'stripes' | 'cards'

declare module 'claude-code' {
  interface PluginState {
    roomy: {
      theme: ThemeName
      variant: Variant
      /** Long code blocks the person opened, by place in the reply, per message. */
      open: number[]
    }
  }
}
