import type { Options, Producing } from './engine/types'

type RuleSet = Pick<Options, 'noAdjacent68' | 'noAdjacent212' | 'noSameNumberAdjacent' | 'noSameResourceAdjacent'
  | 'resourceEquity' | 'maxIntersectionPips' | 'harborNoOwnResource' | 'clusterHot'>

/** The chaos slider: five stops from tightly balanced to deliberately lopsided. */
export const CHAOS: { label: string; blurb: string; rules: RuleSet }[] = [
  {
    label: 'Tournament', blurb: 'Every fairness rule on. No runaway spots.',
    rules: { noAdjacent68: true, noAdjacent212: true, noSameNumberAdjacent: true, noSameResourceAdjacent: true,
      resourceEquity: true, maxIntersectionPips: 11, harborNoOwnResource: true, clusterHot: false },
  },
  {
    label: 'Balanced', blurb: 'Fair resources and no 6/8 neighbors.',
    rules: { noAdjacent68: true, noAdjacent212: false, noSameNumberAdjacent: true, noSameResourceAdjacent: false,
      resourceEquity: true, maxIntersectionPips: 12, harborNoOwnResource: false, clusterHot: false },
  },
  {
    label: 'Classic', blurb: 'The usual table rules: 6s and 8s never touch, no matching neighbors.',
    rules: { noAdjacent68: true, noAdjacent212: false, noSameNumberAdjacent: true, noSameResourceAdjacent: false,
      resourceEquity: false, maxIntersectionPips: null, harborNoOwnResource: false, clusterHot: false },
  },
  {
    label: 'Loose', blurb: 'Pure shuffle. Anything goes.',
    rules: { noAdjacent68: false, noAdjacent212: false, noSameNumberAdjacent: false, noSameResourceAdjacent: false,
      resourceEquity: false, maxIntersectionPips: null, harborNoOwnResource: false, clusterHot: false },
  },
  {
    label: 'Wild West', blurb: '6s and 8s clump into hot zones worth fighting over.',
    rules: { noAdjacent68: false, noAdjacent212: false, noSameNumberAdjacent: false, noSameResourceAdjacent: false,
      resourceEquity: false, maxIntersectionPips: null, harborNoOwnResource: false, clusterHot: true },
  },
]

export function chaosIndex(o: Options): number {
  return CHAOS.findIndex((c) => (Object.keys(c.rules) as (keyof RuleSet)[]).every((k) => c.rules[k] === o[k]))
}

type ScenarioSet = Pick<Options, 'scarce' | 'rich' | 'hotNumbers' | 'desert'>

/** Themed setups that still use only the pieces in the box. */
export const SCENARIOS: { id: string; label: string; blurb: string; set: ScenarioSet }[] = [
  { id: 'none', label: 'None', blurb: '', set: { scarce: null, rich: null, hotNumbers: 'anywhere', desert: 'random' } },
  { id: 'brick-famine', label: 'Brick Famine', blurb: 'Hills only get 2, 3, 11 or 12. Every brick is precious.',
    set: { scarce: 'hills', rich: null, hotNumbers: 'anywhere', desert: 'random' } },
  { id: 'lumber-drought', label: 'Lumber Drought', blurb: 'Forests only get rare numbers. Roads get expensive.',
    set: { scarce: 'forest', rich: null, hotNumbers: 'anywhere', desert: 'random' } },
  { id: 'ore-rush', label: 'Ore Rush', blurb: 'Mountains get the best numbers. Cities race.',
    set: { scarce: null, rich: 'mountains', hotNumbers: 'anywhere', desert: 'random' } },
  { id: 'breadbasket', label: 'Breadbasket', blurb: 'Fields get the best numbers.',
    set: { scarce: null, rich: 'fields', hotNumbers: 'anywhere', desert: 'random' } },
  { id: 'hot-coast', label: 'Hot Coast', blurb: '6s and 8s only on the coast, next to the harbors.',
    set: { scarce: null, rich: null, hotNumbers: 'coast', desert: 'random' } },
  { id: 'desert-heart', label: 'Desert Heart', blurb: 'A dead center and a rich coastline. Everyone races outward.',
    set: { scarce: null, rich: null, hotNumbers: 'coast', desert: 'center' } },
]

export function scenarioId(o: Options): string {
  return SCENARIOS.find((s) => (Object.keys(s.set) as (keyof ScenarioSet)[]).every((k) => s.set[k] === o[k]))?.id ?? 'custom'
}

export const RESOURCE_NAME: Record<Producing, string> = {
  forest: 'Forest', pasture: 'Pasture', fields: 'Fields', hills: 'Hills', mountains: 'Mountains',
}
