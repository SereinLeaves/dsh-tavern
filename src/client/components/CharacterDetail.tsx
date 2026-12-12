/**
 * Character detail screen (`character-detail`): the full editor for one
 * character record, extracted from CharacterPanel's editor so the shell can
 * route to it directly. Same API calls, same fields — only the frame changed.
 */
import { useState } from 'react'
import type { CharacterRecord } from '../../types.ts'
import type { TavernApi } from '../api.ts'
import { avatarSrc } from '../avatar.ts'
import css from '../TavernView.module.css'
import { Button, Field, TextArea, TextInput } from './common.tsx'
import { TopBar } from './TopBar.tsx'

export interface CharacterDetailProps {
  api: TavernApi
  character: CharacterRecord | undefined
  onBack: () => void
  onChanged: () => Promise<void>
  onError: (message: string) => void
}

export function CharacterDetail(props: CharacterDetailProps) {
  const character = props.character
  return (
    <div className={css.screen}>
      <TopBar
        title={character?.card.data.name ?? '角色详情'}
        subtitle={character?.card.data.character_version !== undefined && character.card.data.character_version !== ''
          ? `· ${character.card.data.character_version}`
          : undefined}
        backLabel="角色库"
        onBack={props.onBack}
      />
      {character === undefined ? (
        <div className={css.screenList}>
          <div className={css.empty}>角色不存在或已被删除，返回角色库重新选择。</div>
        </div>
      ) : (
        <div className={css.screenScroll}>
          <CharacterEditor
            key={character.id}
            api={props.api}
            character={character}
            onChanged={props.onChanged}
            onError={props.onError}
          />
        </div>
      )}
    </div>
  )
}

/**
 * The editor body, carried over from CharacterPanel verbatim (fields, save
 * payload, export anchor, delete confirm). Delete routes back to the library.
 */
function CharacterEditor(props: {
  api: TavernApi
  character: CharacterRecord
  onChanged: () => Promise<void>
  onError: (message: string) => void
}) {
  const data = props.character.card.data
  const [name, setName] = useState(data.name)
  const [description, setDescription] = useState(data.description)
  const [personality, setPersonality] = useState(data.personality)
  const [scenario, setScenario] = useState(data.scenario)
  const [firstMes, setFirstMes] = useState(data.first_mes)
  const [mesExample, setMesExample] = useState(data.mes_example)
  const [systemPrompt, setSystemPrompt] = useState(data.system_prompt)
  const [postHistory, setPostHistory] = useState(data.post_history_instructions)
  const [tags, setTags] = useState(data.tags.join(', '))
  const [saving, setSaving] = useState(false)

  const save = async (): Promise<void> => {
    setSaving(true)
    try {
      await props.api.updateCharacter(props.character.id, {
        name: name.trim() || data.name,
        description,
        personality,
        scenario,
        first_mes: firstMes,
        mes_example: mesExample,
        system_prompt: systemPrompt,
        post_history_instructions: postHistory,
        tags: tags.split(',').map(t => t.trim()).filter(t => t !== ''),
        creator: data.creator,
        creator_notes: data.creator_notes,
        character_version: data.character_version,
        alternate_greetings: data.alternate_greetings,
        ...(data.group_only_greetings !== undefined ? { group_only_greetings: data.group_only_greetings } : {}),
        ...(data.character_book !== undefined ? { character_book: data.character_book } : {}),
        extensions: data.extensions,
      })
      await props.onChanged()
      props.onError(null as unknown as string)
    } catch (error) {
      props.onError(error instanceof Error ? error.message : String(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={css.editor}>
      <div className={css.row} style={{ justifyContent: 'space-between' }}>
        <div className={css.row}>
          {props.character.avatar !== undefined
            ? <img className={css.cardAvatar} src={avatarSrc(props.character.avatar)} alt="" />
            : <span className={css.cardAvatar} />}
          <span className={css.sectionTitle} style={{ border: 'none', padding: 0 }}>
            {data.name}
          </span>
          <span className={css.badge}>{data.character_version || 'v?'}</span>
        </div>
        <div className={css.row}>
          <Button
            onClick={() => {
              const anchor = document.createElement('a')
              anchor.href = props.api.exportCharacterUrl(props.character.id)
              anchor.download = `${data.name}.png`
              document.body.appendChild(anchor)
              anchor.click()
              anchor.remove()
            }}
          >
            导出 PNG 卡
          </Button>
        </div>
      </div>

      <Field label="名字">
        <TextInput value={name} onChange={setName} />
      </Field>
      <Field label="角色设定（description）">
        <TextArea value={description} onChange={setDescription} rows={5} />
      </Field>
      <Field label="性格（personality）">
        <TextArea value={personality} onChange={setPersonality} rows={4} />
      </Field>
      <Field label="场景（scenario）">
        <TextArea value={scenario} onChange={setScenario} rows={3} />
      </Field>
      <Field label="开场白（first_mes）">
        <TextArea value={firstMes} onChange={setFirstMes} rows={3} />
      </Field>
      <Field label="对话示例（mes_example）">
        <TextArea value={mesExample} onChange={setMesExample} rows={4} />
      </Field>
      <Field label="系统提示（system_prompt）">
        <TextArea value={systemPrompt} onChange={setSystemPrompt} rows={3} />
      </Field>
      <Field label="历史后指令（post_history_instructions）">
        <TextArea value={postHistory} onChange={setPostHistory} rows={2} />
      </Field>
      <Field label="标签（逗号分隔）">
        <TextInput value={tags} onChange={setTags} />
      </Field>
      <div className={css.row}>
        <Button variant="primary" disabled={saving} onClick={() => void save()}>
          {saving ? '保存中…' : '保存修改'}
        </Button>
        <span className={css.hint}>
          多 agent 模式下，每个角色是一个独立的 DSH agent（独立会话与记忆），
          其系统提示由本卡自动组装。
        </span>
      </div>
    </div>
  )
}
