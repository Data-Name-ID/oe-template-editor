import { Fragment } from 'react'
import { MOD } from './nav'

const KEYS: [string, string][] = [
  [`${MOD}K`, 'все команды, поиск зон и связей'],
  [`${MOD}O / ${MOD}S`, 'открыть / сохранить (⇧ — сохранить как)'],
  [`${MOD}Z / ${MOD}⇧Z`, 'отменить / повторить'],
  ['1 … 8', 'разделы: карта, правила, запреты, наполнение…'],
  ['N', 'новая зона'],
  ['D', 'копия выбранной зоны'],
  ['Del', 'удалить выбранное'],
  ['L', 'расставить зоны автоматически'],
  ['F', 'показать всю карту'],
  ['\\', 'скрыть боковые панели'],
  ['?', 'эта справка'],
]

const TERMS: [string, string][] = [
  ['Вариант', 'Полный граф зон и связей. Если вариантов несколько, игра выбирает один случайно.'],
  ['Зона', 'Участок карты. Размер — доля площади относительно других зон.'],
  ['Главный объект', 'Город, стартовый замок, аванпост или арена. На них ссылаются по номеру.'],
  ['Связь', 'Проход с охраной между зонами, портал или «соседство» без прохода. Несколько одинаковых связей — несколько проходов.'],
  ['Обязательное наполнение', 'Объекты, которые точно появятся в зоне: шахты, жилища, банки.'],
  ['Пулы и ценность', 'Случайное наполнение: из каких пулов и на какую сумму генератор добавит объекты.'],
  ['Лимиты', 'Сколько объектов каждого вида может появиться в зоне.'],
  ['Ландшафт', 'Пресет рельефа: препятствия, озёра, возвышенности, дороги.'],
]

export function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="dialog" role="dialog" aria-labelledby="help-title" style={{ width: 'min(760px, 94vw)' }} onMouseDown={e => e.stopPropagation()}>
        <h2 id="help-title">Справка</h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: 24 }}>
          <div>
            <div className="subhead" style={{ marginBottom: 6 }}>Клавиши</div>
            <dl>{KEYS.map(([k, v]) => <Fragment key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></Fragment>)}</dl>
            <div className="subhead" style={{ margin: '14px 0 6px' }}>На карте</div>
            <dl>
              <dt>двойной щелчок</dt><dd>новая зона</dd>
              <dt>тянуть за край</dt><dd>новая связь</dd>
              <dt>⇧ + рамка</dt><dd>выделить несколько зон</dd>
              <dt>щелчок по связи</dt><dd>повторный — следующая из пучка</dd>
              <dt>колесо</dt><dd>масштаб</dd>
            </dl>
          </div>
          <div>
            <div className="subhead" style={{ marginBottom: 6 }}>Понятия</div>
            <dl>{TERMS.map(([k, v]) => <Fragment key={k}><dt style={{ color: 'var(--text-hi)' }}>{k}</dt><dd>{v}</dd></Fragment>)}</dl>
          </div>
        </div>
        <p className="help" style={{ marginTop: 14 }}>
          Готовый файл положите в <code>HeroesOldenEra_Data\StreamingAssets\map_templates</code> вместе с картинкой <code>.png</code> того же имени и перезапустите игру.
          Поля, которые редактор не знает, сохраняются без изменений.
        </p>
        <div className="actions"><button className="btn primary" onClick={onClose} autoFocus>Понятно</button></div>
      </div>
    </div>
  )
}
