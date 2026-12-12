/**
 * Switch control for settings-style rows (prototype `Toggle`), restyled over
 * the `--nvt-*` tokens. Pure props.
 */
import css from '../TavernView.module.css'

export function Toggle(props: {
  checked: boolean
  onChange: (checked: boolean) => void
  label?: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.checked}
      aria-label={props.label}
      disabled={props.disabled}
      className={`${css.toggle} ${props.checked ? css.toggleOn : ''}`}
      onClick={() => props.onChange(!props.checked)}
    >
      <span className={css.toggleThumb} aria-hidden="true" />
    </button>
  )
}
