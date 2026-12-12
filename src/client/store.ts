/**
 * Tavern UI store: cross-remount viewing state for the tavern view entry.
 * Business data (characters, lorebooks, presets, plays, player profiles,
 * checkpoints) lives on the host and is fetched per mount; only navigation
 * and selection survive here.
 */
import { defineStore, type StoreDefinition } from '@deepseek-ai/dsh-client-store'

/**
 * The ten screens of the left-rail shell. `plays` is the session desk, `chat`
 * the conversation; `character-detail` shows one character record in full;
 * the rest mirror the night-voyage design. `memory` / `player-profiles` /
 * `settings` panels arrive with T5 (the routes already exist so the sidebar
 * can navigate ahead of their views).
 */
export type TavernPanel =
  | 'plays'
  | 'chat'
  | 'characters'
  | 'character-detail'
  | 'lorebook'
  | 'presets'
  | 'memory'
  | 'player-profiles'
  | 'import'
  | 'settings'

/** Draft settings for a new play. */
export interface DraftPlay {
  characterIds: string[]
  lorebookIds: string[]
  presetId?: string
  narratorEnabled: boolean
}

export interface TavernStoreState {
  /** Active panel of the left-rail shell. */
  panel: TavernPanel
  /** Current play id shown in the chat panel. */
  playId: string | null
  /** Selected character record id (characters panel list). */
  selectedCharacterId: string | null
  /** Character record opened in the detail screen (`character-detail`). */
  selectedCharacterDetailId: string | null
  /** Selected lorebook record id (lorebook panel). */
  selectedLorebookId: string | null
  /** Selected preset record id (presets panel). */
  selectedPresetId: string | null
  /** New-play draft. */
  draft: DraftPlay
  /** Whether a generation request is in flight. */
  generating: boolean
  /** Last error message shown in the view. */
  error: string | null
  /** Reply mode for generation: first | all | mention. */
  replyMode: 'first' | 'all' | 'mention'
}

type TavernActions = {
  setPanel: (d: TavernStoreState, panel: TavernPanel) => void
  setPlayId: (d: TavernStoreState, playId: string | null) => void
  selectCharacter: (d: TavernStoreState, id: string | null) => void
  openCharacterDetail: (d: TavernStoreState, id: string | null) => void
  selectLorebook: (d: TavernStoreState, id: string | null) => void
  selectPreset: (d: TavernStoreState, id: string | null) => void
  setDraft: (d: TavernStoreState, draft: DraftPlay) => void
  toggleDraftCharacter: (d: TavernStoreState, id: string) => void
  setDraftLorebooks: (d: TavernStoreState, lorebookIds: string[]) => void
  setDraftPreset: (d: TavernStoreState, presetId: string | undefined) => void
  setDraftNarrator: (d: TavernStoreState, enabled: boolean) => void
  setGenerating: (d: TavernStoreState, generating: boolean) => void
  setError: (d: TavernStoreState, error: string | null) => void
  setReplyMode: (d: TavernStoreState, mode: 'first' | 'all' | 'mention') => void
}

/**
 * Declares the tavern viewing state and write surface.
 * The returned definition is handed to the slot registration, which mints one
 * instance per rendered Session scope (the standard store seat).
 * @returns the store definition.
 */
export function createTavernStore(): StoreDefinition<TavernStoreState, TavernActions> {
  return defineStore({
    init: (): TavernStoreState => ({
      panel: 'plays',
      playId: null,
      selectedCharacterId: null,
      selectedCharacterDetailId: null,
      selectedLorebookId: null,
      selectedPresetId: null,
      draft: { characterIds: [], lorebookIds: [], narratorEnabled: false },
      generating: false,
      error: null,
      replyMode: 'first',
    }),
    actions: {
      setPanel: (d, panel) => { d.panel = panel },
      setPlayId: (d, playId) => { d.playId = playId },
      selectCharacter: (d, id) => { d.selectedCharacterId = id },
      openCharacterDetail: (d, id) => {
        d.selectedCharacterDetailId = id
        d.panel = id !== null ? 'character-detail' : 'characters'
      },
      selectLorebook: (d, id) => { d.selectedLorebookId = id },
      selectPreset: (d, id) => { d.selectedPresetId = id },
      setDraft: (d, draft) => { d.draft = draft },
      toggleDraftCharacter: (d, id) => {
        const has = d.draft.characterIds.includes(id)
        d.draft = {
          ...d.draft,
          characterIds: has
            ? d.draft.characterIds.filter(cid => cid !== id)
            : [...d.draft.characterIds, id],
        }
      },
      setDraftLorebooks: (d, lorebookIds) => { d.draft = { ...d.draft, lorebookIds } },
      setDraftPreset: (d, presetId) => { d.draft = { ...d.draft, presetId } },
      setDraftNarrator: (d, enabled) => { d.draft = { ...d.draft, narratorEnabled: enabled } },
      setGenerating: (d, generating) => { d.generating = generating },
      setError: (d, error) => { d.error = error },
      setReplyMode: (d, mode) => { d.replyMode = mode },
    },
  })
}
