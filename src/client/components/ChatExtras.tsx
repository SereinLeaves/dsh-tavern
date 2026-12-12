/**
 * Chat-extras toolbar (T5): the features that sit around the conversation but
 * do not own the transcript/composer lifecycle —
 *   - 在场人物 (presence): click a cast portrait to request that character speak.
 *   - 剧情存档点 (checkpoints): save at a message, list, re-open or branch.
 *   - 群聊发送 (group send): send a line that triggers the group-reply policy.
 *   - 背景栏 (background): client-only background/brightness/text-opacity prefs.
 *
 * Kept in its own component so ChatPanel's streaming/edit/swipe core stays
 * untouched. All host mutations go through tavernApi; a play switch after a
 * branch is reported up via `onPlayChanged`.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import type { PlayCheckpoint, PlaySummary, StoryPoint } from '../../types.ts'
import type { CheckpointLabel, TavernApi } from '../api.ts'
import css from '../TavernView.module.css'
import { Avatar } from './Avatar.tsx'
import { Button, Empty, TextInput, confirmAction } from './common.tsx'

export interface PresenceCharacter {
  id: string
  name: string
  avatar?: string
}

export interface ChatExtrasProps {
  api: TavernApi
  play: PlaySummary | undefined
  characters: PresenceCharacter[]
  /** Completed message ids in the transcript, offered as checkpoint points. */
  messageIds: string[]
  onChanged: () => void
  onError: (message: string) => void
  /** A branch created a new play — switch the view to it. */
  onPlayChanged: (id: string) => void
}

interface BackgroundPrefs {
  enabled: boolean
  brightness: number
  textOpacity: number
  fit: 'contain' | 'cover'
}

const BG_KEY = 'night-voyage-tavern/background/v1'
const DEFAULT_BG: BackgroundPrefs = { enabled: false, brightness: 30, textOpacity: 50, fit: 'cover' }

function loadBackground(): BackgroundPrefs {
  try {
    const raw = localStorage.getItem(BG_KEY)
    if (raw === null) return DEFAULT_BG
    const parsed = JSON.parse(raw) as Partial<BackgroundPrefs>
    return {
      enabled: parsed.enabled === true,
      brightness: typeof parsed.brightness === 'number' ? Math.min(70, Math.max(10, parsed.brightness)) : 30,
      textOpacity: typeof parsed.textOpacity === 'number' ? Math.min(100, Math.max(0, parsed.textOpacity)) : 50,
      fit: parsed.fit === 'contain' ? 'contain' : 'cover',
    }
  } catch {
    return DEFAULT_BG
  }
}

const opId = (): string => crypto.randomUUID()

