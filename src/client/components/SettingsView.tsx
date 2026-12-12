/**
 * Settings screen (设置): session defaults (model/provider, multi-agent,
 * author note), the three-way style switch (dsh / classic / nvt), and an
 * entry point into import / export. Session-level toggles live on the active
 * play; persist them through updatePlay. The style choice is a global pref.
 */
import { useEffect, useState } from 'react'
import type { PlaySummary, TavernStyle } from '../../types.ts'
import type { TavernApi } from '../api.ts'
import css from '../TavernView.module.css'
import { TopBar } from './TopBar.tsx'
import { Toggle } from './Toggle.tsx'
import { Button, Empty, Field, Select, TextArea, TextInput } from './common.tsx'

export interface SettingsViewProps {
  api: TavernApi
  plays: PlaySummary[]
  activePlayId: string | null
  presets: { id: string; name: string }[]
  style: TavernStyle
  onStyle: (style: TavernStyle) => void
  onSelectPlay: (id: string) => void
  onGoToImport: () => void
  onChanged: () => void
  onError: (message: string) => void
}

export function SettingsView(props: SettingsViewProps): JSX.Element {
  const play = props.plays.find(p => p.id === props.activePlayId) ?? props.plays[0]
  const [modelId, setModelId] = useState('')
  const [provider, setProvider] = useState('')
  const [authorNote, setAuthorNote] = useState('')
  const [multiAgent, setMultiAgent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)

  // Model/provider are preset-level in the host; here we show the active
  // preset bound to the play and let the author note + multi-agent be edited
  // per play. Model/provider free-text fields are kept for parity with the
  // design but act as hints (the preset editor owns the real values).
  useEffect(() => {
    if (dirty) return
    setAuthorNote(play?.authorNote ?? '')
    setMultiAgent(play?.multiAgent ?? false)
  }, [play?.id, play?.authorNote, play?.multiAgent, dirty])

  const savePlay = async (): Promise<void> => {
    if (play === undefined) return
    setBusy(true)
    try {
      await props.api.updatePlay(play.id, { authorNote, multiAgent })
      setDirty(false)
      props.onChanged()
    } catch (e) {
      props.onError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={css.screen}>
      <TopBar title="设置" subtitle="· 会话默认值与外观">
        <Button variant="primary" onClick={() => void savePlay()} disabled={busy || play === undefined}>保存会话设置</Button>
      </TopBar>
      <div className={css.screenBody}>
        <div className={css.screenList}>
          <div className={css.sectionTitle}>作用于会话</div>
          <select
            className={css.fieldSelect}
            value={play?.id ?? ''}
            onChange={e => { setDirty(false); props.onSelectPlay(e.target.value) }}
          >
            {props.plays.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
          {props.plays.length === 0 && <Empty text="还没有会话，先创建一场扮演。" />}
        </div>
        <div className={css.screenScroll}>
          <div className={css.sectionTitle}>模型与 API</div>
          <div className={css.card}>
            <Field label="会话模型 ID（提示，实际由预设决定）">
              <TextInput value={modelId} onChange={setModelId} placeholder="留空使用默认" />
            </Field>
            <Field label="Provider（提示，实际由预设决定）">
              <TextInput value={provider} onChange={setProvider} placeholder="留空使用默认" />
            </Field>
            <Field label="预设">
              <Select
                value={play?.presetId}
                onChange={() => undefined}
                options={props.presets.map(p => ({ value: p.id, label: p.name }))}
                placeholder="默认"
              />
            </Field>
            <div className={css.hint}>预设的具体采样参数与模型路由请在「预设」页编辑。</div>
          </div>

          <div className={css.sectionTitle}>行为</div>
          <div className={css.card}>
            <div className={css.row}>
              <span>多 agent 模式（每角色独立 agent）</span>
              <Toggle checked={multiAgent} label="多 agent 模式" onChange={v => { setMultiAgent(v); setDirty(true) }} />
            </div>
            <Field label="作者注（chat depth 0 注入）">
              <TextArea
                value={authorNote}
                onChange={v => { setAuthorNote(v); setDirty(true) }}
                rows={4}
                placeholder="例如：这是一个发生在雨夜酒馆的故事…"
              />
            </Field>
            <div className={css.hint}>自动经历检查与开关请在「角色经历」页按角色设置。</div>
          </div>

          <div className={css.sectionTitle}>外观</div>
          <div className={css.card}>
            <Field label="酒馆样式">
              <Select
                value={props.style}
                onChange={v => props.onStyle((v ?? 'dsh') as TavernStyle)}
                options={[
                  { value: 'dsh', label: '跟随 DSH 主题' },
                  { value: 'classic', label: '经典酒馆（暗金）' },
                  { value: 'nvt', label: '经典夜航（暖金）' },
                ]}
              />
            </Field>
            <div className={css.hint}>样式即时生效并持久化；也可通过顶部的样式下拉切换。</div>
          </div>

          <div className={css.sectionTitle}>数据与迁移</div>
          <div className={css.card}>
            <div className={css.row}>
              <span>从 SillyTavern / TauriTavern 导入或导出</span>
              <Button variant="ghost" onClick={props.onGoToImport}>打开导入页</Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
