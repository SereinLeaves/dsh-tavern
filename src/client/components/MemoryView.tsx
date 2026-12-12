/**
 * Character-memory screen (经历记忆): per-play, per-character. Left column
 * lists the cast of the selected play; right column shows that character's
 * manual book entries and automatic entries (with verbatim evidence), with a
 * "总结经历" draft flow and an automatic-review toggle.
 *
 * Save goes through `/tavern/plays/:id/memories/:characterId` which normalizes
 * the book and enforces optimistic concurrency via `expectedUpdatedAt`.
 */
import { useEffect, useMemo, useState } from 'react'
import type { CharacterMemory, MemoryEntry, PlaySummary } from '../../types.ts'
import type { MemoryDraftResult, TavernApi } from '../api.ts'
import css from '../TavernView.module.css'
import { TopBar } from './TopBar.tsx'
import { Toggle } from './Toggle.tsx'
import { Avatar } from './Avatar.tsx'
import { Button, Empty, Field, TextArea, confirmAction } from './common.tsx'

export interface MemoryCharacter {
  id: string
  name: string
  avatar?: string
}

export interface MemoryViewProps {
  api: TavernApi
  plays: PlaySummary[]
  activePlayId: string | null
  characters: MemoryCharacter[]
  onSelectPlay: (id: string) => void
  onChanged: () => void
  onError: (message: string) => void
}

/** A locally editable row of a memory book. */
interface EditEntry {
  uid: string
  kind: 'state' | 'event'
  content: string
  comment: string
  quote?: string
  disable?: boolean
  automatic?: boolean
}

const newUid = (): string => `memory-${crypto.randomUUID()}`

function toEditEntries(memory: CharacterMemory | undefined): EditEntry[] {
  if (memory === undefined) return []
  const manual = (memory.book?.entries ?? []).map(entry => ({
    uid: entry.uid,
    kind: entry.kind === 'event' ? 'event' as const : 'state' as const,
    content: entry.content,
    comment: entry.comment,
    ...(entry.quote !== undefined ? { quote: entry.quote } : {}),
    ...(entry.disable === true ? { disable: true } : {}),
  }))
  const automatic = (memory.automaticEntries ?? []).map(entry => ({
    uid: entry.uid,
    kind: entry.kind === 'event' ? 'event' as const : 'state' as const,
    content: entry.content,
    comment: entry.comment,
    ...(entry.quote !== undefined ? { quote: entry.quote } : {}),
    ...(entry.disable === true ? { disable: true } : {}),
    automatic: true,
  }))
  return [...manual, ...automatic]
}

