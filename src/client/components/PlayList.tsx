/**
 * Session desk (`plays` screen): every tavern play with its cast avatar
 * stack, extracted from ChatPanel's play sidebar. Opening a play routes to
 * the chat screen and retains its DSH session through the shell's
 * selectPlay — the chat logic itself stays in ChatPanel untouched.
 */
import { useMemo, useState } from 'react'
import type { PlaySummary } from '../../types.ts'
import { avatarSrc } from '../avatar.ts'
import type { CharacterChoice } from './ChatPanel.tsx'
import css from '../TavernView.module.css'
import { Button, Empty, confirmAction } from './common.tsx'
import { TopBar } from './TopBar.tsx'

export interface PlayListProps {
  plays: PlaySummary[]
  characters: CharacterChoice[]
  activePlayId: string | null
  onSelectPlay: (id: string) => void
  /** Start the multi-select flow (routes to the characters screen). */
  onCreatePlay: () => void
  onDeletePlay: (id: string) => void
}

function firstGrapheme(value: string): string {
  const trimmed = value.trim()
  return trimmed === '' ? '?' : Array.from(trimmed)[0] ?? '?'
}

/** Play records carry ISO strings; render a coarse recency label for the desk. */
function relativeTime(iso: string): string {
  const at = Date.parse(iso)
  if (Number.isNaN(at)) return ''
  const min = Math.floor((Date.now() - at) / 60_000)
  if (min < 1) return '刚刚'
  if (min < 60) return `${min} 分钟前`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr} 小时前`
  return `${Math.floor(hr / 24)} 天前`
}

export function PlayList(props: PlayListProps) {
  const [search, setSearch] = useState('')

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (query === '') return props.plays
    return props.plays.filter(play => {
      const names = play.characterIds
        .map(id => props.characters.find(character => character.id === id)?.name ?? '')
        .join(' ')
      return play.title.toLowerCase().includes(query) || names.toLowerCase().includes(query)
    })
  }, [props.plays, props.characters, search])

  return (
    <div className={css.screen}>
      <TopBar title="会话书桌" subtitle={`· ${props.plays.length} 场会话`}>
        <input
          className={css.screenSearch}
          value={search}
          placeholder="搜索会话…"
          aria-label="搜索会话"
          onChange={event => setSearch(event.target.value)}
        />
        <Button variant="primary" onClick={props.onCreatePlay}>新建会话</Button>
      </TopBar>
      <div className={css.screenList}>
        {visible.length === 0 && (
          <Empty
            text={props.plays.length === 0
              ? '还没有会话。点击「新建会话」去角色库挑选旅人。'
              : '没有匹配的会话。'}
          />
        )}
        {visible.map(play => {
          const cast = play.characterIds
            .map(id => props.characters.find(character => character.id === id))
            .filter((character): character is CharacterChoice => character !== undefined)
          const names = cast.map(character => character.name).join('、')
          return (
            <div
              key={play.id}
              className={`${css.deskRow} ${play.id === props.activePlayId ? css.deskRowActive : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => props.onSelectPlay(play.id)}
              onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') props.onSelectPlay(play.id)
              }}
            >
              <span className={css.playAvatarStack} aria-hidden="true">
                {cast.slice(0, 3).map(character => (
                  character.avatar !== undefined
                    ? <img key={character.id} className={css.playAvatar} src={avatarSrc(character.avatar)} alt="" />
                    : (
                        <span key={character.id} className={css.playAvatar}>
                          {firstGrapheme(character.name)}
                        </span>
                      )
                ))}
                {cast.length > 3 && <span className={css.playAvatarMore}>+{cast.length - 3}</span>}
              </span>
              <span className={css.listItemBody}>
                <span className={css.playTitle}>{play.title}</span>
                <span className={css.playMeta}>
                  {cast.length > 0
                    ? `${names.slice(0, 40)}${names.length > 40 ? '…' : ''}`
                    : `${play.characterIds.length} 位角色`}
                  {` · ${play.characterIds.length} 角${play.multiAgent ? '·多 agent' : '·经典'}`}
                </span>
              </span>
              <span className={css.deskRight}>
                <span className={css.deskTime}>{relativeTime(play.updatedAt)}</span>
                {play.id === props.activePlayId && <span className={css.deskBadge}>进行中</span>}
                <button
                  type="button"
                  className={css.deskDelete}
                  title={`删除会话「${play.title}」`}
                  onClick={event => {
                    event.stopPropagation()
                    if (confirmAction(`删除会话「${play.title}」？相关 DSH 会话将一并删除。`)) {
                      props.onDeletePlay(play.id)
                    }
                  }}
                >
                  删除
                </button>
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
