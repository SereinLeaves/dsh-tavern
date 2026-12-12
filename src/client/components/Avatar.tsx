/**
 * Round avatar with selection / main-character star states, shared by the
 * cast bar and the play list. Renders an `<img>` when a stored avatar value
 * resolves, else the first grapheme of the name.
 */
import css from '../TavernView.module.css'
import { avatarSrc } from '../avatar.ts'

export interface AvatarProps {
  /** Stored avatar value (data URL or tavern avatar path) — or a name fallback. */
  avatar?: string
  /** Name used for the fallback glyph (first grapheme) and the tooltip. */
  name: string
  size?: number
  active?: boolean
  /** Extra ring used when the avatar sits inside the cast bar. */
  bordered?: boolean
  /** Main-character star badge (first cast member). */
  showStar?: boolean
  title?: string
  onClick?: () => void
  className?: string
}

/** First grapheme of a name, for the avatar fallback glyph. */
export function firstGrapheme(value: string): string {
  const trimmed = value.trim()
  return trimmed === '' ? '?' : Array.from(trimmed)[0] ?? '?'
}

export function Avatar(props: AvatarProps) {
  const {
    size = 40,
    active = false,
    bordered = false,
    showStar = false,
  } = props
  const cls = [
    css.avatar,
    active ? css.avatarActive : '',
    bordered ? css.avatarBordered : '',
    props.onClick !== undefined ? css.avatarClickable : '',
    props.className ?? '',
  ].filter(Boolean).join(' ')
  const src = avatarSrc(props.avatar)
  const title = props.title ?? props.name
  return (
    <span
      className={cls}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.45) }}
      title={title}
      role={props.onClick !== undefined ? 'button' : undefined}
      tabIndex={props.onClick !== undefined ? 0 : undefined}
      onClick={props.onClick}
      onKeyDown={props.onClick !== undefined
        ? (event => {
            if (event.key === 'Enter' || event.key === ' ') props.onClick!()
          })
        : undefined}
    >
      {src !== undefined
        ? <img className={css.avatarImg} src={src} alt="" />
        : firstGrapheme(props.name)}
      {showStar && <span className={css.avatarStar} aria-hidden="true">★</span>}
    </span>
  )
}
