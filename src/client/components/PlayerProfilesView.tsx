/**
 * Player profiles screen (玩家档案): list + name/description editor backed by
 * the host `/tavern/player-profiles` CRUD. Profiles feed the `{{user}}`
 * template when a play's prompt is assembled.
 */
import { useEffect, useState } from 'react'
import type { PlayerProfile } from '../../types.ts'
import type { TavernApi } from '../api.ts'
import css from '../TavernView.module.css'
import { TopBar } from './TopBar.tsx'
import { Button, Empty, Field, TextArea, TextInput, confirmAction } from './common.tsx'

export interface PlayerProfilesViewProps {
  api: TavernApi
  profiles: PlayerProfile[]
  onChanged: () => void
  onError: (message: string) => void
}

export function PlayerProfilesView(props: PlayerProfilesViewProps): JSX.Element {
  const [activeId, setActiveId] = useState<string | null>(props.profiles[0]?.id ?? null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)

  const active = props.profiles.find(p => p.id === activeId)

  // Load the selected profile into the editor whenever it (or its content)
  // changes from outside; local keystrokes set `dirty` so a parent refresh
  // cannot clobber an in-progress edit.
  useEffect(() => {
    if (dirty) return
    setName(active?.name ?? '')
    setDescription(active?.description ?? '')
  }, [active?.id, active?.name, active?.description, dirty])

  const select = (id: string): void => {
    setDirty(false)
    setActiveId(id)
  }

  const create = async (): Promise<void> => {
    setBusy(true)
    try {
      const created = await props.api.createPlayerProfile({ name: '新玩家', description: '' })
      props.onChanged()
      setDirty(false)
      setActiveId(created.id)
      setName(created.name)
      setDescription(created.description)
    } catch (e) {
      props.onError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const save = async (): Promise<void> => {
    if (activeId === null) return
    setBusy(true)
    try {
      await props.api.updatePlayerProfile(activeId, { name: name.trim(), description })
      setDirty(false)
      props.onChanged()
    } catch (e) {
      props.onError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (): Promise<void> => {
    if (activeId === null || !confirmAction(`删除玩家档案「${active?.name ?? ''}」？`)) return
    setBusy(true)
    try {
      await props.api.deletePlayerProfile(activeId)
      props.onChanged()
      setDirty(false)
      setActiveId(null)
      setName('')
      setDescription('')
    } catch (e) {
      props.onError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={css.screen}>
      <TopBar title="玩家档案" subtitle="· {{user}} 展开">
        <Button variant="ghost" onClick={() => void create()} disabled={busy}>＋ 新建</Button>
        <Button variant="primary" onClick={() => void save()} disabled={busy || activeId === null}>保存</Button>
      </TopBar>
      <div className={css.screenBody}>
        <div className={css.screenList}>
          <div className={css.sectionTitle}>玩家档案</div>
          {props.profiles.length === 0 && <Empty text="还没有玩家档案，点「新建」创建一个。" />}
          {props.profiles.map(profile => (
            <button
              key={profile.id}
              type="button"
              className={`${css.listItem} ${profile.id === activeId ? css.listItemActive : ''}`}
              onClick={() => select(profile.id)}
            >
              <span className={css.listItemBody}>
                <span className={css.listItemName}>{profile.name}</span>
                <span className={css.listItemMeta}>{profile.description.slice(0, 40)}</span>
              </span>
            </button>
          ))}
        </div>
        <div className={css.screenScroll}>
          {active == null ? (
            <Empty text="选择一个玩家档案进行编辑。" />
          ) : (
            <>
              <div className={css.sectionTitle}>编辑 · {active.name}</div>
              <div className={css.card}>
                <Field label="玩家名称">
                  <TextInput value={name} onChange={v => { setName(v); setDirty(true) }} disabled={busy} />
                </Field>
                <Field label="玩家描述（展开到 {{user}}）">
                  <TextArea
                    value={description}
                    onChange={v => { setDescription(v); setDirty(true) }}
                    rows={8}
                    disabled={busy}
                    placeholder="描述玩家角色的身份、性格与与角色的关系…"
                  />
                </Field>
                <div className={css.hint}>
                  生成请求会统一展开 {'{{user}}'}，把这段描述替换进角色提示。在会话设置里选择要使用的档案。
                </div>
                <div className={css.row}>
                  <Button variant="danger" onClick={() => void remove()} disabled={busy}>删除档案</Button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
