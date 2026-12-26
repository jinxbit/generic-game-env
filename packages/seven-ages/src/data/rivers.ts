// Which river borders of the CE map belong to one river, for Irrigation
// (rules version 46): it waters every land area beside its river, however far
// along. The map data only says that a border is a river (`~`, maps/ce.ts), and
// neighbouring borders don't settle it: the Volga and the Don both touch
// Mordovia. Read off the printed CE map (2097 px): borders joined by one
// unbroken blue line are one river, so the Rhine and the Danube, drawn as one
// line past the Black Forest and the Alps, count as one.
//
// Also the land border each canal runs along, which counts as a river when its
// Great Canal is built.
//
// The lower Don (Don Basin–Caucasus) is a river only from rules version 47, the
// upper Ural and Mekong from version 49 (LATE_RIVERS, ../engine/map.ts); on
// older maps those pairs are passed over.
//
// An area that a river only touches with its end, like West Siberia (Ural) and
// Yunnan (Mekong), is not beside it (Lior 2026-12-26, RULES.md AMBIG-57).

import type { AreaId } from '../types.ts'

export const RIVERS: Record<string, [AreaId, AreaId][]> = {
  tigris: [['alamut', 'assyria'], ['alamut', 'mesopotamia'], ['mesopotamia', 'persia']],
  rhineDanube: [['lowCountries', 'burgundy'], ['blackForest', 'burgundy'], ['blackForest', 'alps'], ['austria', 'alps'], ['austria', 'illyria'], ['dacia', 'illyria'], ['dacia', 'epirus'], ['dacia', 'thracia']],
  colorado: [['baja', 'grandCanyon'], ['california', 'grandCanyon'], ['california', 'rockies']],
  ganges: [['bengal', 'hyderabad'], ['deccan', 'bengal']],
  niger: [['benin', 'ghana'], ['mali', 'ghana'], ['mali', 'ivoryCoast'], ['niger', 'ghana']],
  congo: [['cameroon', 'congo'], ['chad', 'congo'], ['congo', 'gabon'], ['congo', 'sanga'], ['gabon', 'angola'], ['gabon', 'sanga'], ['sudan', 'congo']],
  volga: [['caucasus', 'volga'], ['mordovia', 'bashkir'], ['mordovia', 'gorky'], ['mordovia', 'volga'], ['muscovy', 'gorky']],
  don: [['mordovia', 'donBasin'], ['donBasin', 'caucasus']],
  mekong: [['champa', 'cambodia'], ['champa', 'siam'], ['tongKing', 'siam'], ['tongKing', 'burma']],
  eider: [['denmark', 'schleswig']],
  amazon: [['ecuador', 'theAmazon'], ['guiana', 'granChaco'], ['guiana', 'graoPara'], ['guiana', 'theAmazon'], ['theAmazon', 'granChaco'], ['venezuela', 'theAmazon']],
  nile: [['egypt', 'cyrenaica'], ['egypt', 'sudan'], ['sudan', 'ethiopia'], ['sudan', 'nubia']],
  parana: [['granChaco', 'andes'], ['granChaco', 'paraguay'], ['rioGrandeDoSul', 'argentina'], ['rioGrandeDoSul', 'paraguay']],
  mississippi: [['greatPlains', 'florida'], ['greatPlains', 'midWest'], ['greatPlains', 'minnesota'], ['midWest', 'appalacians'], ['midWest', 'florida'], ['texas', 'florida']],
  huangHe: [['honan', 'hopeh'], ['hopeh', 'shansi'], ['mongolia', 'shansi'], ['shansi', 'khalka'], ['shantung', 'hopeh']],
  yangtze: [['honan', 'hunan'], ['hunan', 'szechwan'], ['kiangsi', 'honan'], ['shantung', 'kiangsi'], ['yunnan', 'szechwan']],
  indus: [['kashmir', 'deccan'], ['kashmir', 'sind'], ['pakistan', 'sind']],
  amur: [['lakeBaikal', 'khalka'], ['lakeBaikal', 'mongolia']],
  limpopo: [['mozambique', 'zululand'], ['zimbabwe', 'botswana'], ['zimbabwe', 'zululand']],
  stLawrence: [['newEngland', 'quebec']],
  amuDarya: [['oxiana', 'parthia']],
  syrDarya: [['oxiana', 'turkestan'], ['transOxiana', 'oxiana'], ['turkestan', 'bihar']],
  ural: [['volga', 'kalmyk'], ['bashkir', 'kalmyk'], ['bashkir', 'transOxiana']],
}

/** The two land areas each canal runs between on the CE map. */
export const CANAL_BANKS: Record<string, [AreaId, AreaId]> = { kiel: ['denmark', 'schleswig'], panama: ['centralAmerica', 'llanos'], suez: ['egypt', 'palestine'] }
