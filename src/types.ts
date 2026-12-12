/**
 * dsh-tavern data model: SillyTavern/TauriTavern compatible character cards,
 * world books (lorebooks), presets, and chat messages.
 */

// ── Character cards (chara_card_v2) ────────────────────────────────────────

/** The character card body, compatible with SillyTavern chara_card_v2. */
export interface CharacterCardData {
  name: string
  description: string
  personality: string
  scenario: string
  first_mes: string
  mes_example: string
  creator_notes: string
  system_prompt: string
  post_history_instructions: string
  alternate_greetings: string[]
  group_only_greetings?: string[]
  character_book?: WorldBook
  tags: string[]
  creator: string
  character_version: string
  /** Free-form extension map kept verbatim for round-trip fidelity. */
  extensions: Record<string, unknown>
}

/** The full chara_card_v2 envelope. */
export interface CharacterCard {
  spec: 'chara_card_v2'
  spec_version: string
  data: CharacterCardData
}

/** A tavern-managed character: the card plus local bookkeeping. */
export interface CharacterRecord {
  id: string
  /** Import source display name (file name or manual). */
  source?: string
  /**
   * Avatar as a data URL (legacy inline) or as a DSH-home-relative file path
   * (`tavern/avatars/<character-id>.png`).  The client and export route resolve
   * the path through the `/tavern/avatars/...` HTTP route.
   */
  avatar?: string
  /** When this record was created, ISO string. */
  createdAt: string
  /** When this record was last edited, ISO string. */
  updatedAt: string
  card: CharacterCard
}

// ── World books (lorebooks) ────────────────────────────────────────────────

/** One world-info entry, SillyTavern field names (camelCase top level). */
export interface WorldBookEntry {
  uid: number
  /** Primary match keys. */
  key: string[]
  /** Secondary match keys. */
  keysecondary: string[]
  /** Editor comment (also shown to the model when addMemo). */
  comment: string
  content: string
  /** Always active regardless of key matching. */
  constant: boolean
  vectorized: boolean
  selective: boolean
  /** AND_ANY=0, NOT_ALL=1, NOT_ANY=2, AND_ALL=3. */
  selectiveLogic: number
  addMemo: boolean
  /** Display order in the editor (insertion order default 100). */
  order: number
  /** Insert position: 0=before, 1=after (2..7 are AN/EM/atDepth/outlet variants). */
  position: number
  disable: boolean
  ignoreBudget: boolean
  excludeRecursion: boolean
  preventRecursion: boolean
  matchPersonaDescription: boolean
  matchCharacterDescription: boolean
  matchCharacterPersonality: boolean
  matchCharacterDepthPrompt: boolean
  matchScenario: boolean
  matchCreatorNotes: boolean
  /** Delay in messages before recursive insertion applies. */
  delayUntilRecursion: number
  /** Activation probability in percent. */
  probability: number
  useProbability: boolean
  /** Minimum message depth for activation (default 4). */
  depth: number
  outletName: string
  /** Group id (string in ST; one member activates at a time). */
  group: string
  groupOverride: boolean
  groupWeight: number
  scanDepth: number | null
  caseSensitive: boolean | null
  matchWholeWords: boolean | null
  useGroupScoring: boolean | null
  automationId: string
  /** SYSTEM=0, USER=1, ASSISTANT=2, NARRATOR=3. */
  role: number
  sticky: number | null
  cooldown: number | null
  delay: number | null
  /** Generated-content triggers (rarely used). */
  triggers: string[]
  /** Persisted snake_case metadata mirror (SillyTavern world-info format). */
  extensions: WorldBookEntryExtensions
  /** Regex key alternative. */
  keyregex?: string
}

/** One world-info entry extension block (snake_case, ST world-info files). */
export interface WorldBookEntryExtensions {
  position?: number
  exclude_recursion?: boolean
  display_index?: number
  probability?: number
  useProbability?: boolean
  depth?: number
  selectiveLogic?: number
  outlet_name?: string
  group?: string
  group_override?: boolean
  group_weight?: number
  prevent_recursion?: boolean
  delay_until_recursion?: number
  scan_depth?: number | null
  match_whole_words?: boolean | null
  use_group_scoring?: boolean | null
  case_sensitive?: boolean | null
  automation_id?: string
  role?: number
  vectorized?: boolean
  sticky?: number | null
  cooldown?: number | null
  delay?: number | null
  match_persona_description?: boolean
  match_character_description?: boolean
  match_character_personality?: boolean
  match_character_depth_prompt?: boolean
  match_scenario?: boolean
  match_creator_notes?: boolean
  triggers?: string[]
  ignore_budget?: boolean
  /** Extra unknown keys pass through untouched. */
  [key: string]: unknown
}

