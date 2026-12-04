import { Fragment } from 'react'
import { MOD } from './nav'
import { tr, trn } from '../i18n'

const KEYS: [string, string][] = [
  [`${MOD}K`, tr("все команды, поиск зон и связей")],
  [`${MOD}O / ${MOD}S`, tr("открыть / сохранить (⇧ — сохранить как)")],
  [`${MOD}Z / ${MOD}⇧Z`, tr("отменить / повторить")],
  ['1 … 8', tr("разделы: карта, правила, запреты, наполнение…")],
  ['N', tr("новая зона")],
  ['D', tr("копия выбранной зоны")],
  ['Del', tr("удалить выбранное")],
  ['L', tr("расставить зоны автоматически")],
  ['F', tr("показать всю карту")],
  ['\\', tr("скрыть боковые панели")],
  ['?', tr("эта справка")],
]

const TERMS: [string, string][] = [
  [tr("Вариант"), tr("Полный граф зон и связей. Если вариантов несколько, игра выбирает один случайно.")],
  [tr("Зона"), tr("Участок карты. Размер — доля площади относительно других зон.")],
  [tr("Главный объект"), tr("Город, стартовый замок, аванпост или арена. На них ссылаются по номеру.")],
  [tr("Связь"), tr("Проход с охраной между зонами, портал или «соседство» без прохода. Несколько одинаковых связей — несколько проходов.")],
  [tr("Обязательное наполнение"), tr("Объекты, которые точно появятся в зоне: шахты, жилища, банки.")],
  [tr("Пулы и ценность"), tr("Случайное наполнение: из каких пулов и на какую сумму генератор добавит объекты.")],
  [tr("Лимиты"), tr("Сколько объектов каждого вида может появиться в зоне.")],
  [tr("Ландшафт"), tr("Пресет рельефа: препятствия, озёра, возвышенности, дороги.")],
]

export function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <div className="overlay" onMouseDown={onClose} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}>
      <div className="dialog" role="dialog" aria-labelledby="help-title" style={{ width: 'min(760px, 94vw)' }} onMouseDown={e => e.stopPropagation()}>
        <h2 id="help-title">{tr("Справка")}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: 24 }}>
          <div>
            <div className="subhead" style={{ marginBottom: 6 }}>{tr("Клавиши")}</div>
            <dl>{KEYS.map(([k, v]) => <Fragment key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></Fragment>)}</dl>
            <div className="subhead" style={{ margin: '14px 0 6px' }}>{tr("На карте")}</div>
            <dl>
              <dt>{tr("двойной щелчок")}</dt><dd>{tr("новая зона")}</dd>
              <dt>{tr("тянуть за край")}</dt><dd>{tr("новая связь")}</dd>
              <dt>{tr("⇧ + рамка")}</dt><dd>{tr("выделить несколько зон")}</dd>
              <dt>{tr("щелчок по связи")}</dt><dd>{tr("повторный — следующая из пучка")}</dd>
              <dt>{tr("колесо")}</dt><dd>{tr("масштаб")}</dd>
            </dl>
          </div>
          <div>
            <div className="subhead" style={{ marginBottom: 6 }}>{tr("Понятия")}</div>
            <dl>{TERMS.map(([k, v]) => <Fragment key={k}><dt style={{ color: 'var(--text-hi)' }}>{k}</dt><dd>{v}</dd></Fragment>)}</dl>
          </div>
        </div>
        <p className="help" style={{ marginTop: 14 }}>{trn("Готовый файл положите в {0} вместе с картинкой {1} того же имени и перезапустите игру. Поля, которые редактор не знает, сохраняются без изменений.", [<code>HeroesOldenEra_Data\StreamingAssets\map_templates</code>, <code>.png</code>])}</p>
        <div className="actions"><button className="btn primary" onClick={onClose} autoFocus>{tr("Понятно")}</button></div>
      </div>
    </div>
  )
}
