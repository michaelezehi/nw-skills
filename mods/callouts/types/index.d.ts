// Callouts: the blocks a reply marks for the person, and the colours they draw in.

export type CalloutKind = 'action' | 'ask' | 'input' | 'secret' | 'review' | 'done'

export type Callout = {
  kind: CalloutKind
  /** The first line after the marker. */
  title: string
  /** The quoted lines under it, list items of an ASK excluded. */
  body: string[]
  /** An ASK's list items: the answers to offer. */
  options: string[]
  /** Which option the reply marks `(recommended)`, by its index; absent when it marks none. */
  recommended?: number
  /** A SECRET's variable and the .env file it goes in; absent when the title names neither. */
  secret?: { name: string; path: string }
}

/** How the buttons draw: three rows with round corners, one row with round caps, or a flat chip. */
export type Look = 'round' | 'pill' | 'flat'

/** The Devdeck theme's colours (theme.json `colors`), every token `#rrggbb`. */
export type Palette = {
  accent: string
  activity: string
  text: string
  muted: string
  line: string
  error: string
}

declare module 'claude-code' {
  interface PluginState {
    callouts: {
      /** ACTION, ASK, INPUT, SECRET and REVIEW blocks of the last reply, until answered or dismissed. */
      open: Callout[]
      palette: Palette
      look: Look
      /** Notes sent from the card so far. */
      sent: number
      /** The item whose card is open, by item key; '' opens the most urgent one. */
      shown: string
      /** The hidden panel's width, or 0 while the panel shows. */
      hidden: number
      /** The newest reply's text. */
      host: string
      /** How many characters each SECRET's field holds, by item key; never the characters. */
      typed: Record<string, number>
    }
  }
}