/** A full world book (lorebook) in tavern-internal array form. */
export interface WorldBook {
  name?: string
  description?: string
  scan_depth?: number
  token_budget?: number
  recursive_scanning?: boolean
  extensions?: Record<string, unknown>
  /** Entries in array form (converted from ST's uid-keyed object on import). */
  entries: WorldBookEntry[]
}

/** A tavern-managed world book plus local bookkeeping. */
export interface WorldBookRecord {
  id: string
  name: string
  /** Import source path (worlds/<file>); used to make re-import idempotent. */
  source?: string
  createdAt: string
  updatedAt: string
  book: WorldBook
}

// ── Presets ────────────────────────────────────────────────────────────────

/** AI preset: sampling knobs plus DSH model routing. */
export interface Preset {
  id: string
  name: string
  /** Import source path (preset dir/<file>); used to make re-import idempotent. */
  source?: string
  createdAt: string
  updatedAt: string
  /** DSH provider route; absent = session default. */
  provider?: string
  /** DSH model id; absent = session default. */
  model?: string
  maxTokens?: number
  temperature?: number
  topP?: number
  topK?: number
  topA?: number
  typicalP?: number
  minP?: number
  repPen?: number
  repPenRange?: number
  repPenSlope?: number
  presencePenalty?: number
  frequencyPenalty?: number
  /** System prompt override layered over the character card. */
  systemPrompt?: string
  /** Free-form extras kept for round-trip fidelity. */
  raw?: Record<string, unknown>
}

// ── Player profiles (玩家档案) ──────────────────────────────────────────────

/** A persistent player persona bound to a play (e.g. {{user}} description). */
export interface PlayerProfile {
  id: string
  name: string
  description: string
}

// ── Group reply (群聊选项) ─────────────────────────────────────────────────

/**
 * How a group-chat member replies: `auto` = the director may let it speak on
 * its own, `click` = only when the user clicks its portrait (枚举对照 dist
 * `/tavern/plays/:id` PUT 的 `["auto", "click"]` 校验).
 */
export type GroupReplyMode = 'auto' | 'click'

/** Group-chat auto-reply policy for the main character and the rest of the cast. */
export interface GroupReplyConfig {
  main: GroupReplyMode
  others: GroupReplyMode
}

// ── Character memory (经历记忆) ─────────────────────────────────────────────

/**
 * Fingerprint of the conversation a memory was recorded against: the session
 * id plus a digest of the completed dialogue history (对照 dist 的
 * `memorySource` 三元组). Lets a later save detect that the story branched.
 */
export interface MemorySource {
  sessionId: string
  /** Number of history events the digest covers. */
  count: number
  /** sha256 over the canonicalized history prefix. */
  digest: string
}

/** One memory entry: a durable fact (state) or an event recollection. */
export interface MemoryEntry {
  /** Stable identity; generated as `memory-<uuid>`. */
  uid: string
  /** 'state' = current relationship/constraint/unkept promise, 'event' = past event. */
  kind: 'state' | 'event'
  /** Stable topic for state entries (newer state of one topic supersedes injection). */
  topic?: string
  /** 1–6 concrete keywords for event entries (禁止泛词). */
  keywords?: string[]
  /** Editor/model-facing comment describing the entry. */
  comment: string
  /** The injected text. */
  content: string
  /** Source message id for the entry (原文依据). */
  messageId?: string
  /** Verbatim source excerpt for the entry (原文依据). */
  quote?: string
  /** Uids of automatic entries this entry replaces (手动条目不可被替代). */
  supersedes?: string[]
  /** History fingerprint the entry was recorded against. */
  source?: MemorySource
  /** State entries are injected as constant context (dist `constant`). */
  constant?: boolean
  /** Dismissed entries stay in the ledger but are not injected. */
  disable?: boolean
  /** Injection order hint (dist: state 2000, event 75). */
  order?: number
  createdAt?: string
}

