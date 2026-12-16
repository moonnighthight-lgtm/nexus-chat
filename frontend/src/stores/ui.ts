import { create } from 'zustand'

export type GalleryTheme = 'theme-obsidian' | 'theme-alabaster' | 'theme-celadon'
export type BubbleDensity = 'comfortable' | 'compact'
export type ActiveSpace = 'atelier' | 'servers' | 'friends'

export type UserPrefs = {
  theme: GalleryTheme
  density: BubbleDensity
  serifHeader: boolean
  readReceipts: boolean
  showStreak: boolean
  doubleTapReaction: string
  myNote: string
}

type UIState = {
  prefs: UserPrefs
  activeSpace: ActiveSpace
  vanishMode: boolean
  archiveOpen: boolean
  prefsOpen: boolean
  savedConvIds: string[]
  mutedConvIds: string[]
  starredMsgIds: string[]
  setTheme: (theme: GalleryTheme) => void
  setDensity: (density: BubbleDensity) => void
  updatePref: <K extends keyof UserPrefs>(key: K, val: UserPrefs[K]) => void
  setActiveSpace: (space: ActiveSpace) => void
  toggleVanishMode: () => void
  setArchiveOpen: (open: boolean) => void
  setPrefsOpen: (open: boolean) => void
  toggleSavedConv: (id: string) => void
  toggleMutedConv: (id: string) => void
  toggleStarredMsg: (id: string) => void
  initUI: () => void
}

const STORAGE_KEY = 'nx_spatial_ui_v1'

const DEFAULT_PREFS: UserPrefs = {
  theme: 'theme-obsidian',
  density: 'comfortable',
  serifHeader: true,
  readReceipts: true,
  showStreak: true,
  doubleTapReaction: '❤️',
  myNote: '✦ Kurasi malam',
}

function applyDocumentClasses(prefs: UserPrefs) {
  const html = document.documentElement
  html.classList.remove('theme-obsidian', 'theme-alabaster', 'theme-celadon')
  html.classList.add(prefs.theme)

  document.body.classList.toggle('density-compact', prefs.density === 'compact')
  document.body.classList.toggle('serif-off', !prefs.serifHeader)
}

export const useUI = create<UIState>((set, get) => ({
  prefs: DEFAULT_PREFS,
  activeSpace: 'atelier',
  vanishMode: false,
  archiveOpen: false,
  prefsOpen: false,
  savedConvIds: [],
  mutedConvIds: [],
  starredMsgIds: [],

  initUI() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        const merged = { ...DEFAULT_PREFS, ...(parsed.prefs || {}) }
        set({
          prefs: merged,
          savedConvIds: parsed.savedConvIds || [],
          mutedConvIds: parsed.mutedConvIds || [],
          starredMsgIds: parsed.starredMsgIds || [],
        })
        applyDocumentClasses(merged)
        return
      }
    } catch {
      // ignore storage errors
    }
    applyDocumentClasses(DEFAULT_PREFS)
  },

  setTheme(theme) {
    const nextPrefs = { ...get().prefs, theme }
    set({ prefs: nextPrefs })
    applyDocumentClasses(nextPrefs)
    persist(get())
  },

  setDensity(density) {
    const nextPrefs = { ...get().prefs, density }
    set({ prefs: nextPrefs })
    applyDocumentClasses(nextPrefs)
    persist(get())
  },

  updatePref(key, val) {
    const nextPrefs = { ...get().prefs, [key]: val }
    set({ prefs: nextPrefs })
    applyDocumentClasses(nextPrefs)
    persist(get())
  },

  setActiveSpace(activeSpace) {
    set({ activeSpace })
  },

  toggleVanishMode() {
    set((s) => ({ vanishMode: !s.vanishMode }))
  },

  setArchiveOpen(archiveOpen) {
    set({ archiveOpen })
  },

  setPrefsOpen(prefsOpen) {
    set({ prefsOpen })
  },

  toggleSavedConv(id) {
    set((s) => {
      const exists = s.savedConvIds.includes(id)
      const savedConvIds = exists
        ? s.savedConvIds.filter((x) => x !== id)
        : [...s.savedConvIds, id]
      const next = { ...s, savedConvIds }
      persist(next)
      return { savedConvIds }
    })
  },

  toggleMutedConv(id) {
    set((s) => {
      const exists = s.mutedConvIds.includes(id)
      const mutedConvIds = exists
        ? s.mutedConvIds.filter((x) => x !== id)
        : [...s.mutedConvIds, id]
      const next = { ...s, mutedConvIds }
      persist(next)
      return { mutedConvIds }
    })
  },

  toggleStarredMsg(id) {
    set((s) => {
      const exists = s.starredMsgIds.includes(id)
      const starredMsgIds = exists
        ? s.starredMsgIds.filter((x) => x !== id)
        : [...s.starredMsgIds, id]
      const next = { ...s, starredMsgIds }
      persist(next)
      return { starredMsgIds }
    })
  },
}))

function persist(state: Pick<UIState, 'prefs' | 'savedConvIds' | 'mutedConvIds' | 'starredMsgIds'>) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        prefs: state.prefs,
        savedConvIds: state.savedConvIds,
        mutedConvIds: state.mutedConvIds,
        starredMsgIds: state.starredMsgIds,
      })
    )
  } catch {
    // ignore
  }
}
