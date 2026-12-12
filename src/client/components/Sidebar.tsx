/**
 * Left icon rail of the night-voyage shell: a 64px column of emoji buttons
 * over the `--nvt-*` token layer. Pure props — navigation lives in the store
 * the shell hands down.
 */
import css from '../TavernView.module.css'
import type { TavernPanel } from '../store.ts'

/** One rail entry: target panel, emoji glyph, tooltip. */
export interface SidebarItem {
  panel: TavernPanel
  icon: string
  title: string
}

/**
 * Highlight rule mirroring the prototype: chat counts as the plays entry,
 * character-detail as characters, import as settings.
 */
export function sidebarActive(entry: TavernPanel, current: TavernPanel): boolean {
  switch (current) {
    case 'chat':
    case 'plays':
      return entry === 'plays'
    case 'character-detail':
    case 'characters':
      return entry === 'characters'
    case 'import':
      return entry === 'settings'
    default:
      return entry === current
  }
}

export function Sidebar(props: {
  current: TavernPanel
  items: readonly SidebarItem[]
  onSelect: (panel: TavernPanel) => void
  footerItems?: readonly SidebarItem[]
}) {
  return (
    <aside className={css.rail}>
      <div className={css.railLogo} aria-hidden="true">🕯</div>
      <nav className={css.railNav}>
        {props.items.map(item => (
          <button
            key={item.panel}
            type="button"
            className={`${css.railItem} ${sidebarActive(item.panel, props.current) ? css.railItemActive : ''}`}
            title={item.title}
            aria-label={item.title}
            aria-current={sidebarActive(item.panel, props.current) ? 'page' : undefined}
            onClick={() => props.onSelect(item.panel)}
          >
            {item.icon}
          </button>
        ))}
      </nav>
      <div className={css.railSpacer} />
      {props.footerItems !== undefined && props.footerItems.length > 0 && (
        <nav className={css.railNav}>
          {props.footerItems.map(item => (
            <button
              key={item.panel}
              type="button"
              className={`${css.railItem} ${sidebarActive(item.panel, props.current) ? css.railItemActive : ''}`}
              title={item.title}
              aria-label={item.title}
              aria-current={sidebarActive(item.panel, props.current) ? 'page' : undefined}
              onClick={() => props.onSelect(item.panel)}
            >
              {item.icon}
            </button>
          ))}
        </nav>
      )}
    </aside>
  )
}
