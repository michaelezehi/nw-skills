export type SceneName = 'night' | 'reef' | 'garden' | 'snow' | 'sakura' | 'autumn' | 'city' | 'space' | 'arcade'

declare module 'claude-code' {
  interface PluginState {
    canvas: {
      scene: SceneName | 'off'
      /** Steps the scene has moved; it only counts while Claude works. */
      step: number
    }
  }
}
