import { tr } from '../i18n'
// Russian descriptions for generator identifiers (content lists, content pools), built from the
// parts of the id. The id itself stays visible next to the description.

const KIND: Record<string, string> = {
  base: tr("основа"), item: tr("артефакты"), pandora: tr("ящики Пандоры"), hire: tr("жилища"), unit_bank: tr("банки существ"),
  res_bank: tr("банки ресурсов"), stat: tr("параметры героя"), magic: tr("магия"),
}
const ZONE: Record<string, string> = {
  start: tr("стартовая зона"), side: tr("боковая зона"), treasure: tr("сокровищница"), supertreasure: tr("супер-сокровищница"), center: tr("центр"),
  connector: tr("переход"), second_spawn: tr("второй старт"), side_spawn: tr("боковой старт"), corner_treasure: tr("угловая сокровищница"),
  center_treasure: tr("центральная сокровищница"), side_army: tr("боковая (армия)"), side_gold: tr("боковая (золото)"), side2: tr("боковая 2"),
  trunk: tr("ствол"), branch: tr("ветвь"), green: tr("зелёная"), yellow: tr("жёлтая"), red: tr("красная"), blue: tr("синяя"), orange: tr("оранжевая"), violet: tr("фиолетовая"),
}
const WEALTH: Record<string, string> = {
  very_poor: tr("очень бедно"), poor: tr("бедно"), medium: tr("средне"), rich: tr("богато"), zero: tr("без ресурсов"), rich_no_scrolls: tr("богато, без свитков"),
}

const WORD: [RegExp, string][] = [
  [/guarded_resource_banks/, tr("охраняемые банки ресурсов")], [/guarded_units_banks/, tr("охраняемые банки существ")],
  [/resource_banks/, tr("банки ресурсов")], [/units_banks/, tr("банки существ")], [/hero_stats_and_skills/, tr("параметры и навыки героя")],
  [/hero_stats/, tr("параметры героя")], [/hero_buff/, tr("усиления героя")], [/hero_exp/, tr("опыт героя")], [/hero_banks/, tr("развитие героя")],
  [/random_hires/, tr("случайные жилища")], [/random_items/, tr("случайные артефакты")], [/mythic_scroll_box/, tr("мифические свитки")],
  [/enchanted_scroll_box/, tr("зачарованные свитки")], [/scroll_box/, tr("магические свитки")], [/pandora_box/, tr("ящики Пандоры")],
  [/rare_mines/, tr("редкие шахты")], [/basic_storage/, tr("склады")], [/basic_resources/, tr("базовые ресурсы")], [/rare_resources/, tr("редкие ресурсы")],
  [/special_resources/, tr("особые ресурсы")], [/vision_buildings/, tr("постройки обзора")], [/commons?_magic/, tr("обычная магия")],
  [/uncommons?_magic/, tr("необычная магия")], [/magic/, tr("магия")], [/prison/, tr("клетка героя")], [/utopia/, tr("утопии")],
  [/interact/, tr("постройки")], [/army/, tr("армия")], [/stats_and_gold/, tr("параметры и золото")], [/non_content/, tr("особые объекты")],
]
const MOD: [RegExp, string][] = [
  [/_tier_(\d)(?:_|$)/, tr("ур. $1")], [/low_tier/, tr("низкий ур.")], [/high_tier/, tr("высокий ур.")], [/by_biome/, tr("по биому")],
  [/no_biome_restriction/, tr("без привязки к биому")], [/only_biome_restriction/, tr("только своего биома")], [/_epic_/, tr("эпические")],
  [/_uncommon_/, tr("необычные")], [/_common_/, tr("обычные")], [/_base$/, tr("обычный набор")], [/_pro$/, tr("усиленный набор")], [/_treasure$/, tr("для сокровищниц")],
]

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const title = (s: string) => s.split('_').map(cap).join(' ')

