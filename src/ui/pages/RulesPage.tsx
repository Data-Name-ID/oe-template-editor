import type { Draft } from 'immer'
import { Plus, Trash2, Wand2 } from 'lucide-react'
import { useEditor } from '../../core/store'
import type { Bonus, Template } from '../../core/types'
import { Combo, Field, NumInput, Section, Select, TextInput, TextArea, Toggle, Help, Expert, NoEffect } from '../fields'
import { Seg } from '../editors'
import { ExtraFields } from '../ExtraFields'
import { V } from '../../core/vocab'
import { PLAYER_LABEL } from '../../core/model'
import { suggestWinCondition, WIN_CONDITIONS, battleDates } from '../../core/rules'
import { tr } from '../../i18n'

const edit = (label: string, fn: (d: Draft<Template>) => void, c?: string) => useEditor.getState().edit(label, fn, c)
const AI_LEVELS = [['easy', tr("лёгкий")], ['normal', tr("обычный")], ['complicated', tr("сложный")], ['hard', tr("трудный")], ['unfair', tr("нечестный")]]
const AI_OPTIONS = [
  ...AI_LEVELS.map(([v, l]) => ({ value: `multi_hero_${v}`, label: tr("несколько героев, {0}", [l]) })),
  ...AI_LEVELS.map(([v, l]) => ({ value: `one_hero_${v}`, label: tr("один герой, {0}", [l]) })),
]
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
        <h1>{tr("Правила и игроки")}</h1>
        <p className="lead">{tr("Общие настройки шаблона: режим, размер карты, игроки, лимиты героев и условия победы.")}</p>

        <Section title={tr("Шаблон")}>
          <Field label={tr("Название")} k="name" hint={tr("Отображается в списке шаблонов. Обычно совпадает с именем файла")}>
            <TextInput value={doc.name} onChange={(v, c) => edit(tr("Название шаблона"), d => { d.name = v }, c)} />
          </Field>
          <Field label={tr("Описание")} k="description" hint={tr("Ключ локализации (templates_description_…) или обычный текст: для своего шаблона игра покажет строку как есть")}>
            <TextArea value={doc.description} mono={/^[a-z0-9_]+$/.test(doc.description ?? '')} onChange={(v, c) => edit(tr("Описание"), d => { d.description = v }, c)} />
          </Field>
          <Field label={tr("Режим")} k="gameMode" hint={tr("«Один герой»: лимит героев 1, найм в тавернах запрещён, гибель героя — поражение. Переключение выставит эти правила")}>
            <Seg value={doc.gameMode} options={[{ value: 'Classic', label: tr("Классика") }, { value: 'SingleHero', label: tr("Один герой") }]} onChange={m => edit(tr("Режим игры"), d => {
              d.gameMode = m
              const g = d.gameRules as Record<string, unknown>
              if (m === 'SingleHero') { g.heroCountMin = 1; g.heroCountMax = 1; g.heroHireBan = true; g.winConditions = { ...(g.winConditions as object), lostStartHero: true } }
              else { g.heroHireBan = false }
            })} />
          </Field>
          <Field label={tr("Размер карты")} k="sizeX, sizeZ" hint={tr("Во встроенных шаблонах карта всегда квадратная, шаг 16 клеток; больше 240 — экспериментально")}>
            <Select value={doc.sizeX === doc.sizeZ ? String(doc.sizeX) : ''} placeholder={`${doc.sizeX} × ${doc.sizeZ}`} options={[...new Set([...SIZES, doc.sizeX])].sort((a, b) => a - b).map(s => ({ value: String(s), label: `${s} × ${s}${s > 240 ? tr(" (эксперимент)") : ''}` }))}
              onChange={v => edit(tr("Размер карты"), d => { d.sizeX = Number(v); d.sizeZ = Number(v) })} />
          </Field>
          <Expert>
            <Field label={tr("Ширина × высота")} k="sizeX, sizeZ" hint={tr("Произвольный, в том числе неквадратный размер")}>
              <div className="row">
                <NumInput value={doc.sizeX} int min={32} step={16} width={80} onChange={(n, c) => n && edit(tr("Размер карты"), d => { d.sizeX = n }, c)} />
                <span className="muted">×</span>
                <NumInput value={doc.sizeZ} int min={32} step={16} width={80} onChange={(n, c) => n && edit(tr("Размер карты"), d => { d.sizeZ = n }, c)} />
              </div>
            </Field>
          </Expert>
        </Section>

        <Section title={tr("Игроки и команды")} aside={<span className="pill">{players.length}</span>}>
          <Field label={tr("Число игроков")} k="spawnInfos" hint={tr("У каждого игрока в каждом варианте должна быть стартовая зона")}>
            <div className="row">
              <NumInput value={players.length} int min={1} max={8} width={70} onChange={n => n && edit(tr("Число игроков"), d => {
                while (d.spawnInfos.length < n) d.spawnInfos.push({ spawn: `Player${d.spawnInfos.length + 1}`, allianceIndex: teams ? 1 : -1, isAllianceLocked: false })
                d.spawnInfos.length = n
              })} />
              <span className="muted">{tr("Турнир и финальная битва — только для двух игроков.")}</span>
            </div>
          </Field>
          <Field label={tr("Команды")} hint={tr("Фиксированные союзы. «Свободно» — команды можно собрать в лобби")}>
            <Seg value={teams ? 'fixed' : 'free'} options={[{ value: 'free', label: tr("Свободно") }, { value: 'fixed', label: tr("Заданы в шаблоне") }]} onChange={m => edit(tr("Команды"), d => {
              d.spawnInfos.forEach((p, i) => { p.allianceIndex = m === 'fixed' ? (i % 2) + 1 : -1 })
              if (m === 'fixed') d.maxAlliancesCount = 2; else delete d.maxAlliancesCount
            })} />
          </Field>
          {teams && (
            <div style={{ gridColumn: '1 / -1' }}>
              <table className="tbl" style={{ maxWidth: 520 }}>
                <thead><tr><th>{tr("Игрок")}</th><th>{tr("Команда")}</th><th>{tr("Закреплён")}</th></tr></thead>
                <tbody>
                  {players.map((p, i) => (
                    <tr key={p.spawn}>
                      <td>{PLAYER_LABEL(p.spawn)}</td>
                      <td><NumInput value={p.allianceIndex} int min={1} max={8} width={70} onChange={n => edit(tr("Команда игрока"), d => { d.spawnInfos[i].allianceIndex = n ?? 1; d.maxAlliancesCount = Math.max(...d.spawnInfos.map(s => s.allianceIndex)) })} /></td>
                      <td><Toggle title={tr("Запретить смену команды в лобби. Во встроенных шаблонах всегда выключено")} value={p.isAllianceLocked} onChange={b => edit(tr("Закрепить команду"), d => { d.spawnInfos[i].isAllianceLocked = b })} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Field label={tr("Макс. команд")} k="maxAlliancesCount" hint={tr("Сколько разных команд задано. Для свободных команд не задают")}>
            <NumInput value={doc.maxAlliancesCount} int min={1} max={8} optional placeholder={tr("не задано")} onChange={n => edit(tr("Макс. команд"), d => { if (n === undefined) delete d.maxAlliancesCount; else d.maxAlliancesCount = n })} />
          </Field>
        </Section>

        <Section title={tr("Герои")}>
          <Field label={tr("Лимит героев")} k="heroCountMin…Max" hint={tr("Лимит = меньшее из двух: максимум или минимум + прибавка × число городов")}>
            <div className="row">
              <NumInput value={gr.heroCountMin as number} int min={0} width={64} onChange={(n, c) => setGR('heroCountMin', n ?? 0, tr("Мин. героев"), c)} />
              <span className="muted">–</span>
              <NumInput value={gr.heroCountMax as number} int min={0} width={64} onChange={(n, c) => setGR('heroCountMax', n ?? 0, tr("Макс. героев"), c)} />
            </div>
          </Field>
          <Field label={tr("Прибавка")} k="heroCountIncrement" hint={tr("На сколько героев каждый город поднимает лимит")}>
            <NumInput value={gr.heroCountIncrement as number} int min={0} onChange={(n, c) => setGR('heroCountIncrement', n ?? 0, tr("Прибавка героев"), c)} />
          </Field>
          <Help>{tr("Лимит = меньшее из {0} и {1} + {2} × города: с 1 городом — {3}, с 3 — {4}.", [String(gr.heroCountMax), String(gr.heroCountMin), String(gr.heroCountIncrement), Math.min(Number(gr.heroCountMax ?? 1), Number(gr.heroCountMin ?? 0) + Number(gr.heroCountIncrement ?? 0)), Math.min(Number(gr.heroCountMax ?? 1), Number(gr.heroCountMin ?? 0) + 3 * Number(gr.heroCountIncrement ?? 0))])}</Help>
          <Toggle value={gr.heroHireBan as boolean} onChange={b => setGR('heroHireBan', b, tr("Запрет найма героев"))} label={tr("Запрет найма героев в тавернах")} title={tr("Новых героев нанять нельзя. Обычно включают в режиме «Один герой»")} />
          <Field label={tr("Опыт законов фракции")} k="factionLawsExpModifier" hint={tr("Скорость развития законов фракции. 1 — обычная, в PvE-шаблонах 0.5")}>
            <NumInput value={gr.factionLawsExpModifier as number} step={0.05} min={0} suffix="×" onChange={(n, c) => setGR('factionLawsExpModifier', n ?? 1, tr("Опыт законов"), c)} />
          </Field>
          <Field label={tr("Опыт астрологии")} k="astrologyExpModifier" hint={tr("Скорость открытия заклинаний астрологии. 1 — обычная, в PvE-шаблонах 0.5")}>
            <NumInput value={gr.astrologyExpModifier as number} step={0.05} min={0} suffix="×" onChange={(n, c) => setGR('astrologyExpModifier', n ?? 1, tr("Опыт астрологии"), c)} />
          </Field>
          <Toggle value={gr.encounterHoles as boolean} onChange={b => setGR('encounterHoles', b, tr("Обходные проходы"))} label={tr("Обходные проходы к охраняемым объектам")} title={tr("Включает настройки «Проходы в обход охраны» в зонах")} />
        </Section>

        <Section title={tr("Условие победы")}>
          <Field label={tr("Значок в списке")} k="displayWinCondition" hint={tr("Только подпись в выборе шаблона. Сами правила задаются флагами ниже")}>
            <div className="row">
              <Select value={doc.displayWinCondition} options={WIN_CONDITIONS} onChange={v => edit(tr("Подпись условия"), d => { d.displayWinCondition = v })} />
              {suggested !== doc.displayWinCondition && (
                <button className="btn small" title={tr("Подобрать подпись по включённым правилам")} onClick={() => edit(tr("Подпись условия"), d => { d.displayWinCondition = suggested })}><Wand2 aria-hidden />{WIN_CONDITIONS.find(w => w.value === suggested)?.label}</button>
              )}
            </div>
          </Field>
          <div className="subhead">{tr("Всегда действуют")}</div>
          <Toggle value={wc.classic as boolean} onChange={b => setWC('classic', b, tr("Классическая победа"))} label={tr("Победа уничтожением всех противников")} />
          <div className="row">
            <Toggle value={wc.desertion as boolean} onChange={b => setWC('desertion', b, tr("Дезертирство"))} label={tr("Дезертирство без городов через")} title={tr("Правило для игрока, оставшегося без городов. Точное действие не проверено; во всех встроенных шаблонах — 3 дня и 3000")} />
            <NumInput value={wc.desertionDay as number} int min={0} width={56} onChange={(n, c) => setWC('desertionDay', n ?? 3, tr("Дни дезертирства"), c)} />
            <span className="muted">{tr("дн., если армия слабее")}</span>
            <NumInput value={wc.desertionValue as number} int min={0} step={500} width={80} onChange={(n, c) => setWC('desertionValue', n ?? 3000, tr("Порог дезертирства"), c)} />
          </div>
          <div className="row">
            <Toggle value={wc.heroLighting as boolean} onChange={b => setWC('heroLighting', b, tr("Подсветка героев"))} label={tr("Показать героев игрока без городов через")} title={tr("Соперники видят героев игрока, оставшегося без городов. Во всех встроенных шаблонах — 1 день")} />
            <NumInput value={wc.heroLightingDay as number} int min={0} width={56} onChange={(n, c) => setWC('heroLightingDay', n ?? 1, tr("Дни подсветки"), c)} />
            <span className="muted">{tr("дн.")}</span>
          </div>

          <div className="subhead">{tr("Поражение")}</div>
          <Toggle value={wc.lostStartHero as boolean} onChange={b => setWC('lostStartHero', b, tr("Гибель стартового героя"))} label={tr("Гибель стартового героя — поражение")} title={tr("Обычно включают в режиме «Один герой»")} />
          <div className="row">
            <Toggle value={wc.lostStartCity as boolean} onChange={b => setWC('lostStartCity', b, tr("Потеря столицы"))} label={tr("Потеря стартового города — поражение, если не отбить за")} />
            <NumInput value={wc.lostStartCityDay as number} int min={0} width={56} onChange={(n, c) => setWC('lostStartCityDay', n ?? 3, tr("Дни на возврат"), c)} />
            <span className="muted">{tr("дн.")}</span>
          </div>

          <div className="subhead">{tr("Удержание города")}</div>
          <div className="row">
            <Toggle value={wc.cityHold as boolean} onChange={b => setWC('cityHold', b, tr("Удержание города"))} label={tr("Победа удержанием города")} title={tr("Побеждает тот, кто продержит город с отметкой «Цель удержать город» указанное число дней")} />
            <NumInput value={wc.cityHoldDays as number} int min={1} width={56} onChange={(n, c) => setWC('cityHoldDays', n ?? 3, tr("Дни удержания"), c)} />
            <span className="muted">{tr("дн.")}</span>
          </div>
          {!!wc.cityHold && <Toggle value={wc.isResetColdownCityHold as boolean} onChange={b => setWC('isResetColdownCityHold', b, tr("Сброс отсчёта"))} label={tr("Сбрасывать отсчёт при смене владельца")} />}
          {!!wc.cityHold && !holdPresent && <p className="help warn-text">{tr("Ни у одного главного объекта не отмечено «Цель удержать город».")}</p>}

          <div className="subhead">{tr("Финальная битва на арене")}</div>
          <Toggle value={wc.gladiatorArena as boolean} onChange={b => setWC('gladiatorArena', b, tr("Финальная битва"))} label={tr("Победа в финальной битве на арене гладиаторов")} />
          {!!wc.gladiatorArena && !arenaPresent && <p className="help warn-text">{tr("На карте нет арены: добавьте зоне главный объект «Арена гладиаторов» или связь типа «Арена».")}</p>}
          {!!wc.gladiatorArena && (<>
          <div className="row">
            <span className="muted">{tr("арена открывается на день")}</span>
            <NumInput value={wc.gladiatorArenaDaysDelayStart as number} int min={0} width={60} onChange={(n, c) => setWC('gladiatorArenaDaysDelayStart', n ?? 21, tr("Начало арены"), c)} />
            <span className="muted">{tr("и работает")}</span>
            <NumInput value={wc.gladiatorArenaCountDay as number} int min={1} width={56} onChange={(n, c) => setWC('gladiatorArenaCountDay', n ?? 8, tr("Срок арены"), c)} />
            <span className="muted">{tr("дн.")}</span>
          </div>
          <Toggle value={wc.gladiatorArenaRegistrationStartWork as boolean} onChange={b => setWC('gladiatorArenaRegistrationStartWork', b, tr("Регистрация"))} label={tr("Регистрация при открытии арены")} title={tr("Запись на битву сразу при открытии арены. Во встроенных шаблонах выключено")} />
          <Toggle value={wc.gladiatorArenaRegistrationStartFight as boolean} onChange={b => setWC('gladiatorArenaRegistrationStartFight', b, tr("Регистрация"))} label={tr("Регистрация к началу битвы")} title={tr("Запись на битву к её началу. Во встроенных шаблонах почти всегда включено")} />
          </>)}

          <div className="subhead">{tr("Турнир")}</div>
          <Toggle value={wc.tournament as boolean} onChange={b => setWC('tournament', b, tr("Турнир"))} label={tr("Победа в турнире чемпионов")} />
          {!!wc.tournament && (<>
          <div className="row">
            <span className="muted">{tr("нужно побед")}</span>
            <NumInput value={wc.tournamentPointsToWin as number} int min={1} width={56} onChange={(n, c) => setWC('tournamentPointsToWin', n ?? 2, tr("Очки турнира"), c)} />
            {(wc.tournamentPointsToWin as number) !== Math.ceil(tDays.length / 2) && <button className="btn small" onClick={() => setWC('tournamentPointsToWin', Math.ceil(tDays.length / 2), tr("Очки турнира"))}>{tr("до {0} из {1}", [Math.ceil(tDays.length / 2), tDays.length])}</button>}
            <Toggle value={wc.tournamentSaveArmy as boolean} onChange={b => setWC('tournamentSaveArmy', b, tr("Сохранение армии"))} label={tr("армия не теряется")} title={tr("Армия героя сохраняется после битв турнира")} />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <table className="tbl" style={{ maxWidth: 600 }}>
              <thead><tr><th>{tr("Раунд")}</th><th>{tr("Объявление (день)")}</th><th>{tr("Через (дней)")}</th><th>{tr("Битва")}</th><th /></tr></thead>
              <tbody>
                {battleDates(tAnn, tDays).map((b, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td><NumInput value={tAnn[i]} int min={1} width={80} onChange={(n, c) => setWC('tournamentAnnounceDays', tAnn.map((x, j) => (j === i ? n ?? 1 : x)), tr("Дни турнира"), c)} /></td>
                    <td><NumInput value={tDays[i]} int min={1} width={70} onChange={(n, c) => setWC('tournamentDays', tDays.map((x, j) => (j === i ? n ?? 1 : x)), tr("Дни турнира"), c)} /></td>
                    <td className={b.day <= 1 || (i > 0 && b.day <= battleDates(tAnn, tDays)[i - 1].day) ? 'err-text' : ''}>{tr("день {0} · {1}", [b.day, b.label])}</td>
                    <td><button className="btn icon small" disabled={tDays.length <= 1} title={tr("Убрать раунд")} onClick={() => edit(tr("Раунд турнира"), d => { const w = (d.gameRules as Record<string, unknown>).winConditions as Record<string, unknown>; w.tournamentDays = tDays.filter((_, j) => j !== i); w.tournamentAnnounceDays = tAnn.filter((_, j) => j !== i) })}><Trash2 aria-label={tr("Убрать")} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="btn small" style={{ marginTop: 6 }} onClick={() => edit(tr("Раунд турнира"), d => {
              const w = (d.gameRules as Record<string, unknown>).winConditions as Record<string, unknown>
              w.tournamentDays = [...tDays, tDays[tDays.length - 1] ?? 3]
              w.tournamentAnnounceDays = [...tAnn, (tAnn[tAnn.length - 1] ?? 0) + 7]
            })}><Plus aria-hidden />{tr("Раунд")}</button>
            <Help>{tr("Битва = день объявления + дней ожидания; дата в формате месяц·неделя·день. Битва в первый день запрещена игрой.")}</Help>
          </div>
          </>)}
          <Field label={tr("Чемпион")} k="championSelectRule" hint={tr("Кто сражается в турнире и на арене")}>
            <Select value={wc.championSelectRule as string} options={[{ value: 'StartHero', label: tr("стартовый герой") }, { value: 'Selected', label: tr("выбранный игроком (Шпиль Адского света)") }]} onChange={v => setWC('championSelectRule', v, tr("Чемпион"))} />
          </Field>
          {(!!wc.tournament || !!wc.gladiatorArena) && !siegeBanned && (
            <p className="help">{tr("Во всех встроенных турнирах и аренах запрещён навык «Осада».")}{" "}<button className="btn small" onClick={() => edit(tr("Запрет осады"), d => { d.globalBans.skills = [...(d.globalBans.skills ?? []), 'skill_siege'] })}>{tr("Запретить skill_siege")}</button></p>
          )}
          {(!!wc.tournament || !!wc.gladiatorArena) && players.length !== 2 && <p className="help warn-text">{tr("Турнир и финальная битва работают только для двух игроков.")}</p>}
        </Section>

        <Section title={tr("Стартовые бонусы")} aside={<span className="pill">{bonusEntries(asBonusList(gr.bonuses)).length}</span>}>
          <BonusesEditor />
        </Section>

        <ExtraFields title={tr("Прочие правила")} obj={gr} known={new Set(['heroCountMin', 'heroCountMax', 'heroCountIncrement', 'heroHireBan', 'factionLawsExpModifier', 'astrologyExpModifier', 'encounterHoles', 'bonuses', 'winConditions'])}
          onChange={(k, v) => setGR(k, v, tr("Правило {0}", [k]))}
          suggestions={[
            { key: 'disableFactionLaws', label: tr("Без законов фракций"), hint: tr("Отключить законы фракций (поле движка, во встроенных не встречается)"), value: true },
            { key: 'disableMagicGuild', label: tr("Без гильдии магов"), hint: tr("Отключить гильдию магов"), value: true },
            { key: 'disableMagicCustomLearning', label: tr("Без свободного изучения магии"), hint: tr("Отключить свободное изучение магии"), value: true },
            { key: 'customAI', label: tr("ИИ компьютерных игроков"), hint: tr("Свой ИИ компьютерных игроков (идентификатор, например one_hero_hard)"), value: 'multi_hero_normal', options: AI_OPTIONS },
          ]} />
        <ExtraFields title={tr("Прочие условия победы")} obj={wc} known={new Set(['classic', 'desertion', 'desertionDay', 'desertionValue', 'heroLighting', 'heroLightingDay', 'lostStartHero', 'lostStartCity', 'lostStartCityDay', 'cityHold', 'cityHoldDays', 'isResetColdownCityHold', 'championSelectRule', 'gladiatorArena', 'gladiatorArenaRegistrationStartWork', 'gladiatorArenaRegistrationStartFight', 'gladiatorArenaDaysDelayStart', 'gladiatorArenaCountDay', 'tournament', 'tournamentPointsToWin', 'tournamentSaveArmy', 'tournamentDays', 'tournamentAnnounceDays'])}
          onChange={(k, v) => edit(tr("Условие {0}", [k]), d => { const w = (d.gameRules as Record<string, unknown>).winConditions as Record<string, unknown>; if (v === undefined) delete w[k]; else w[k] = v })} />
        <ExtraFields title={tr("Прочие поля шаблона")} obj={doc} known={new Set(['name', 'description', 'descBlocks', 'displayWinCondition', 'gameMode', 'sizeX', 'sizeZ', 'spawnInfos', 'maxAlliancesCount', 'gameRules', 'globalBans', 'valueOverrides', 'variants', 'zoneLayouts', 'mandatoryContent', 'contentCountLimits', 'contentPools', 'contentLists'])}
          onChange={(k, v) => edit(tr("Поле {0}", [k]), d => { const r = d as Record<string, unknown>; if (v === undefined) delete r[k]; else r[k] = v })} />
      </div>
    </div>
  )
}

export function asBonusList(b: unknown): Bonus[] {
  if (!b) return []
  return Array.isArray(b) ? (b as Bonus[]) : [b as Bonus]
}

const BONUS_TYPES = [
  { value: 'add_bonus_res', label: tr("Ресурсы") },
  { value: 'add_bonus_hero_spell', label: tr("Заклинание герою") },
  { value: 'add_bonus_hero_stat', label: tr("Параметр героя") },
  { value: 'add_bonus_hero_item', label: tr("Артефакт герою") },
  { value: 'add_bonus_hero_unit_multipler', label: tr("Множитель армии") },
]
const RESOURCES = [
  { value: 'gold', label: tr("Золото") }, { value: 'wood', label: tr("Дерево") }, { value: 'ore', label: tr("Руда") },
  { value: 'gemstones', label: tr("Самоцветы") }, { value: 'crystals', label: tr("Кристаллы") }, { value: 'mercury', label: tr("Ртуть") }, { value: 'alchemicalDust', label: tr("Алхимическая пыль") },
]

const STATS = [
  { value: 'magicCostSidSet', label: tr("стоимость заклинания") },
  { value: 'movementBonus', label: tr("бонус передвижения") },
  { value: 'movementPerBonus', label: tr("бонус передвижения, %") },
  { value: 'viewRadius', label: tr("радиус обзора") },
  { value: 'spellPowerSidSet', label: tr("сила заклинания") },
  { value: 'magicSchoolSet', label: tr("школа магии") },
]
const RECEIVERS = [{ value: '', label: tr("игроку") }, { value: 'start_hero', label: tr("стартовому герою") }, { value: 'all_heroes', label: tr("всем героям") }]
const FREE = '-999'
const isCost = (b: Bonus) => b.sid === 'add_bonus_hero_stat' && b.parameters?.[0] === 'magicCostSidSet'

/** A spell grant and a mana-cost change for the same spell and receiver read as one bonus: "spell, free". */
function bonusEntries(list: Bonus[]): { i: number; cost?: number }[] {
  const used = new Set<number>()
  const out: { i: number; cost?: number }[] = []
  list.forEach((b, i) => {
    if (used.has(i)) return
    used.add(i)
    if (b.sid === 'add_bonus_hero_spell') {
      const j = list.findIndex((c, k) => !used.has(k) && isCost(c) && c.parameters[1] === b.parameters?.[0] && (c.receiverFilter ?? '') === (b.receiverFilter ?? ''))
      if (j >= 0) { used.add(j); out.push({ i, cost: j }); return }
    }
    out.push({ i })
  })
  return out
}

/** Mana cost change: −999 means free, other negative numbers a discount. */
function ManaCost(props: { delta: string | undefined; onChange: (delta: string | undefined, c?: string) => void; allowNone?: boolean }) {
  const mode = props.delta === undefined ? 'none' : props.delta === FREE ? 'free' : 'less'
  return (
    <div className="row">
      <span className="muted">{tr("мана")}</span>
      <Seg value={mode} options={[...(props.allowNone ? [{ value: 'none', label: tr("обычная") }] : []), { value: 'free', label: tr("бесплатно") }, { value: 'less', label: tr("дешевле на") }]}
        onChange={m => props.onChange(m === 'none' ? undefined : m === 'free' ? FREE : '-10')} />
      {mode === 'less' && <NumInput value={-Number(props.delta)} int width={70} onChange={(n, c) => props.onChange(String(-(n ?? 0)), c)} />}
    </div>
  )
}

/** Parameters of an unknown bonus, one field each (a comma inside a value stays intact). */
function ParamRows({ value, onChange, from = 0 }: { value: string[]; onChange: (v: string[], c?: string) => void; from?: number }) {
  const tail = value.slice(from)
  return (
    <div style={{ display: 'grid', gap: 4 }}>
      {tail.map((v, k) => (
        <div className="row" key={k}>
          <span className="muted mono" style={{ width: 18, fontSize: 11 }}>{from + k + 1}</span>
          <span style={{ flex: 1 }}><TextInput value={v} mono onChange={(t, c) => onChange(value.map((x, j) => (j === from + k ? t : x)), c)} /></span>
        </div>
      ))}
      <div className="row">
        <button className="btn small" onClick={() => onChange([...value, ''])}><Plus aria-hidden />{tr("параметр")}</button>
        {tail.length > 0 && <button className="btn small" onClick={() => onChange(value.slice(0, -1))}>{tr("− последний")}</button>}
      </div>
    </div>
  )
}

function BonusesEditor() {
  const doc = useEditor(s => s.doc)!
  const list = asBonusList(doc.gameRules.bonuses)
  // Wastelands writes a single bonus as a bare object; keep that form while there is exactly one.
  const single = !!doc.gameRules.bonuses && !Array.isArray(doc.gameRules.bonuses)
  const write = (l: Bonus[], label: string, c?: string) => edit(label, d => { d.gameRules.bonuses = (single && l.length === 1 ? l[0] : l) as Draft<Bonus>[] }, c)
  const updMany = (changes: Record<number, Bonus | null>, label: string, c?: string) =>
    write(list.map((x, j) => (j in changes ? changes[j] : x)).filter((x): x is Bonus => x !== null), label, c)
  // Keeps the file's key order: sid, receiverSide, receiverFilter, parameters, then anything else.
  const withReceiver = (b: Bonus, f: string): Bonus => { const { sid, receiverSide, receiverFilter: _, parameters, ...rest } = b; return { sid, receiverSide, ...(f ? { receiverFilter: f } : {}), parameters, ...rest } as Bonus }
  return (
    <div className="items" style={{ maxWidth: 760 }}>
      <Help>{tr("Выдаются всем игрокам одинаково в начале игры.")}</Help>
      {bonusEntries(list).map(({ i, cost }) => {
        const b = list[i]
        const p = b.parameters ?? []
        const cb = cost === undefined ? undefined : list[cost]
        const setP = (np: string[], c?: string) => updMany({ [i]: { ...b, parameters: np } }, tr("Параметры бонуса"), c)
        const typeValue = isCost(b) ? 'spell_cost' : b.sid
        const stat = STATS.find(x => x.value === p[0])
        return (
          <div className="item" key={i}>
            <div className="item-head">
              <span style={{ width: 210 }}><Select value={typeValue} options={[...BONUS_TYPES.slice(0, 2), { value: 'spell_cost', label: tr("Скидка на заклинание") }, ...BONUS_TYPES.slice(2)]}
                onChange={sid => {
                  const base = { receiverSide: b.receiverSide ?? -1, ...(sid === 'add_bonus_res' ? {} : { receiverFilter: b.receiverFilter || 'start_hero' }) }
                  const nb = (sid === 'spell_cost' ? { sid: 'add_bonus_hero_stat', ...base, parameters: ['magicCostSidSet', 'neutral_magic_town_portal', FREE, '0'] }
                    : { sid, ...base, parameters: sid === 'add_bonus_res' ? ['gold', '1000'] : sid === 'add_bonus_hero_stat' ? ['movementBonus', '0'] : sid === 'add_bonus_hero_unit_multipler' ? ['2'] : sid === 'add_bonus_hero_spell' ? ['neutral_magic_town_portal'] : [''] }) as Bonus
                  updMany({ [i]: nb, ...(cost !== undefined ? { [cost]: null } : {}) }, tr("Тип бонуса"))
                }} /></span>
              <span className="t" />
              <span className="muted">{tr("кому")}</span>
              <span style={{ width: 170 }}><Select value={b.receiverFilter ?? ''} options={RECEIVERS}
                onChange={f => updMany({ [i]: withReceiver(b, f), ...(cb ? { [cost!]: withReceiver(cb, f) } : {}) }, tr("Получатель бонуса"))} /></span>
              <Expert>
                <span style={{ width: 120 }} title={tr("Кому выдаётся: −1 — всем игрокам (другие значения не встречаются)")}>
                  <Select value={String(b.receiverSide)} options={[{ value: '-1', label: tr("все игроки") }]} onChange={v => updMany({ [i]: { ...b, receiverSide: Number(v) }, ...(cb ? { [cost!]: { ...cb, receiverSide: Number(v) } } : {}) }, tr("Сторона бонуса"))} />
                </span>
              </Expert>
              <button className="btn icon small" title={tr("Удалить бонус")} onClick={() => updMany({ [i]: null, ...(cost !== undefined ? { [cost]: null } : {}) }, tr("Удалить бонус"))}><Trash2 aria-label={tr("Удалить")} /></button>
            </div>
            <div className="item-body">
              {b.sid === 'add_bonus_res' && (
                <div className="row"><span style={{ width: 200 }}><Select value={p[0]} options={RESOURCES} onChange={r => setP([r, p[1] ?? '0'])} /></span><NumInput value={Number(p[1] ?? 0)} int min={0} step={100} width={100} onChange={(n, c) => setP([p[0], String(n ?? 0)], c)} /></div>
              )}
              {b.sid === 'add_bonus_hero_spell' && (<>
                <Combo value={p[0]} options={V.magics()} placeholder={tr("заклинание")}
                  onChange={s => updMany({ [i]: { ...b, parameters: [s] }, ...(cb ? { [cost!]: { ...cb, parameters: [cb.parameters[0], s, ...cb.parameters.slice(2)] } } : {}) }, tr("Заклинание"))} />
                <ManaCost allowNone delta={cb?.parameters[2]} onChange={(delta, c) => {
                  if (delta === undefined) updMany({ [cost!]: null }, tr("Стоимость заклинания"))
                  else if (cb) updMany({ [cost!]: { ...cb, parameters: [cb.parameters[0], cb.parameters[1], delta, cb.parameters[3] ?? '0'] } }, tr("Стоимость заклинания"), c)
                  else write([...list.slice(0, i + 1), withReceiver({ sid: 'add_bonus_hero_stat', receiverSide: b.receiverSide ?? -1, receiverFilter: '', parameters: ['magicCostSidSet', p[0] ?? '', delta, '0'] }, b.receiverFilter ?? ''), ...list.slice(i + 1)], tr("Стоимость заклинания"))
                }} />
              </>)}
              {isCost(b) && (<>
                <Combo value={p[1]} options={V.magics()} placeholder={tr("заклинание")} onChange={s => setP([p[0], s, p[2] ?? FREE, p[3] ?? '0'])} />
                <ManaCost delta={p[2] ?? FREE} onChange={(delta, c) => setP([p[0], p[1] ?? '', delta ?? FREE, p[3] ?? '0'], c)} />
              </>)}
              {b.sid === 'add_bonus_hero_item' && <Combo value={p[0]} options={V.items()} placeholder={tr("артефакт")} onChange={s => setP([s])} />}
              {b.sid === 'add_bonus_hero_unit_multipler' && <div className="row"><span className="muted">{tr("множитель стартовой армии")}</span><NumInput value={Number(p[0] ?? 1)} min={0} step={0.5} width={80} onChange={(n, c) => setP([String(n ?? 1)], c)} /></div>}
              {b.sid === 'add_bonus_hero_stat' && !isCost(b) && (<>
                <div className="row">
                  <span style={{ width: 230 }}><Select value={p[0]} options={STATS.filter(x => x.value !== 'magicCostSidSet')} onChange={st => setP(st === 'spellPowerSidSet' ? [st, 'neutral_magic_town_portal', '1'] : [st, '0'])} /></span>
                  {p[0] !== 'movementBonus' && <NoEffect />}
                </div>
                {(p[0] === 'movementBonus' || p[0] === 'viewRadius' || p[0] === 'movementPerBonus') && (
                  <div className="row"><span className="muted">{p[0] === 'viewRadius' ? tr("клеток") : p[0] === 'movementPerBonus' ? tr("процентов") : tr("очков передвижения")}</span>
                    <NumInput value={Number(p[1] ?? 0)} int width={90} onChange={(n, c) => setP([p[0], String(n ?? 0)], c)} /></div>
                )}
                {p[0] === 'spellPowerSidSet' && (
                  <div className="row">
                    <span style={{ flex: 1 }}><Combo value={p[1]} options={V.magics()} placeholder={tr("заклинание")} onChange={s => setP([p[0], s, p[2] ?? '1'])} /></span>
                    <span className="muted">{tr("изменение")}</span>
                    <NumInput value={Number(p[2] ?? 0)} int width={70} onChange={(n, c) => setP([p[0], p[1] ?? '', String(n ?? 0)], c)} />
                  </div>
                )}
                {!stat || p[0] === 'magicSchoolSet' ? <ParamRows value={p} from={1} onChange={setP} /> : null}
              </>)}
              {!BONUS_TYPES.some(t => t.value === b.sid) && <ParamRows value={p} onChange={setP} />}
            </div>
          </div>
        )
      })}
      <div className="add-row">
        <button className="btn small" onClick={() => write([...list, { sid: 'add_bonus_hero_spell', receiverSide: -1, receiverFilter: 'start_hero', parameters: ['neutral_magic_town_portal'] }], tr("Новый бонус"))}><Plus aria-hidden />{tr("Бонус")}</button>
        <button className="btn small" title={tr("Как во встроенных дуэлях: Портал в город бесплатно")} onClick={() => write([...list,
          { sid: 'add_bonus_hero_spell', receiverSide: -1, receiverFilter: 'start_hero', parameters: ['neutral_magic_town_portal'] },
          { sid: 'add_bonus_hero_stat', receiverSide: -1, receiverFilter: 'start_hero', parameters: ['magicCostSidSet', 'neutral_magic_town_portal', FREE, '0'] }], tr("Бесплатный Портал в город"))}>{tr("+ Бесплатный «Портал в город»")}</button>
      </div>
    </div>
  )
}