export function MemoryView(props: MemoryViewProps): JSX.Element {
  const play = props.plays.find(p => p.id === props.activePlayId) ?? props.plays[0]
  const [activeCharId, setActiveCharId] = useState<string | null>(null)
  const [entries, setEntries] = useState<EditEntry[]>([])
  const [enabled, setEnabled] = useState(false)
  const [autoEnabled, setAutoEnabled] = useState(false)
  const [interval, setInterval] = useState(5)
  const [draft, setDraft] = useState<MemoryDraftResult | null>(null)
  const [draftText, setDraftText] = useState('')
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)

  const cast = useMemo(
    () => (play?.characterIds ?? [])
      .map(id => props.characters.find(c => c.id === id))
      .filter((c): c is MemoryCharacter => c !== undefined),
    [play, props.characters],
  )

  const memory: CharacterMemory | undefined = play?.characterMemories?.[activeCharId ?? '']

  // Load the selected character's memory into the editor. Keystrokes set
  // `dirty`; a background refresh cannot overwrite an in-progress edit.
  useEffect(() => {
    if (dirty) return
    setEntries(toEditEntries(memory))
    setEnabled(memory?.enabled === true)
    setAutoEnabled(memory?.autoReview?.enabled === true)
    setInterval(memory?.autoReview?.interval ?? 5)
    setDraft(null)
    setDraftText('')
  }, [memory, dirty])

  // Ensure a character is selected once the cast is known.
  useEffect(() => {
    if (activeCharId !== null && cast.some(c => c.id === activeCharId)) return
    setDirty(false)
    setActiveCharId(cast[0]?.id ?? null)
  }, [cast, activeCharId])

  const selectCharacter = (id: string): void => {
    setDirty(false)
    setActiveCharId(id)
  }

  const updateEntry = (uid: string, patch: Partial<EditEntry>): void => {
    setEntries(prev => prev.map(e => e.uid === uid ? { ...e, ...patch } : e))
    setDirty(true)
  }

  const addEntry = (): void => {
    setEntries(prev => [...prev, { uid: newUid(), kind: 'state', content: '', comment: '' }])
    setDirty(true)
  }

  const removeEntry = (uid: string): void => {
    setEntries(prev => prev.filter(e => e.uid !== uid))
    setDirty(true)
  }

  /** Turn the accepted draft text into draft-source-tagged manual entries. */
  const applyDraft = (): void => {
    const lines = draftText.split('\n').map(l => l.trim()).filter(l => l !== '' && l !== '无新增经历')
    if (lines.length === 0) {
      props.onError('草稿没有可保存的新增经历')
      return
    }
    setEntries(prev => [
      ...prev,
      ...lines.map(content => ({ uid: newUid(), kind: 'state' as const, content, comment: '自动总结' })),
    ])
    setDirty(true)
    setDraft(null)
    setDraftText('')
  }

  const summarize = async (): Promise<void> => {
    if (play === undefined || activeCharId === null) return
    setBusy(true)
    try {
      const result = await props.api.draftCharacterMemory(play.id, { characterId: activeCharId })
      setDraft(result)
      setDraftText(result.text)
    } catch (e) {
      props.onError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const save = async (): Promise<void> => {
    if (play === undefined || activeCharId === null) return
    // Automatic entries are sent through the dismiss list, not rewritten.
    const dismissed = entries.filter(e => e.automatic && e.disable).map(e => e.uid)
    const manualEntries: MemoryEntry[] = entries
      .filter(e => !e.automatic)
      .map(e => ({
        uid: e.uid,
        kind: e.kind,
        content: e.content,
        comment: e.comment,
        ...(e.quote !== undefined ? { quote: e.quote } : {}),
        ...(e.disable === true ? { disable: true } : {}),
      }))
    setBusy(true)
    try {
      await props.api.saveCharacterMemory(play.id, activeCharId, {
        expectedUpdatedAt: play.updatedAt,
        enabled,
        name: `${props.characters.find(c => c.id === activeCharId)?.name ?? ''}的经历`,
        book: { entries: manualEntries },
        ...(draft !== null ? { draftSource: draft.draftSource } : {}),
        dismissAutomaticIds: dismissed,
        autoReview: { enabled: autoEnabled, interval },
      })
      setDirty(false)
      setDraft(null)
      props.onChanged()
    } catch (e) {
      props.onError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={css.screen}>
      <TopBar title="角色经历" subtitle={play !== undefined ? `· ${play.title}` : undefined}>
        <Button variant="ghost" onClick={() => void summarize()} disabled={busy || activeCharId === null}>
          总结经历
        </Button>
        <Button variant="primary" onClick={() => void save()} disabled={busy || activeCharId === null}>
          保存
        </Button>
      </TopBar>
      <div className={css.screenBody}>
        <div className={css.screenList}>
          <div className={css.sectionTitle}>会话</div>
          <select
            className={css.fieldSelect}
            value={play?.id ?? ''}
            onChange={e => { setDirty(false); props.onSelectPlay(e.target.value); setActiveCharId(null) }}
          >
            {props.plays.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
          <div className={css.sectionTitle}>角色（经历按会话 / 角色隔离）</div>
          {cast.length === 0 && <Empty text="该会话尚无角色。" />}
          {cast.map(character => {
            const mem = play?.characterMemories?.[character.id]
            const count = (mem?.book.entries.length ?? 0) + (mem?.automaticEntries.length ?? 0)
            return (
              <button
                key={character.id}
                type="button"
                className={`${css.listItem} ${character.id === activeCharId ? css.listItemActive : ''}`}
                onClick={() => selectCharacter(character.id)}
              >
                <Avatar avatar={character.avatar} name={character.name} size={30} />
                <span className={css.listItemBody}>
                  <span className={css.listItemName}>{character.name}</span>
                  <span className={css.listItemMeta}>{count} 条{mem?.autoReview?.enabled === true ? ' · 自动检查' : ''}</span>
                </span>
              </button>
            )
          })}
        </div>
        <div className={css.screenScroll}>
          {activeCharId === null ? (
            <Empty text="选择会话与角色后查看经历。" />
          ) : (
            <>
              <div className={css.sectionTitle}>行为</div>
              <div className={css.card}>
                <div className={css.row}>
                  <span>启用该角色经历</span>
                  <Toggle checked={enabled} label="启用经历" onChange={v => { setEnabled(v); setDirty(true) }} />
                </div>
                <div className={css.row}>
                  <span>随正常回复自动检查</span>
                  <Toggle checked={autoEnabled} label="自动检查" onChange={v => { setAutoEnabled(v); setDirty(true) }} />
                </div>
                <Field label="检查间隔（轮）">
                  <input
                    className={css.fieldInput}
                    type="number"
                    min={2}
                    max={50}
                    value={interval}
                    onChange={e => { setInterval(Number(e.target.value)); setDirty(true) }}
                  />
                </Field>
              </div>

              {draft !== null && (
                <>
                  <div className={css.sectionTitle}>经历草稿（总结自已完成对话）</div>
                  <div className={css.card}>
                    <TextArea value={draftText} onChange={setDraftText} rows={8} />
                    <div className={css.row}>
                      <Button variant="primary" onClick={applyDraft}>采用草稿</Button>
                      <Button variant="ghost" onClick={() => { setDraft(null); setDraftText('') }}>放弃</Button>
                    </div>
                  </div>
                </>
              )}

              <div className={css.sectionTitle}>经历条目</div>
              {entries.length === 0 && <Empty text="暂无经历。点「总结经历」生成草稿，或手动添加。" />}
              {entries.map(entry => (
                <div key={entry.uid} className={css.card}>
                  <div className={css.row}>
                    <span className={css.badge}>{entry.automatic ? '自动记录' : entry.kind === 'state' ? '状态' : '经历'}</span>
                    <span style={{ flex: 1 }} />
                    {entry.automatic && (
                      <label className={css.checkRow}>
                        <input
                          type="checkbox"
                          checked={entry.disable === true}
                          onChange={e => updateEntry(entry.uid, { disable: e.target.checked })}
                        />
                        撤回
                      </label>
                    )}
                    {!entry.automatic && (
                      <Button variant="ghost" onClick={() => {
                        if (confirmAction('删除这条经历？')) removeEntry(entry.uid)
                      }}>删除</Button>
                    )}
                  </div>
                  <TextArea
                    value={entry.content}
                    onChange={v => updateEntry(entry.uid, { content: v })}
                    rows={3}
                    disabled={entry.automatic}
                  />
                  {entry.comment !== '' && <div className={css.hint}>{entry.comment}</div>}
                  {entry.quote !== undefined && entry.quote !== '' && (
                    <div className={css.hint}>依据：「{entry.quote}」</div>
                  )}
                </div>
              ))}
              <div className={css.row}>
                <Button variant="ghost" onClick={addEntry}>＋ 手动添加经历</Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