const EXACT: Record<string, string> = {
  template_pool_mlyn_special_zones: tr("Пул шаблона Sand Clover: особые зоны"),
  basic_content_list_basic_mines: tr("Базовые шахты"), basic_content_list_special_mines: tr("Особые шахты"),
  content_list_basic_mines: tr("Базовые шахты (взвешенно)"), content_list_special_mines: tr("Особые шахты (взвешенно)"),
  content_list_building_special: tr("Особые постройки"), content_list_basic_buildings: tr("Базовые постройки"),
  content_list_building_buff_movepoints: tr("Постройки на очки перемещения"), content_list_town_gates: tr("Городские врата"),
  content_list_building_common_guarded_resource_bank_fix: tr("Охраняемые банки ресурсов, обычные (исправленный набор)"),
  content_pool_resources_start_zone_jebus_cross: tr("Ресурсы: стартовая зона (Jebus Cross)"),
  content_pool_resources_treasure_zone_jebus_cross: tr("Ресурсы: сокровищница (Jebus Cross)"),
  content_pool_guarded_objects_start_zone_jebus_cross: tr("Объекты под охраной: стартовая зона (Jebus Cross)"),
  content_pool_unguarded_objects_start_zone_jebus_cross: tr("Объекты без охраны: стартовая зона (Jebus Cross)"),
  content_pool_guarded_objects_treasure_zone_jebus_cross: tr("Объекты под охраной: сокровищница (Jebus Cross)"),
  content_pool_unguarded_objects_treasure_zone_jebus_cross: tr("Объекты без охраны: сокровищница (Jebus Cross)"),
  content_pool_default_guarded: tr("Пул по умолчанию: под охраной"), content_pool_default_unguarded: tr("Пул по умолчанию: без охраны"),
  content_pool_default_resources: tr("Пул по умолчанию: ресурсы"), template_pool_default: tr("Пул шаблона по умолчанию"),
}

/** Russian description of a content list or pool id, or undefined if it is not recognised. */
export function ruIdLabel(id: string): string | undefined {
  if (EXACT[id]) return EXACT[id]
  let m = /^classic_template_pool_random_(unguarded_)?t(\d)_(.+)$/.exec(id)
  if (m) return tr("Случайный пул, ур. {0}: {1}{2}", [m[2], KIND[m[3]] ?? m[3], m[1] ? tr(" (без охраны)") : ''])
  m = /^content_pool_general_resources_(.+?)_zone_(.+)$/.exec(id)
  if (m) return tr("Ресурсы: {0}, {1}", [ZONE[m[1]] ?? m[1], WEALTH[m[2]] ?? m[2]])
  if (id === 'content_pool_general_resources_dust_only') return tr("Ресурсы: только алхимическая пыль")
  m = /^(?:content_pool_template_|template_pool_|content_pool_)(.+?)(?:_pools)?_(guarded|unguarded)_(.+?)(?:_zone)?(?:_(\d))?$/.exec(id)
  if (m && !/building|pickup|list/.test(id)) {
    const role = ZONE[m[3]] ?? m[3].replace(/_/g, ' ')
    return tr("Пул шаблона {0}: {1}, {2}{3}", [title(m[1]), m[2] === 'guarded' ? tr("под охраной") : tr("без охраны"), role, m[4] ? ' ' + m[4] : ''])
  }
  if (/content_list|template_pool_.+_(building|pickup)/.test(id)) {
    const tpl = /^template_pool_(.+?)_(building|pickup)/.exec(id)?.[1]
    const thing = WORD.find(([re]) => re.test(id))?.[1]
    if (!thing) return undefined
    const mods = MOD.filter(([re]) => re.test(id)).map(([re, t]) => id.replace(new RegExp('.*?' + re.source + '.*'), t))
    const kind = /pickup/.test(id) ? tr("находки") : tr("постройки")
    return `${cap(thing)}${mods.length ? ', ' + mods.join(', ') : ''}${tpl ? tr(" (шаблон {0})", [title(tpl)]) : ''}${/pickup/.test(id) && !/scroll|pandora|items/.test(id) ? ` — ${kind}` : ''}`
  }
  return undefined
}