/** Per-character memories: manual book + automatic entries + curation + review. */
export interface CharacterMemory {
  name: string
  enabled: boolean
  suspended: boolean
  /** Manually curated entries (the editable "book"). */
  book: { entries: MemoryEntry[] }
  /** Entries produced by the automatic review tool. */
  automaticEntries: MemoryEntry[]
  /** Curated snapshot produced by the "总结经历" action. */
  curation?: { entries: MemoryEntry[]; sourceIds?: string[] }
  /** Source of the curation summary (draft source fingerprint). */
  summarySource?: MemorySource
  /** History fingerprint of the last save. */
  source?: MemorySource
  /** Automatic review configuration and its most recent state. */
  autoReview?: {
    enabled: boolean
    /** Interval between reviews, in turns. */
    interval: number
    /** Completed turns already reviewed (the review cursor). */
    checkedTurns?: number
    /** History fingerprint the cursor was produced under. */
    cursor?: MemorySource
    /** Whether a review is currently requested (重查). */
    requested?: boolean
    /** Review schema version of the stored entries. */
    reviewVersion?: number
    /** How many entries the last review added. */
    lastAdded?: number
    /** Reason reported by the last no-change review. */
    lastReason?: string
    /** When the last review ran, ISO string. */
    checkedAt?: string
  }
  updatedAt?: string
}

// ── Story points / checkpoints (存档点/剧情分支) ────────────────────────────

/** A durable position in a conversation, addressable by message id or role turn. */
export type StoryPoint =
  | { kind: 'user' | 'assistant'; id: string }
  | { kind: 'role'; turn: number; step: number; callId?: string }

/** A named story checkpoint that a branch can be re-opened from. */
export interface PlayCheckpoint {
  id: string
  playId: string
  name: string
  point: StoryPoint
  createdAt: string
}

// ── Chat ───────────────────────────────────────────────────────────────────

/** One chat message inside a play. */
export interface PlayMessage {
  id: string
  /** Speaker display name; absent for system rows. */
  name?: string
  /** 'user' | 'character' | 'narrator' | 'system' */
  kind: 'user' | 'character' | 'narrator' | 'system'
  /** Character record id when spoken by a character agent. */
  characterId?: string
  content: string
  createdAt: string
}

/**
 * One roleplay session ("play"): characters + world book + preset bound to a
 * DSH session. The conversation itself lives in the DSH session log — the
 * tavern plugin only supplies the composition (prompts, world book, model
 * route) and the multi-agent tooling.
 */
export interface Play {
  id: string
  title: string
  /** Character record ids in the scene, first = main character. */
  characterIds: string[]
  /**
   * World book record ids bound to this play (multiple books are merged in
   * selection order when the prompt is assembled).
   */
  lorebookIds?: string[]
  /** @deprecated Legacy single-book field, kept to read plays persisted before multi-select. */
  lorebookId?: string
  /** Preset record id; absent = defaults. */
  presetId?: string
  /** Whether the director agent narrates scene transitions. */
  narratorEnabled: boolean
  /** Multi-agent mode: characters are separate DSH agents via tavern_speak. */
  multiAgent: boolean
  /** The bound DSH session id (the director agent's session). */
  sessionId: string
  /** A session-local snapshot of the selected player profile. */
  playerProfile?: PlayerProfile
  /** Id of the selected player profile (the snapshot above is derived from it). */
  playerProfileId?: string
  /** Per-character memories keyed by character record id. */
  characterMemories?: Record<string, CharacterMemory>
  /** Group-chat auto-reply policy for the main character and the rest of the cast. */
  groupReply?: GroupReplyConfig
  /** Author's note inserted as a system instruction at chat depth zero. */
  authorNote?: string
  /** Durable message positions omitted from model context while kept in the conversation. */
  contextExclusions?: StoryPoint[]
  /** The fork point this play was branched from, when it is a story branch. */
  branchOrigin?: {
    playId: string
    sessionId: string
    point: StoryPoint
    checkpointId?: string
  }
  /** Selected greeting: 0 = first_mes, positive = alternate, -1 = blank opening. */
  greetingIndex?: number
  /** The greeting text chosen for this play. */
  greeting?: string
  createdAt: string
  updatedAt: string
}

// ── Swipe branches (重试 / 左右切换的多次尝试) ──────────────────────────────

/**
 * One swipe branch: every alternative generation of the same assistant reply,
 * forked from a shared balanced session-log prefix. Because DSH session logs
 * are append-only, regenerating forks a NEW session per variant; the branch
 * keeps the prefix plus each variant's event tail so any alternative can be
 * re-materialized as a live session. Event numbers and texts are plain JSON
 * (`unknown[]`) so swapping variants needs no host-round-trip of typed data.
 */
