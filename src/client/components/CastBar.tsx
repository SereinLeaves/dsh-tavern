/**
 * Bottom cast bar of the characters screen: the ordered登场 selection
 * (first member is the protagonist) with clear + "进入会话" actions that
 * hand off to the play creation flow. Pure props; the selection state is the
 * new-play draft in the tavern store.
 */
import css from '../TavernView.module.css'
import { Avatar } from './Avatar.tsx'
import { Button } from './common.tsx'

/** Minimal character view the bar renders (mirrors ChatPanel's CharacterChoice). */
export interface CastCharacter {
  id: string
  name: string
  avatar?: string
}

export function CastBar(props: {
  characters: CastCharacter[]
  /** Resolve a cast id to its record (unknown ids are skipped). */
  resolve: (id: string) => CastCharacter | undefined
  creating?: boolean
  onClear: () => void
  onEnter: () => void
}) {
  const cast = props.characters
  return (
    <div className={css.castBar}>
      <span className={css.castBarLabel}>登场角色</span>
      <div className={css.castBarAvatars}>
        {cast.map((character, index) => (
          <Avatar
            key={character.id}
            avatar={character.avatar}
            name={character.name}
            size={36}
            bordered
            showStar={index === 0}
          />
        ))}
      </div>
      {cast.length === 0 && (
        <span className={css.castBarEmpty}>（点击卡片加入或移除 · 第 1 位为主角）</span>
      )}
      <span className={css.castBarSpacer} />
      <Button variant="ghost" onClick={props.onClear} disabled={cast.length === 0}>清空</Button>
      <Button
        variant="primary"
        disabled={cast.length === 0 || props.creating === true}
        onClick={props.onEnter}
      >
        进入会话{cast.length > 0 ? `（${cast.length} 人同场）` : ''}
      </Button>
    </div>
  )
}
