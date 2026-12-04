// Presets distilled from the built-in templates (most common values; see docs/research).
import type { CountLimit, ZoneLayout } from './types'
import { tr } from '../i18n'

/** The fixed 51-entry block that starts every built-in limits set, with the most common caps. */
export const BASE_LIMITS: CountLimit[] = [{"sid":"beer_fountain","maxCount":1},{"sid":"quixs_path","maxCount":1},{"sid":"mysterious_stone","maxCount":1},{"sid":"pile_of_books","maxCount":1},{"sid":"stables","maxCount":1},{"sid":"crystal_trail","maxCount":1},{"sid":"tear_of_truth","maxCount":1},{"sid":"fountain","maxCount":2},{"sid":"fountain_2","maxCount":2},{"sid":"mana_well","maxCount":1},{"sid":"huntsmans_camp","maxCount":1},{"sid":"market","maxCount":1},{"sid":"forge","maxCount":1},{"sid":"celestial_sphere","maxCount":1},{"sid":"arena","maxCount":1},{"sid":"sacrificial_shrine","maxCount":1},{"sid":"chimerologist","maxCount":1},{"sid":"wise_owl","maxCount":3},{"sid":"circus","maxCount":2},{"sid":"infernal_cirque","maxCount":2},{"sid":"university","maxCount":2},{"sid":"tree_of_abundance","maxCount":1},{"sid":"fickle_shrine","maxCount":1},{"sid":"insaras_eye","maxCount":1},{"sid":"watchtower","maxCount":1},{"sid":"flattering_mirror","maxCount":1},{"sid":"wind_rose","maxCount":1},{"sid":"pandora_box","variant":36,"maxCount":4},{"sid":"pandora_box","variant":37,"maxCount":4},{"sid":"pandora_box","variant":38,"maxCount":4},{"sid":"pandora_box","variant":39,"maxCount":4},{"sid":"pandora_box","variant":40,"maxCount":4},{"sid":"pandora_box","variant":41,"maxCount":4},{"sid":"pandora_box","variant":42,"maxCount":4},{"sid":"pandora_box","variant":43,"maxCount":4},{"sid":"pandora_box","variant":44,"maxCount":4},{"sid":"pandora_box","variant":45,"maxCount":4},{"sid":"pandora_box","variant":46,"maxCount":4},{"sid":"pandora_box","variant":47,"maxCount":4},{"sid":"pandora_box","variant":48,"maxCount":4},{"sid":"pandora_box","variant":49,"maxCount":4},{"sid":"pandora_box","variant":50,"maxCount":4},{"sid":"pandora_box","variant":51,"maxCount":4},{"sid":"pandora_box","variant":52,"maxCount":4},{"sid":"pandora_box","variant":53,"maxCount":4},{"sid":"pandora_box","variant":54,"maxCount":4},{"sid":"pandora_box","variant":55,"maxCount":4},{"sid":"pandora_box","variant":56,"maxCount":4},{"sid":"pandora_box","variant":57,"maxCount":4},{"sid":"pandora_box","variant":58,"maxCount":4},{"sid":"pandora_box","variant":59,"maxCount":4}]


const apd = (road: number, gsw: number[], noise = 0.3) => ({ repulsion: 1.0, noise, roadAttraction: road, obstacleAttraction: 0.0, groupSizeWeights: gsw })
const modes = (...m: [number, number, number][]) => m.map(([weight, minElevatedFraction, maxElevatedFraction]) => ({ weight, minElevatedFraction, maxElevatedFraction }))

/** The most reused layout bundles across the 194 built-in layouts. */
type LayoutBody = Pick<ZoneLayout, 'obstaclesFill' | 'obstaclesFillVoid' | 'lakesFill' | 'minLakeArea' | 'elevationClusterScale' | 'elevationModes' | 'roadClusterArea' | 'guardedEncounterResourceFractions' | 'ambientPickupDistribution'>

export const LAYOUT_PRESETS: { label: string; hint: string; layout: LayoutBody }[] = [
  { label: tr("Старт (против игроков)"), hint: tr("Как в Anarchy, Diamond, Flashback, Maze: плотные препятствия, мало озёр"), layout: {
    obstaclesFill: 0.48, obstaclesFillVoid: 0.48, lakesFill: 0.2, minLakeArea: 16, elevationClusterScale: 0.16, elevationModes: modes([2, 0.2, 0.4], [1, 0.6, 0.8]), roadClusterArea: 160,
    guardedEncounterResourceFractions: { countBounds: [], fractions: [0.66] }, ambientPickupDistribution: apd(0.5, [4, 1, 1]) } },
  { label: tr("Боковая (против игроков)"), hint: tr("Как в Expanse, Spider, Trinity: как старт, но больше озёр"), layout: {
    obstaclesFill: 0.48, obstaclesFillVoid: 0.48, lakesFill: 0.3, minLakeArea: 16, elevationClusterScale: 0.16, elevationModes: modes([2, 0.2, 0.4], [1, 0.6, 0.8]), roadClusterArea: 160,
    guardedEncounterResourceFractions: { countBounds: [], fractions: [0.5] }, ambientPickupDistribution: apd(0.5, [4, 1, 1]) } },
  { label: tr("Старт и стороны (против ИИ)"), hint: tr("Как в All Around, Highway, Junction: просторно, находки в стороне от дорог"), layout: {
    obstaclesFill: 0.24, obstaclesFillVoid: 0.48, lakesFill: 0.3, minLakeArea: 16, elevationClusterScale: 0.16, elevationModes: modes([2, 0.2, 0.4], [1, 0.6, 0.8]), roadClusterArea: 160,
    guardedEncounterResourceFractions: { countBounds: [], fractions: [0.66] }, ambientPickupDistribution: apd(-0.3, [20, 2, 1], 0.4) } },
  { label: tr("Центр (против ИИ)"), hint: tr("Центр всех шаблонов против компьютера"), layout: {
    obstaclesFill: 0.36, obstaclesFillVoid: 0.6, lakesFill: 0.3, minLakeArea: 16, elevationClusterScale: 0.16, elevationModes: modes([2, 0.2, 0.4], [1, 0.6, 0.8]), roadClusterArea: 160,
    guardedEncounterResourceFractions: { countBounds: [], fractions: [0.5] }, ambientPickupDistribution: apd(-0.3, [20, 2, 1]) } },
  { label: tr("Малая карта"), hint: tr("Как в Eye of the Storm, Madness, Showdown: тесно, рельеф «всё или ничего»"), layout: {
    obstaclesFill: 0.55, obstaclesFillVoid: 0.55, lakesFill: 0.3, minLakeArea: 12, elevationClusterScale: 0.128, elevationModes: modes([1, 0, 0.2], [1, 0.7, 0.8]), roadClusterArea: 128,
    guardedEncounterResourceFractions: { countBounds: [], fractions: [0.66] }, ambientPickupDistribution: apd(0.5, [4, 1, 1]) } },
]

/** Guard overrides that 17 built-ins carry for the biome creature banks. */
export const BANK_GUARD_OVERRIDES = [
  { sid: 'boreal_call', variant: -1, guardValue: 6000 },
  { sid: 'jousting_range', variant: -1, guardValue: 6000 },
  { sid: 'petrified_memorial', variant: -1, guardValue: 6000 },
  { sid: 'point_of_balance', variant: -1, guardValue: 7500 },
  { sid: 'the_gorge', variant: -1, guardValue: 6000 },
  { sid: 'unforgotten_grave', variant: -1, guardValue: 6000 },
  { sid: 'ritual_pyre', variant: -1, guardValue: 6000 },
]