export interface SwipeBranch {
  /** Play this branch belongs to. */
  playId: string
  /**
   * Stable branch identity: the event count of the fork prefix. One active
   * lineage has exactly one branch per user turn; edits delete stale ones.
   */
  key: string
  /** Balanced completed-turn prefix shared by every variant. */
  prefix: unknown[]
  /** The user message text replayed when a variant is generated. */
  userText: string
  /**
   * One event tail per attempt, from the question turn's `turn/start` through
   * its `turn/end`. An empty array marks an in-flight generation.
   */
  variants: unknown[][]
  /** Index of the variant currently materialized as the play's session. */
  current: number
  /** Whether a generation for `variants[current]` is still running. */
  busy: boolean
  /** Generation error of the last attempt, when it failed before settling. */
  error?: string
  updatedAt: string
}

/** Compact per-branch summary for the client (no event payloads). */
export interface SwipeBranchSummary {
  playId: string
  key: string
  count: number
  current: number
  busy: boolean
  error?: string
  updatedAt: string
}

// ── API wire types ─────────────────────────────────────────────────────────

/**
 * Tavern view style: follow the DSH tokens, the legacy dark-gold palette, or
 * the night-voyage warm-gold binding (`--nvt-*` tokens).
 */
export type TavernStyle = 'dsh' | 'classic' | 'nvt'

/** Full tavern state snapshot served to the browser. */
export interface TavernState {
  characters: CharacterRecord[]
  lorebooks: WorldBookRecord[]
  presets: Preset[]
  plays: PlaySummary[]
  /** Default preset id (user preference). */
  defaultPresetId?: string
  /** Tavern view style preference. */
  style?: TavernStyle
  /** Whether the agent factory (agent-loop) is available for multi-agent plays. */
  multiAgentAvailable: boolean
  /** Swipe-branch summaries across plays (retry alternatives metadata only). */
  swipes: SwipeBranchSummary[]
  /** Player profiles (玩家档案). */
  playerProfiles: PlayerProfile[]
  /** Story checkpoints across plays (剧情存档点). */
  checkpoints: PlayCheckpoint[]
}

// ── Local TauriTavern data-directory import ───────────────────────────────

/** Categories selected for a local TauriTavern data-directory import. */
export interface TauriTavernImportSelection {
  characters: boolean
  lorebooks: boolean
  presets: boolean
}

/** One file that could not be imported (the rest of the import continues). */
export interface TauriTavernImportIssue {
  category: 'character' | 'lorebook' | 'preset'
  /** Path relative to the detected TauriTavern user directory. */
  file: string
  reason: string
}

/** Result of one local TauriTavern data-directory import. */
export interface TauriTavernImportReport {
  /** The path the user supplied. */
  input: string
  /** Detected TauriTavern data root (parent of default-user). */
  root: string
  /** Detected TauriTavern user directory (contains characters/worlds/...). */
  userDir: string
  imported: {
    characters: number
    lorebooks: number
    presets: number
  }
  issues: TauriTavernImportIssue[]
}

/** Play summary for the state snapshot (no message bodies). */
export interface PlaySummary {
  id: string
  title: string
  characterIds: string[]
  /** World book record ids bound to this play. */
  lorebookIds?: string[]
  narratorEnabled: boolean
  multiAgent: boolean
  /** The bound DSH session id. */
  sessionId: string
  /** Preset record id (defaults when absent). */
  presetId?: string
  /** Id of the selected player profile. */
  playerProfileId?: string
  /** Snapshot of the selected player profile (for {{user}} display). */
  playerProfile?: PlayerProfile
  /** Author's note bound to this play. */
  authorNote?: string
  /** Selected greeting index (-1 = blank opening). */
  greetingIndex?: number
  /** Per-character memories (经历记忆), keyed by character record id. */
  characterMemories?: Record<string, CharacterMemory>
  /** Group-chat auto-reply policy. */
  groupReply?: GroupReplyConfig
  /** Whether the session is currently live in the agent registry. */
  live: boolean
  updatedAt: string
}

/** One generated reply chunk pushed to the browser. */
export interface ReplyEvent {
  kind: 'message' | 'done' | 'error'
  /** Message body for kind=message; error text for kind=error. */
  text?: string
  /** Speaker name for kind=message. */
  name?: string
  message?: PlayMessage
}
