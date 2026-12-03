import type { Draft } from 'immer'
import { Plus, Trash2, Wand2 } from 'lucide-react'
import { useEditor } from '../../core/store'
import type { Bonus, Template } from '../../core/types'
import { Combo, Field, NumInput, Section, Select, TextInput, TextArea, Toggle, Help, Expert } from '../fields'
import { Seg } from '../editors'
import { ExtraFields } from '../ExtraFields'
import { V } from '../../core/vocab'
import { PLAYER_LABEL } from '../../core/model'
import { suggestWinCondition, WIN_CONDITIONS, battleDates } from '../../core/rules'

const edit = (label: string, fn: (d: Draft<Template>) => void, c?: string) => useEditor.getState().edit(label, fn, c)
const SIZES = [64, 80, 96, 112, 128, 144, 160, 176, 192, 208, 240, 256]

export function RulesPage() {
  const doc = useEditor(s => s.doc)!
  const gr = doc.gameRules as Record<string, unknown>
  const wc = (gr.winConditions ?? {}) as Record<string, unknown>
  const setGR = (k: string, v: unknown, label: string, c?: string) => edit(label, d => { const g = d.gameRules as Record<string, unknown>; if (v === undefined) delete g[k]; else g[k] = v }, c)
  const setWC = (k: string, v: unknown, label: string, c?: string) => edit(label, d => { const g = d.gameRules as Record<string, unknown>; g.winConditions = { ...(g.winConditions as object ?? {}), [k]: v } }, c)
  const players = doc.spawnInfos
  const teams = players.some(p => p.allianceIndex >= 1)
  const suggested = suggestWinCondition(doc)
  const arenaPresent = doc.variants.some(v => v.zones.some(z => z.mainObjects.some(o => o.type === 'GladiatorArena')) || v.connections.some(c => c.connectionType === 'GladiatorArena'))
  const holdPresent = doc.variants.some(v => v.zones.some(z => z.mainObjects.some(o => o.holdCityWinCon)))
  const siegeBanned = doc.globalBans.skills?.includes('skill_siege')
  const tDays = (wc.tournamentDays as number[] | undefined) ?? [3, 3, 3]
  const tAnn = (wc.tournamentAnnounceDays as number[] | undefined) ?? [6, 13, 20]

  return (
    <div className="page">
      <div className="page-inner">
        <h1>Правила и игроки</h1>
        <p className="lead">Общие настройки шаблона: режим, размер карты, игроки, лимиты героев и условия победы.</p>

        <Section title="Шаблон">
          <Field label="Название" k="name" hint="Отображается в списке шаблонов. Обычно совпадает с именем файла">
            <TextInput value={doc.name} onChange={(v, c) => edit('Название шаблона', d => { d.name = v }, c)} />
          </Field>
          <Field label="Описание" k="description" hint="Ключ локализации (templates_description_…) или обычный текст: для своего шаблона игра покажет строку как есть">
            <TextArea value={doc.description} mono={/^[a-z0-9_]+$/.test(doc.description ?? '')} onChange={(v, c) => edit('Описание', d => { d.description = v }, c)} />
          </Field>
          <Field label="Режим" k="gameMode">
            <Seg value={doc.gameMode} options={[{ value: 'Classic', label: 'Классика' }, { value: 'SingleHero', label: 'Один герой' }]} onChange={m => edit('Режим игры', d => {
              d.gameMode = m
              const g = d.gameRules as Record<string, unknown>
              if (m === 'SingleHero') { g.heroCountMin = 1; g.heroCountMax = 1; g.heroHireBan = true; g.winConditions = { ...(g.winConditions as object), lostStartHero: true } }
              else { g.heroHireBan = false }
            })} />
          </Field>
          <Field label="Размер карты" k="sizeX, sizeZ" hint="Во встроенных шаблонах карта всегда квадратная, шаг 16 клеток; больше 240 — экспериментально">
            <Select value={doc.sizeX === doc.sizeZ ? String(doc.sizeX) : ''} placeholder={`${doc.sizeX} × ${doc.sizeZ}`} options={[...new Set([...SIZES, doc.sizeX])].sort((a, b) => a - b).map(s => ({ value: String(s), label: `${s} × ${s}${s > 240 ? ' (эксперимент)' : ''}` }))}
              onChange={v => edit('Размер карты', d => { d.sizeX = Number(v); d.sizeZ = Number(v) })} />
          </Field>
          <Expert>
            <Field label="Ширина × высота" k="sizeX, sizeZ" hint="Произвольный, в том числе неквадратный размер">
              <div className="row">
                <NumInput value={doc.sizeX} int min={32} step={16} width={80} onChange={(n, c) => n && edit('Размер карты', d => { d.sizeX = n }, c)} />
                <span className="muted">×</span>
                <NumInput value={doc.sizeZ} int min={32} step={16} width={80} onChange={(n, c) => n && edit('Размер карты', d => { d.sizeZ = n }, c)} />
              </div>
            </Field>
          </Expert>
        </Section>

        <Section title="Игроки и команды" aside={<span className="pill">{players.length}</span>}>
          <Field label="Число игроков" k="spawnInfos" hint="У каждого игрока в каждом варианте должна быть стартовая зона">
            <div className="row">
              <NumInput value={players.length} int min={1} max={8} width={70} onChange={n => n && edit('Число игроков', d => {
                while (d.spawnInfos.length < n) d.spawnInfos.push({ spawn: `Player${d.spawnInfos.length + 1}`, allianceIndex: teams ? 1 : -1, isAllianceLocked: false })
                d.spawnInfos.length = n
              })} />
              <span className="muted">Турнир и финальная битва — только для двух игроков.</span>
            </div>
          </Field>
          <Field label="Команды" hint="Фиксированные союзы. «Свободно» — команды можно собрать в лобби">
            <Seg value={teams ? 'fixed' : 'free'} options={[{ value: 'free', label: 'Свободно' }, { value: 'fixed', label: 'Заданы в шаблоне' }]} onChange={m => edit('Команды', d => {
              d.spawnInfos.forEach((p, i) => { p.allianceIndex = m === 'fixed' ? (i % 2) + 1 : -1 })
              if (m === 'fixed') d.maxAlliancesCount = 2; else delete d.maxAlliancesCount
            })} />
          </Field>
          {teams && (
            <div style={{ gridColumn: '1 / -1' }}>
              <table className="tbl" style={{ maxWidth: 520 }}>
                <thead><tr><th>Игрок</th><th>Команда</th><th>Закреплён</th></tr></thead>
                <tbody>
                  {players.map((p, i) => (
                    <tr key={p.spawn}>
                      <td>{PLAYER_LABEL(p.spawn)}</td>
                      <td><NumInput value={p.allianceIndex} int min={1} max={8} width={70} onChange={n => edit('Команда игрока', d => { d.spawnInfos[i].allianceIndex = n ?? 1; d.maxAlliancesCount = Math.max(...d.spawnInfos.map(s => s.allianceIndex)) })} /></td>
                      <td><Toggle value={p.isAllianceLocked} onChange={b => edit('Закрепить команду', d => { d.spawnInfos[i].isAllianceLocked = b })} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Field label="Макс. команд" k="maxAlliancesCount">
            <NumInput value={doc.maxAlliancesCount} int min={1} max={8} optional placeholder="не задано" onChange={n => edit('Макс. команд', d => { if (n === undefined) delete d.maxAlliancesCount; else d.maxAlliancesCount = n })} />
          </Field>
        </Section>

        <Section title="Герои">
          <Field label="Лимит героев" k="heroCountMin…Max" hint="Лимит = меньшее из двух: максимум или минимум + прибавка × число городов">
            <div className="row">
              <NumInput value={gr.heroCountMin as number} int min={0} width={64} onChange={(n, c) => setGR('heroCountMin', n ?? 0, 'Мин. героев', c)} />
              <span className="muted">–</span>
              <NumInput value={gr.heroCountMax as number} int min={0} width={64} onChange={(n, c) => setGR('heroCountMax', n ?? 0, 'Макс. героев', c)} />
            </div>
          </Field>
          <Field label="Прибавка" k="heroCountIncrement">
            <NumInput value={gr.heroCountIncrement as number} int min={0} onChange={(n, c) => setGR('heroCountIncrement', n ?? 0, 'Прибавка героев', c)} />
          </Field>
          <Help>Лимит = меньшее из {String(gr.heroCountMax)} и {String(gr.heroCountMin)} + {String(gr.heroCountIncrement)} × города: с 1 городом — {Math.min(Number(gr.heroCountMax ?? 1), Number(gr.heroCountMin ?? 0) + Number(gr.heroCountIncrement ?? 0))}, с 3 — {Math.min(Number(gr.heroCountMax ?? 1), Number(gr.heroCountMin ?? 0) + 3 * Number(gr.heroCountIncrement ?? 0))}.</Help>
          <Toggle value={gr.heroHireBan as boolean} onChange={b => setGR('heroHireBan', b, 'Запрет найма героев')} label="Запрет найма героев в тавернах" />
          <Field label="Опыт законов фракции" k="factionLawsExpModifier">
            <NumInput value={gr.factionLawsExpModifier as number} step={0.05} min={0} suffix="×" onChange={(n, c) => setGR('factionLawsExpModifier', n ?? 1, 'Опыт законов', c)} />
          </Field>
          <Field label="Опыт астрологии" k="astrologyExpModifier">
            <NumInput value={gr.astrologyExpModifier as number} step={0.05} min={0} suffix="×" onChange={(n, c) => setGR('astrologyExpModifier', n ?? 1, 'Опыт астрологии', c)} />
          </Field>
          <Toggle value={gr.encounterHoles as boolean} onChange={b => setGR('encounterHoles', b, 'Обходные проходы')} label="Обходные проходы к охраняемым объектам" title="Включает настройки «Проходы в обход охраны» в зонах" />
        </Section>

        <Section title="Условие победы">
          <Field label="Значок в списке" k="displayWinCondition" hint="Только подпись в выборе шаблона. Сами правила задаются флагами ниже">
            <div className="row">
              <Select value={doc.displayWinCondition} options={WIN_CONDITIONS} onChange={v => edit('Подпись условия', d => { d.displayWinCondition = v })} />
              {suggested !== doc.displayWinCondition && (
                <button className="btn small" title="Подобрать подпись по включённым правилам" onClick={() => edit('Подпись условия', d => { d.displayWinCondition = suggested })}><Wand2 aria-hidden />{WIN_CONDITIONS.find(w => w.value === suggested)?.label}</button>
              )}
            </div>
          </Field>
          <div className="subhead">Всегда действуют</div>
          <Toggle value={wc.classic as boolean} onChange={b => setWC('classic', b, 'Классическая победа')} label="Победа уничтожением всех противников" />
          <div className="row">
            <Toggle value={wc.desertion as boolean} onChange={b => setWC('desertion', b, 'Дезертирство')} label="Дезертирство без городов через" />
            <NumInput value={wc.desertionDay as number} int min={0} width={56} onChange={(n, c) => setWC('desertionDay', n ?? 3, 'Дни дезертирства', c)} />
            <span className="muted">дн., если армия слабее</span>
            <NumInput value={wc.desertionValue as number} int min={0} step={500} width={80} onChange={(n, c) => setWC('desertionValue', n ?? 3000, 'Порог дезертирства', c)} />
          </div>
          <div className="row">
            <Toggle value={wc.heroLighting as boolean} onChange={b => setWC('heroLighting', b, 'Подсветка героев')} label="Показать героев игрока без городов через" />
            <NumInput value={wc.heroLightingDay as number} int min={0} width={56} onChange={(n, c) => setWC('heroLightingDay', n ?? 1, 'Дни подсветки', c)} />
            <span className="muted">дн.</span>
          </div>

          <div className="subhead">Поражение</div>
          <Toggle value={wc.lostStartHero as boolean} onChange={b => setWC('lostStartHero', b, 'Гибель стартового героя')} label="Гибель стартового героя — поражение" />
          <div className="row">
            <Toggle value={wc.lostStartCity as boolean} onChange={b => setWC('lostStartCity', b, 'Потеря столицы')} label="Потеря стартового города — поражение, если не отбить за" />
            <NumInput value={wc.lostStartCityDay as number} int min={0} width={56} onChange={(n, c) => setWC('lostStartCityDay', n ?? 3, 'Дни на возврат', c)} />
            <span className="muted">дн.</span>
          </div>

          <div className="subhead">Удержание города</div>
          <div className="row">
            <Toggle value={wc.cityHold as boolean} onChange={b => setWC('cityHold', b, 'Удержание города')} label="Победа удержанием города" />
            <NumInput value={wc.cityHoldDays as number} int min={1} width={56} onChange={(n, c) => setWC('cityHoldDays', n ?? 3, 'Дни удержания', c)} />
            <span className="muted">дн.</span>
          </div>
          {!!wc.cityHold && <Toggle value={wc.isResetColdownCityHold as boolean} onChange={b => setWC('isResetColdownCityHold', b, 'Сброс отсчёта')} label="Сбрасывать отсчёт при смене владельца" />}
          {!!wc.cityHold && !holdPresent && <p className="help warn-text">Ни у одного главного объекта не отмечено «Цель удержать город».</p>}

          <div className="subhead">Финальная битва на арене</div>
          <Toggle value={wc.gladiatorArena as boolean} onChange={b => setWC('gladiatorArena', b, 'Финальная битва')} label="Победа в финальной битве на арене гладиаторов" />
          {!!wc.gladiatorArena && !arenaPresent && <p className="help warn-text">На карте нет арены: добавьте зоне главный объект «Арена гладиаторов» или связь типа «Арена».</p>}
          {!!wc.gladiatorArena && (<>
          <div className="row">
            <span className="muted">арена открывается на день</span>
            <NumInput value={wc.gladiatorArenaDaysDelayStart as number} int min={0} width={60} onChange={(n, c) => setWC('gladiatorArenaDaysDelayStart', n ?? 21, 'Начало арены', c)} />
            <span className="muted">и работает</span>
            <NumInput value={wc.gladiatorArenaCountDay as number} int min={1} width={56} onChange={(n, c) => setWC('gladiatorArenaCountDay', n ?? 8, 'Срок арены', c)} />
            <span className="muted">дн.</span>
          </div>
          <Toggle value={wc.gladiatorArenaRegistrationStartWork as boolean} onChange={b => setWC('gladiatorArenaRegistrationStartWork', b, 'Регистрация')} label="Регистрация при открытии арены" />
          <Toggle value={wc.gladiatorArenaRegistrationStartFight as boolean} onChange={b => setWC('gladiatorArenaRegistrationStartFight', b, 'Регистрация')} label="Регистрация к началу битвы" />
          </>)}

          <div className="subhead">Турнир</div>
          <Toggle value={wc.tournament as boolean} onChange={b => setWC('tournament', b, 'Турнир')} label="Победа в турнире чемпионов" />
          {!!wc.tournament && (<>
          <div className="row">
            <span className="muted">нужно побед</span>
            <NumInput value={wc.tournamentPointsToWin as number} int min={1} width={56} onChange={(n, c) => setWC('tournamentPointsToWin', n ?? 2, 'Очки турнира', c)} />
            {(wc.tournamentPointsToWin as number) !== Math.ceil(tDays.length / 2) && <button className="btn small" onClick={() => setWC('tournamentPointsToWin', Math.ceil(tDays.length / 2), 'Очки турнира')}>до {Math.ceil(tDays.length / 2)} из {tDays.length}</button>}
            <Toggle value={wc.tournamentSaveArmy as boolean} onChange={b => setWC('tournamentSaveArmy', b, 'Сохранение армии')} label="армия не теряется" />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <table className="tbl" style={{ maxWidth: 600 }}>
              <thead><tr><th>Раунд</th><th>Объявление (день)</th><th>Через (дней)</th><th>Битва</th><th /></tr></thead>
              <tbody>
                {battleDates(tAnn, tDays).map((b, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td><NumInput value={tAnn[i]} int min={1} width={80} onChange={(n, c) => setWC('tournamentAnnounceDays', tAnn.map((x, j) => (j === i ? n ?? 1 : x)), 'Дни турнира', c)} /></td>
                    <td><NumInput value={tDays[i]} int min={1} width={70} onChange={(n, c) => setWC('tournamentDays', tDays.map((x, j) => (j === i ? n ?? 1 : x)), 'Дни турнира', c)} /></td>
                    <td className={b.day <= 1 || (i > 0 && b.day <= battleDates(tAnn, tDays)[i - 1].day) ? 'err-text' : ''}>день {b.day} · {b.label}</td>
                    <td><button className="btn icon small" disabled={tDays.length <= 1} title="Убрать раунд" onClick={() => edit('Раунд турнира', d => { const w = (d.gameRules as Record<string, unknown>).winConditions as Record<string, unknown>; w.tournamentDays = tDays.filter((_, j) => j !== i); w.tournamentAnnounceDays = tAnn.filter((_, j) => j !== i) })}><Trash2 aria-label="Убрать" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="btn small" style={{ marginTop: 6 }} onClick={() => edit('Раунд турнира', d => {
              const w = (d.gameRules as Record<string, unknown>).winConditions as Record<string, unknown>
              w.tournamentDays = [...tDays, tDays[tDays.length - 1] ?? 3]
              w.tournamentAnnounceDays = [...tAnn, (tAnn[tAnn.length - 1] ?? 0) + 7]
            })}><Plus aria-hidden />Раунд</button>
            <Help>Битва = день объявления + дней ожидания; дата в формате месяц·неделя·день. Битва в первый день запрещена игрой.</Help>
          </div>
          </>)}
          <Field label="Чемпион" k="championSelectRule" hint="Кто сражается в турнире и на арене">
            <Select value={wc.championSelectRule as string} options={[{ value: 'StartHero', label: 'стартовый герой' }, { value: 'Selected', label: 'выбранный игроком (Шпиль Адского света)' }]} onChange={v => setWC('championSelectRule', v, 'Чемпион')} />
          </Field>
          {(!!wc.tournament || !!wc.gladiatorArena) && !siegeBanned && (
            <p className="help">Во всех встроенных турнирах и аренах запрещён навык «Осада». <button className="btn small" onClick={() => edit('Запрет осады', d => { d.globalBans.skills = [...(d.globalBans.skills ?? []), 'skill_siege'] })}>Запретить skill_siege</button></p>
          )}
          {(!!wc.tournament || !!wc.gladiatorArena) && players.length !== 2 && <p className="help warn-text">Турнир и финальная битва работают только для двух игроков.</p>}
        </Section>

        <Section title="Стартовые бонусы" aside={<span className="pill">{asBonusList(gr.bonuses).length}</span>}>
          <BonusesEditor />
        </Section>

        <ExtraFields title="Прочие правила" obj={gr} known={new Set(['heroCountMin', 'heroCountMax', 'heroCountIncrement', 'heroHireBan', 'factionLawsExpModifier', 'astrologyExpModifier', 'encounterHoles', 'bonuses', 'winConditions'])}
          onChange={(k, v) => setGR(k, v, `Правило ${k}`)}
          suggestions={[
            { key: 'disableFactionLaws', hint: 'Отключить законы фракций (поле движка, во встроенных не встречается)', value: true },
            { key: 'disableMagicGuild', hint: 'Отключить гильдию магов', value: true },
            { key: 'disableMagicCustomLearning', hint: 'Отключить свободное изучение магии', value: true },
            { key: 'customAI', hint: 'Свой ИИ компьютерных игроков (идентификатор, например one_hero_hard)', value: 'multi_hero_normal' },
          ]} />
        <ExtraFields title="Прочие условия победы" obj={wc} known={new Set(['classic', 'desertion', 'desertionDay', 'desertionValue', 'heroLighting', 'heroLightingDay', 'lostStartHero', 'lostStartCity', 'lostStartCityDay', 'cityHold', 'cityHoldDays', 'isResetColdownCityHold', 'championSelectRule', 'gladiatorArena', 'gladiatorArenaRegistrationStartWork', 'gladiatorArenaRegistrationStartFight', 'gladiatorArenaDaysDelayStart', 'gladiatorArenaCountDay', 'tournament', 'tournamentPointsToWin', 'tournamentSaveArmy', 'tournamentDays', 'tournamentAnnounceDays'])}
          onChange={(k, v) => edit(`Условие ${k}`, d => { const w = (d.gameRules as Record<string, unknown>).winConditions as Record<string, unknown>; if (v === undefined) delete w[k]; else w[k] = v })} />
        <ExtraFields title="Прочие поля шаблона" obj={doc} known={new Set(['name', 'description', 'descBlocks', 'displayWinCondition', 'gameMode', 'sizeX', 'sizeZ', 'spawnInfos', 'maxAlliancesCount', 'gameRules', 'globalBans', 'valueOverrides', 'variants', 'zoneLayouts', 'mandatoryContent', 'contentCountLimits', 'contentPools', 'contentLists'])}
          onChange={(k, v) => edit(`Поле ${k}`, d => { const r = d as Record<string, unknown>; if (v === undefined) delete r[k]; else r[k] = v })} />
      </div>
    </div>
  )
}

export function asBonusList(b: unknown): Bonus[] {
  if (!b) return []
  return Array.isArray(b) ? (b as Bonus[]) : [b as Bonus]
}

const BONUS_TYPES = [
  { value: 'add_bonus_res', label: 'Ресурсы' },
  { value: 'add_bonus_hero_spell', label: 'Заклинание герою' },
  { value: 'add_bonus_hero_stat', label: 'Параметр героя' },
  { value: 'add_bonus_hero_item', label: 'Артефакт герою' },
  { value: 'add_bonus_hero_unit_multipler', label: 'Множитель армии' },
]
const RESOURCES = [
  { value: 'gold', label: 'Золото' }, { value: 'wood', label: 'Дерево' }, { value: 'ore', label: 'Руда' },
  { value: 'gemstones', label: 'Самоцветы' }, { value: 'crystals', label: 'Кристаллы' }, { value: 'mercury', label: 'Ртуть' }, { value: 'alchemicalDust', label: 'Алхимическая пыль' },
]

function BonusesEditor() {
  const doc = useEditor(s => s.doc)!
  const list = asBonusList(doc.gameRules.bonuses)
  // Wastelands writes a single bonus as a bare object; keep that form while there is exactly one.
  const single = !!doc.gameRules.bonuses && !Array.isArray(doc.gameRules.bonuses)
  const write = (l: Bonus[], label: string, c?: string) => edit(label, d => { d.gameRules.bonuses = (single && l.length === 1 ? l[0] : l) as Draft<Bonus>[] }, c)
  const upd = (i: number, b: Partial<Bonus>, label: string, c?: string) => write(list.map((x, j) => (j === i ? { ...x, ...b } as Bonus : x)), label, c)
  return (
    <div className="items" style={{ maxWidth: 760 }}>
      <Help>Выдаются всем игрокам одинаково в начале игры.</Help>
      {list.map((b, i) => {
        const p = b.parameters ?? []
        const setP = (np: string[], c?: string) => upd(i, { parameters: np }, 'Параметры бонуса', c)
        return (
          <div className="item" key={i}>
            <div className="item-head">
              <Select value={b.sid} options={BONUS_TYPES} onChange={sid => upd(i, { sid, parameters: sid === 'add_bonus_res' ? ['gold', '1000'] : sid === 'add_bonus_hero_stat' ? ['movementBonus', '0'] : sid === 'add_bonus_hero_unit_multipler' ? ['2'] : [''], ...(sid === 'add_bonus_res' ? {} : { receiverFilter: 'start_hero' }) }, 'Тип бонуса')} />
              <span className="t" />
              <Select value={b.receiverFilter ?? ''} options={[{ value: '', label: 'игроку' }, { value: 'start_hero', label: 'стартовому герою' }, { value: 'all_heroes', label: 'всем героям' }]}
                onChange={f => edit('Получатель бонуса', d => { const arr = asBonusList(d.gameRules.bonuses) as Draft<Bonus>[]; const x = arr[i] as Record<string, unknown>; if (f) x.receiverFilter = f; else delete x.receiverFilter; d.gameRules.bonuses = arr })} />
              <Expert><span className="muted" title="Кому выдаётся: −1 — всем игрокам">сторона</span><NumInput value={b.receiverSide} int min={-1} width={56} onChange={(n, c) => upd(i, { receiverSide: n ?? -1 }, 'Сторона бонуса', c)} /></Expert>
              <button className="btn icon small" title="Удалить бонус" onClick={() => write(list.filter((_, j) => j !== i), 'Удалить бонус')}><Trash2 aria-label="Удалить" /></button>
            </div>
            <div className="item-body">
              {b.sid === 'add_bonus_res' && (
                <div className="row"><Select value={p[0]} options={RESOURCES} onChange={r => setP([r, p[1] ?? '0'])} /><NumInput value={Number(p[1] ?? 0)} int min={0} step={100} onChange={(n, c) => setP([p[0], String(n ?? 0)], c)} /></div>
              )}
              {b.sid === 'add_bonus_hero_spell' && <Combo value={p[0]} options={V.magics()} placeholder="заклинание" onChange={s => setP([s])} />}
              {b.sid === 'add_bonus_hero_item' && <Combo value={p[0]} options={V.items()} placeholder="артефакт" onChange={s => setP([s])} />}
              {b.sid === 'add_bonus_hero_unit_multipler' && <div className="row"><span className="muted">множитель стартовой армии</span><NumInput value={Number(p[0] ?? 1)} min={0} step={0.5} width={80} onChange={(n, c) => setP([String(n ?? 1)], c)} /></div>}
              {b.sid === 'add_bonus_hero_stat' && (
                <>
                  <div className="row">
                    <Combo value={p[0]} options={[{ value: 'magicCostSidSet', label: 'стоимость заклинания' }, { value: 'movementBonus', label: 'бонус передвижения' }, { value: 'movementPerBonus', label: 'бонус передвижения, %' }, { value: 'viewRadius', label: 'радиус обзора' }, { value: 'magicSchoolSet', label: 'школа магии' }, { value: 'spellPowerSidSet', label: 'сила заклинания' }]} onChange={s => setP([s, ...p.slice(1)])} />
                  </div>
                  {p[0] === 'magicCostSidSet' ? (
                    <div className="row">
                      <Combo value={p[1]} options={V.magics()} placeholder="заклинание" onChange={s => setP([p[0], s, p[2] ?? '-999', p[3] ?? '0'])} />
                      <span className="muted" title="−999 — бесплатно">изменение маны</span>
                      <NumInput value={Number(p[2] ?? 0)} int width={80} onChange={(n, c) => setP([p[0], p[1] ?? '', String(n ?? 0), p[3] ?? '0'], c)} />
                    </div>
                  ) : (
                    <div className="row"><span className="muted">аргументы</span><TextInput value={p.slice(1).join(', ')} mono onChange={(t, c) => setP([p[0], ...t.split(',').map(s => s.trim()).filter(Boolean)], c)} /></div>
                  )}
                </>
              )}
              {!BONUS_TYPES.some(t => t.value === b.sid) && <div className="row"><span className="muted">параметры</span><TextInput value={p.join(', ')} mono onChange={(t, c) => setP(t.split(',').map(s => s.trim()), c)} /></div>}
            </div>
          </div>
        )
      })}
      <div className="add-row">
        <button className="btn small" onClick={() => write([...list, { sid: 'add_bonus_hero_spell', receiverSide: -1, receiverFilter: 'start_hero', parameters: ['neutral_magic_town_portal'] }], 'Новый бонус')}><Plus aria-hidden />Бонус</button>
        <button className="btn small" title="Как во встроенных дуэлях: Портал в город бесплатно" onClick={() => write([...list,
          { sid: 'add_bonus_hero_spell', receiverSide: -1, receiverFilter: 'start_hero', parameters: ['neutral_magic_town_portal'] },
          { sid: 'add_bonus_hero_stat', receiverSide: -1, receiverFilter: 'start_hero', parameters: ['magicCostSidSet', 'neutral_magic_town_portal', '-999', '0'] }], 'Бесплатный Портал в город')}>+ Бесплатный «Портал в город»</button>
      </div>
    </div>
  )
}
