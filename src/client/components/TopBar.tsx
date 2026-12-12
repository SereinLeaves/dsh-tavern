/**
 * Common top bar for shell screens: title / subtitle, an optional back link
 * and a right-hand action slot. Pure props over the `--nvt-*` tokens.
 */
import type { ReactNode } from 'react'
import css from '../TavernView.module.css'

export function TopBar(props: {
  title: string
  subtitle?: string
  backLabel?: string
  onBack?: () => void
  children?: ReactNode
}) {
  return (
    <div className={css.screenTopbar}>
      {props.onBack !== undefined && (
        <button
          type="button"
          className={css.screenBack}
          onClick={props.onBack}
        >
          ← {props.backLabel ?? '返回'}
        </button>
      )}
      <span className={css.screenTitle}>{props.title}</span>
      {props.subtitle !== undefined && (
        <span className={css.screenSubtitle}>{props.subtitle}</span>
      )}
      <span className={css.screenSpacer} />
      {props.children}
    </div>
  )
}