export function ChatExtras(props: ChatExtrasProps): JSX.Element {
  const { play } = props
  const [checkpoints, setCheckpoints] = useState<PlayCheckpoint[]>([])
  const [cpName, setCpName] = useState('')
  const [busy, setBusy] = useState(false)
  const [showCheckpoints, setShowCheckpoints] = useState(false)
  const [groupText, setGroupText] = useState('')
  const [bg, setBg] = useState<BackgroundPrefs>(loadBackground)
  const [showBg, setShowBg] = useState(false)

  const refreshCheckpoints = useCallback((): void => {
    if (play === undefined) { setCheckpoints([]); return }
    props.api.listCheckpoints(play.id)
      .then(setCheckpoints)
      .catch(e => props.onError(e instanceof Error ? e.message : String(e)))
  }, [play, props.api, props.onError])

  useEffect(() => { refreshCheckpoints() }, [refreshCheckpoints, props.onChanged])

  const updateBg = (patch: Partial<BackgroundPrefs>): void => {
    const next = { ...bg, ...patch }
    setBg(next)
    try { localStorage.setItem(BG_KEY, JSON.stringify(next)) } catch { /* storage disabled */ }
  }

  const lastMessageId = props.messageIds[props.messageIds.length - 1]

  const saveCheckpoint = async (): Promise<void> => {
    if (play === undefined) return
    if (lastMessageId === undefined) {
      props.onError('还没有可存档的助手回复，先完成一轮对话')
      return
    }
    const name = cpName.trim() || `存档 ${new Date().toLocaleString('zh-CN')}`
    const point: StoryPoint = { kind: 'assistant', id: lastMessageId }
    setBusy(true)
    try {
      await props.api.saveCheckpoint(play.id, {
        point, sourceSessionId: play.sessionId, requestId: opId(), name,
      } satisfies Parameters<TavernApi['saveCheckpoint']>[1])
      setCpName('')
      refreshCheckpoints()
    } catch (e) {
      props.onError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const openCheckpoint = async (id: string): Promise<void> => {
    if (play === undefined) return
    setBusy(true)
    try {
      await props.api.openCheckpoint(play.id, id)
      props.onChanged()
    } catch (e) {
      props.onError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const branchFrom = async (cp: PlayCheckpoint | undefined): Promise<void> => {
    if (play === undefined) return
    setBusy(true)
    try {
      const created = await props.api.branchFromCheckpoint(play.id, {
        requestId: opId(),
        ...(cp !== undefined ? { checkpointId: cp.id } : {}),
        ...(cp === undefined && lastMessageId !== undefined
          ? { point: { kind: 'assistant', id: lastMessageId } as StoryPoint, sourceSessionId: play.sessionId }
          : {}),
      })
      props.onChanged()
      props.onPlayChanged(created.id)
    } catch (e) {
      props.onError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const enterCharacter = async (id: string): Promise<void> => {
    if (play === undefined) return
    setBusy(true)
    try {
      await props.api.enterCharacter(play.id, { characterId: id, expectedUpdatedAt: play.updatedAt })
      props.onChanged()
    } catch (e) {
      props.onError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const groupSend = async (): Promise<void> => {
    if (play === undefined || groupText.trim() === '') return
    const text = groupText.trim()
    setGroupText('')
    setBusy(true)
    try {
      await props.api.sendGroupMessage(play.id, text)
      props.onChanged()
    } catch (e) {
      props.onError(e instanceof Error ? e.message : String(e))
      setGroupText(text)
    } finally {
      setBusy(false)
    }
  }

  const cast = useMemo(
    () => (play?.characterIds ?? [])
      .map(id => props.characters.find(c => c.id === id))
      .filter((c): c is PresenceCharacter => c !== undefined),
    [play, props.characters],
  )

  const backgroundStyle: CSSProperties | undefined = bg.enabled && cast.length > 0
    ? {
        backgroundImage: cast[0]?.avatar !== undefined ? `url("${cast[0].avatar}")` : undefined,
        backgroundSize: bg.fit,
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
        filter: `brightness(${bg.brightness}%)`,
      }
    : undefined

  return (
    <div className={css.extras}>
      {/* Presence: click a portrait to request that character's next line. */}
      <div className={css.extrasRow}>
        <span className={css.extrasLabel}>在场人物</span>
        <div className={css.extrasAvatars}>
          {cast.map(character => (
            <Avatar
              key={character.id}
              avatar={character.avatar}
              name={character.name}
              size={30}
              bordered
              title={`点击请「${character.name}」接话`}
              onClick={() => void enterCharacter(character.id)}
            />
          ))}
        </div>
        <span style={{ flex: 1 }} />
        <Button variant="ghost" onClick={() => setShowBg(v => !v)} title="背景亮度调节">
          🖼 背景
        </Button>
        <Button variant="ghost" onClick={() => setShowCheckpoints(v => !v)} title="剧情存档点">
          🔖 存档点{checkpoints.length > 0 ? ` (${checkpoints.length})` : ''}
        </Button>
      </div>

      {showBg && (
        <div className={css.extrasPanel}>
          <label className={css.checkRow}>
            <input type="checkbox" checked={bg.enabled} onChange={e => updateBg({ enabled: e.target.checked })} />
            启用角色背景
          </label>
          <label className={css.extrasSlider}>
            亮度 <input type="range" min={10} max={70} value={bg.brightness}
              onChange={e => updateBg({ brightness: Number(e.target.value) })} /> {bg.brightness}%
          </label>
          <label className={css.extrasSlider}>
            文字底透明度 <input type="range" min={0} max={100} value={bg.textOpacity}
              onChange={e => updateBg({ textOpacity: Number(e.target.value) })} /> {bg.textOpacity}%
          </label>
          <label className={css.extrasSlider}>
            适配
            <select className={css.fieldSelect} value={bg.fit} onChange={e => updateBg({ fit: e.target.value as 'contain' | 'cover' })}>
              <option value="cover">铺满</option>
              <option value="contain">完整</option>
            </select>
          </label>
          <span className={css.hint}>背景偏好仅保存在本机浏览器，不写入会话。</span>
        </div>
      )}

      {showCheckpoints && (
        <div className={css.extrasPanel}>
          <div className={css.extrasRow}>
            <TextInput value={cpName} onChange={setCpName} placeholder="存档名（可留空）" />
            <Button variant="ghost" onClick={() => void saveCheckpoint()} disabled={busy || play === undefined}>
              存档到此处
            </Button>
            <Button variant="ghost" onClick={() => void branchFrom(undefined)} disabled={busy || play === undefined}>
              从当前开分支
            </Button>
          </div>
          {checkpoints.length === 0
            ? <Empty text="还没有存档点。" />
            : checkpoints.map(cp => (
                <div key={cp.id} className={css.extrasRow}>
                  <span>{cp.name}</span>
                  <span className={css.hint}>{new Date(cp.createdAt).toLocaleString('zh-CN')}</span>
                  <span style={{ flex: 1 }} />
                  <Button variant="ghost" onClick={() => {
                    if (confirmAction(`回到存档点「${cp.name}」？当前会话之后的内容会保留在分支里。`)) void openCheckpoint(cp.id)
                  }} disabled={busy}>回到这里</Button>
                  <Button variant="ghost" onClick={() => void branchFrom(cp)} disabled={busy}>开分支</Button>
                </div>
              ))}
        </div>
      )}

      {/* Group send: a line that triggers the configured group-reply policy. */}
      <div className={css.extrasRow}>
        <TextInput value={groupText} onChange={setGroupText} placeholder="群聊发送：说一句让在场角色接话…" />
        <Button variant="ghost" onClick={() => void groupSend()} disabled={busy || play === undefined || groupText.trim() === ''}>
          群聊发送
        </Button>
      </div>

      {/* Invisible carrier: kept so the background prefs have a live DOM hook. */}
      <span aria-hidden="true" data-background-preview={bg.enabled ? 'on' : 'off'} style={backgroundStyle} />
    </div>
  )
}
