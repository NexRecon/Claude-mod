export type Mood = 'idle' | 'work' | 'alert' | 'party' | 'dizzy' | 'sleep' | 'love'

export type View = {
  mood: Mood
  isMuted: boolean
  isHidden: boolean
  /** Whole minutes until the prompt cache goes cold; 0 is cold, null is not known yet. */
  cacheLeft: number | null
  /** How long the cache lives after a request, in minutes. */
  cacheTotal: number
  /** Share of the last request that came from the cache, 0 to 100. */
  reused: number | null
  /** What fills the chat, in tokens. */
  parts: { name: string; tokens: number }[]
}

declare module 'claude-code' {
  interface PluginState {
    ember: { view: View }
  }
}
