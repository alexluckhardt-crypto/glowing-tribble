// Hardwired style packs — control all edit logic
// No user uploads needed — these just work

export interface StylePackConfig {
  id: string
  name: string
  description: string
  emoji: string
  tags: string[]
  // Cutting rules
  maxSilenceGap: number       // seconds — gaps longer than this get cut (min 0.1s)
  targetDuration: number      // target output seconds
  maxDuration: number         // hard cap
  // Filler removal
  removeFiller: boolean
  fillerWords: string[]
  // Repeat detection
  removeRepeats: boolean
  // Caption style
  captionStyle: 'bold_center' | 'bottom_third' | 'top_bar'
  captionFontSize: number
  captionColor: string
  // Music
  addMusic: boolean
  musicId: string | null
  musicVolume: number
  // Pacing feel
  paceLabel: string
}

export const STYLE_PACKS: StylePackConfig[] = [
  {
    id: 'max_conversion',
    name: 'Max Conversion',
    description: 'Aggressive cuts, zero filler, hook → demo → CTA. Built to sell.',
    emoji: '⚡',
    tags: ['Fast', 'Aggressive', 'Sales'],
    maxSilenceGap: 0.1,
    targetDuration: 22,
    maxDuration: 28,
    removeFiller: true,
    fillerWords: ['um', 'uh', 'like', 'you know', 'so', 'basically', 'literally', 'honestly', 'right', 'okay so', 'i mean'],
    removeRepeats: true,
    captionStyle: 'bold_center',
    captionFontSize: 64,
    captionColor: '#FFFFFF',
    addMusic: true,
    musicId: 'hype1',
    musicVolume: 0.1,
    paceLabel: 'Very Fast',
  },
  {
    id: 'authentic_ugc',
    name: 'Authentic UGC',
    description: 'Natural pacing, keeps personality, removes only dead air and repeated sentences.',
    emoji: '🎤',
    tags: ['Natural', 'Conversational', 'Trust'],
    maxSilenceGap: 0.5,
    targetDuration: 32,
    maxDuration: 40,
    removeFiller: false,
    fillerWords: [],
    removeRepeats: true,
    captionStyle: 'bottom_third',
    captionFontSize: 48,
    captionColor: '#FFFFFF',
    addMusic: false,
    musicId: null,
    musicVolume: 0,
    paceLabel: 'Relaxed',
  },
  {
    id: 'fast_viral',
    name: 'Fast & Viral',
    description: 'Only the most punchy moments. Every second earns its place.',
    emoji: '🔥',
    tags: ['Viral', 'Punchy', 'Retention'],
    maxSilenceGap: 0.1,
    targetDuration: 15,
    maxDuration: 20,
    removeFiller: true,
    fillerWords: ['um', 'uh', 'like', 'you know', 'so', 'basically', 'literally', 'honestly', 'right', 'okay so', 'i mean', 'actually', 'just', 'kind of', 'sort of'],
    removeRepeats: true,
    captionStyle: 'bold_center',
    captionFontSize: 68,
    captionColor: '#FFFFFF',
    addMusic: true,
    musicId: 'upbeat1',
    musicVolume: 0.12,
    paceLabel: 'Extremely Fast',
  },
  {
    id: 'trust_builder',
    name: 'Trust Builder',
    description: 'Full story arc. Removes silence but keeps breathing room. Earns the CTA.',
    emoji: '💙',
    tags: ['Trust', 'Story', 'Soft Sell'],
    maxSilenceGap: 0.8,
    targetDuration: 38,
    maxDuration: 45,
    removeFiller: false,
    fillerWords: [],
    removeRepeats: true,
    captionStyle: 'bottom_third',
    captionFontSize: 44,
    captionColor: '#FFFFFF',
    addMusic: true,
    musicId: 'trust1',
    musicVolume: 0.08,
    paceLabel: 'Measured',
  },
  {
    id: 'demo_focused',
    name: 'Demo Focused',
    description: 'Quick hook, then the entire demo plays uncut. Product sells itself.',
    emoji: '🎯',
    tags: ['Demo', 'Product', 'Visual'],
    maxSilenceGap: 0.2,
    targetDuration: 28,
    maxDuration: 35,
    removeFiller: true,
    fillerWords: ['um', 'uh', 'like', 'you know', 'so', 'basically'],
    removeRepeats: true,
    captionStyle: 'bottom_third',
    captionFontSize: 52,
    captionColor: '#FFFFFF',
    addMusic: false,
    musicId: null,
    musicVolume: 0,
    paceLabel: 'Medium',
  },
]

export function getStylePack(id: string): StylePackConfig {
  return STYLE_PACKS.find(p => p.id === id) ?? STYLE_PACKS[0]
}
