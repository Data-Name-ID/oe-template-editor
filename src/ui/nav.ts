import { useEditor } from '../core/store'
import type { Issue } from '../core/validate'

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
export const MOD = isMac ? '⌘' : 'Ctrl+'

export function jumpToIssue(i: Issue) {
  const st = useEditor.getState()
  if (i.variant !== undefined && i.variant !== st.variant) st.setVariant(i.variant)
  if (i.zone) { st.setSection('map'); st.select({ kind: 'zone', name: i.zone }) }
  else if (i.connection) {
    st.setSection('map')
    const v = st.doc?.variants[i.variant ?? st.variant]
    const idx = v?.connections.findIndex(c => c.name === i.connection) ?? -1
    if (idx >= 0) st.select({ kind: 'connection', index: idx })
  } else if (i.section) st.setSection(i.section)
}

