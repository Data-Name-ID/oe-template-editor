// Russian descriptions for generator identifiers (content lists, content pools), built from the
// parts of the id. The id itself stays visible next to the description.

const KIND: Record<string, string> = {
  base: 'основа', item: 'артефакты', pandora: 'ящики Пандоры', hire: 'жилища', unit_bank: 'банки существ',
  res_bank: 'банки ресурсов', stat: 'параметры героя', magic: 'магия',
}
const ZONE: Record<string, string> = {
  start: 'стартовая зона', side: 'боковая зона', treasure: 'сокровищница', supertreasure: 'супер-сокровищница', center: 'центр',
  connector: 'переход', second_spawn: 'второй старт', side_spawn: 'боковой старт', corner_treasure: 'угловая сокровищница',
  center_treasure: 'центральная сокровищница', side_army: 'боковая (армия)', side_gold: 'боковая (золото)', side2: 'боковая 2',
  trunk: 'ствол', branch: 'ветвь', green: 'зелёная', yellow: 'жёлтая', red: 'красная', blue: 'синяя', orange: 'оранжевая', violet: 'фиолетовая',
}
const WEALTH: Record<string, string> = {
  very_poor: 'очень бедно', poor: 'бедно', medium: 'средне', rich: 'богато', zero: 'без ресурсов', rich_no_scrolls: 'богато, без свитков',
}

const WORD: [RegExp, string][] = [
  [/guarded_resource_banks/, 'охраняемые банки ресурсов'], [/guarded_units_banks/, 'охраняемые банки существ'],
  [/resource_banks/, 'банки ресурсов'], [/units_banks/, 'банки существ'], [/hero_stats_and_skills/, 'параметры и навыки героя'],
  [/hero_stats/, 'параметры героя'], [/hero_buff/, 'усиления героя'], [/hero_exp/, 'опыт героя'], [/hero_banks/, 'развитие героя'],
  [/random_hires/, 'случайные жилища'], [/random_items/, 'случайные артефакты'], [/mythic_scroll_box/, 'мифические свитки'],
  [/enchanted_scroll_box/, 'зачарованные свитки'], [/scroll_box/, 'магические свитки'], [/pandora_box/, 'ящики Пандоры'],
  [/rare_mines/, 'редкие шахты'], [/basic_storage/, 'склады'], [/basic_resources/, 'базовые ресурсы'], [/rare_resources/, 'редкие ресурсы'],
  [/special_resources/, 'особые ресурсы'], [/vision_buildings/, 'постройки обзора'], [/commons?_magic/, 'обычная магия'],
  [/uncommons?_magic/, 'необычная магия'], [/magic/, 'магия'], [/prison/, 'клетка героя'], [/utopia/, 'утопии'],
  [/interact/, 'постройки'], [/army/, 'армия'], [/stats_and_gold/, 'параметры и золото'], [/non_content/, 'особые объекты'],
]
const MOD: [RegExp, string][] = [
  [/_tier_(\d)(?:_|$)/, 'ур. $1'], [/low_tier/, 'низкий ур.'], [/high_tier/, 'высокий ур.'], [/by_biome/, 'по биому'],
  [/no_biome_restriction/, 'без привязки к биому'], [/only_biome_restriction/, 'только своего биома'], [/_epic_/, 'эпические'],
  [/_uncommon_/, 'необычные'], [/_common_/, 'обычные'], [/_base$/, 'обычный набор'], [/_pro$/, 'усиленный набор'], [/_treasure$/, 'для сокровищниц'],
]

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const title = (s: string) => s.split('_').map(cap).join(' ')

const EXACT: Record<string, string> = {
  template_pool_mlyn_special_zones: 'Пул шаблона Sand Clover: особые зоны',
  basic_content_list_basic_mines: 'Базовые шахты', basic_content_list_special_mines: 'Особые шахты',
  content_list_basic_mines: 'Базовые шахты (взвешенно)', content_list_special_mines: 'Особые шахты (взвешенно)',
  content_list_building_special: 'Особые постройки', content_list_basic_buildings: 'Базовые постройки',
  content_list_building_buff_movepoints: 'Постройки на очки перемещения', content_list_town_gates: 'Городские врата',
  content_list_building_common_guarded_resource_bank_fix: 'Охраняемые банки ресурсов, обычные (исправленный набор)',
  content_pool_resources_start_zone_jebus_cross: 'Ресурсы: стартовая зона (Jebus Cross)',
  content_pool_resources_treasure_zone_jebus_cross: 'Ресурсы: сокровищница (Jebus Cross)',
  content_pool_guarded_objects_start_zone_jebus_cross: 'Объекты под охраной: стартовая зона (Jebus Cross)',
  content_pool_unguarded_objects_start_zone_jebus_cross: 'Объекты без охраны: стартовая зона (Jebus Cross)',
  content_pool_guarded_objects_treasure_zone_jebus_cross: 'Объекты под охраной: сокровищница (Jebus Cross)',
  content_pool_unguarded_objects_treasure_zone_jebus_cross: 'Объекты без охраны: сокровищница (Jebus Cross)',
  content_pool_default_guarded: 'Пул по умолчанию: под охраной', content_pool_default_unguarded: 'Пул по умолчанию: без охраны',
  content_pool_default_resources: 'Пул по умолчанию: ресурсы', template_pool_default: 'Пул шаблона по умолчанию',
}

/** Russian description of a content list or pool id, or undefined if it is not recognised. */
export function ruIdLabel(id: string): string | undefined {
  if (EXACT[id]) return EXACT[id]
  let m = /^classic_template_pool_random_(unguarded_)?t(\d)_(.+)$/.exec(id)
  if (m) return `Случайный пул, ур. ${m[2]}: ${KIND[m[3]] ?? m[3]}${m[1] ? ' (без охраны)' : ''}`
  m = /^content_pool_general_resources_(.+?)_zone_(.+)$/.exec(id)
  if (m) return `Ресурсы: ${ZONE[m[1]] ?? m[1]}, ${WEALTH[m[2]] ?? m[2]}`
  if (id === 'content_pool_general_resources_dust_only') return 'Ресурсы: только алхимическая пыль'
  m = /^(?:content_pool_template_|template_pool_|content_pool_)(.+?)(?:_pools)?_(guarded|unguarded)_(.+?)(?:_zone)?(?:_(\d))?$/.exec(id)
  if (m && !/building|pickup|list/.test(id)) {
    const role = ZONE[m[3]] ?? m[3].replace(/_/g, ' ')
    return `Пул шаблона ${title(m[1])}: ${m[2] === 'guarded' ? 'под охраной' : 'без охраны'}, ${role}${m[4] ? ' ' + m[4] : ''}`
  }
  if (/content_list|template_pool_.+_(building|pickup)/.test(id)) {
    const tpl = /^template_pool_(.+?)_(building|pickup)/.exec(id)?.[1]
    const thing = WORD.find(([re]) => re.test(id))?.[1]
    if (!thing) return undefined
    const mods = MOD.filter(([re]) => re.test(id)).map(([re, t]) => id.replace(new RegExp('.*?' + re.source + '.*'), t))
    const kind = /pickup/.test(id) ? 'находки' : 'постройки'
    return `${cap(thing)}${mods.length ? ', ' + mods.join(', ') : ''}${tpl ? ` (шаблон ${title(tpl)})` : ''}${/pickup/.test(id) && !/scroll|pandora|items/.test(id) ? ` — ${kind}` : ''}`
  }
  return undefined
}
