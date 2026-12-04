import type { Draft } from 'immer'
import { useEditor } from '../../core/store'
import type { Bans, Template } from '../../core/types'
import { ChipList, Section, Help } from '../fields'
import { V, nameOf } from '../../core/vocab'
import { tr, trn } from '../../i18n'

const edit = (label: string, fn: (d: Draft<Template>) => void) => useEditor.getState().edit(label, fn)
type BanKey = 'heroes' | 'skills' | 'magics' | 'items' | 'units'

const PRESETS: { label: string; hint: string; key: BanKey; ids: string[] }[] = [
  { label: tr("Против сдачи и бегства"), hint: tr("Как в 23 встроенных шаблонах"), key: 'items', ids: ['voodoosh_doll_artifact', 'flag_of_truce_artifact', 'shackles_of_war_artifact'] },
  { label: tr("Против быстрого перемещения"), hint: tr("Набор из дуэльных шаблонов: Jebus Outcast, Maze, Sprint и др."), key: 'items', ids: ['voodoosh_doll_artifact', 'flag_of_truce_artifact', 'wanderers_way_boots_of_travel_artifact', 'wanderers_way_backpack_artifact', 'pole_star_artifact', 'shackles_of_war_artifact', 'swamp_boots_artifact', 'magic_key_ring_artifact', 'seven_league_boots_artifact'] },
  { label: tr("Заклинания перемещения"), hint: tr("Как в шаблонах Arcade, Symmetry, Trinity"), key: 'magics', ids: ['neutral_magic_light_gate', 'neutral_magic_dimension_door', 'neutral_magic_shadow_form', 'neutral_magic_pocket_dimension'] },
  { label: tr("Осада (турнир, арена)"), hint: tr("Запрещена во всех встроенных турнирах и аренах"), key: 'skills', ids: ['skill_siege'] },
]

const GROUPS: { key: BanKey; title: string; hint: string; opts: () => ReturnType<typeof V.items> }[] = [
  { key: 'items', title: tr("Артефакты"), hint: tr("Не появляются на карте случайно. Бонусы шаблона их всё равно выдают."), opts: V.items },
  { key: 'magics', title: tr("Заклинания"), hint: tr("Недоступны в гильдиях магов и святилищах."), opts: V.magics },
  { key: 'skills', title: tr("Навыки"), hint: tr("Не предлагаются при повышении уровня."), opts: V.skills },
  { key: 'heroes', title: tr("Герои"), hint: tr("Нельзя выбрать и нанять."), opts: V.heroes },
  { key: 'units', title: tr("Существа"), hint: tr("Во встроенных шаблонах не используется."), opts: V.units },
]

export function BansPage() {
  const doc = useEditor(s => s.doc)!
  const bans = doc.globalBans
  const nested = (doc.gameRules as Record<string, unknown>).globalBans as Partial<Bans> | undefined
  const get = (k: BanKey): string[] => (bans[k] as string[] | undefined) ?? []
  const set = (k: BanKey, list: string[]) => edit(tr("Запреты"), d => { (d.globalBans as Record<string, unknown>)[k] = list })
  return (
    <div className="page">
      <div className="page-inner">
        <h1>{tr("Запреты")}</h1>
        <p className="lead">{tr("Что игра не будет выдавать на этой карте. Наведите на элемент, чтобы увидеть его идентификатор.")}</p>
        {nested && (
          <p className="help warn-text" style={{ marginBottom: 12 }}>{trn("В файле есть второй список запретов внутри {0} (как в шаблоне Vendetta). Неизвестно, читает ли его игра.{1}", [<code>gameRules.globalBans</code>, ' '])}<button className="btn small" onClick={() => edit(tr("Перенести запреты"), d => {
              const g = d.gameRules as Record<string, unknown>
              const n = g.globalBans as Partial<Bans>
              for (const k of ['heroes', 'skills', 'magics', 'items', 'units'] as const) {
                const add = n?.[k] ?? []
                d.globalBans[k] = [...new Set([...(d.globalBans[k] ?? []), ...add])]
              }
              delete g.globalBans
            })}>{tr("Перенести в общий список")}</button>
          </p>
        )}
        <div className="row" style={{ flexWrap: 'wrap', marginBottom: 14 }}>
          <span className="muted">{tr("Готовые наборы:")}</span>
          {PRESETS.map(p => (
            <button key={p.label} className="btn small secondary" title={p.hint} onClick={() => set(p.key, [...new Set([...get(p.key), ...p.ids])])}>+ {p.label}</button>
          ))}
        </div>
        {GROUPS.map(g => {
          const list = get(g.key)
          const dupes = list.filter((x, i) => list.indexOf(x) !== i)
          return (
            <Section key={g.key} title={g.title} aside={<span className="pill">{list.length}</span>}>
              <div style={{ gridColumn: '1 / -1', display: 'grid', gap: 6 }}>
                <Help>{g.hint} <code className="field-key">globalBans.{g.key}</code></Help>
                <ChipList value={list} options={g.opts()} labelOf={nameOf} onChange={l => set(g.key, l)} placeholder={tr("поиск по названию или id…")} />
                {dupes.length > 0 && <p className="help warn-text">{tr("Повторяется: {0}.", [dupes.join(', ')])}{" "}<button className="btn small" onClick={() => set(g.key, [...new Set(list)])}>{tr("Убрать повторы")}</button></p>}
              </div>
            </Section>
          )
        })}
      </div>
    </div>
  )
}
