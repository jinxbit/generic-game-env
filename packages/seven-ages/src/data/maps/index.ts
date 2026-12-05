// The built-in maps a room can play on (the `map` option). A map asset chosen
// for the room (the platform's "assets", see rules.ts `assetKinds`) replaces
// the built-in one. To add a map, add a file next to these and list it here.

import type { MapData } from '../../types.ts'
import { CE_MAP } from './ce.ts'
import { SAMPLE_MAP } from './sample.ts'

export const MAPS: Record<string, { name: string; map: MapData }> = {
  sample: { name: 'Sample: the Old World (schematic, 60 areas)', map: SAMPLE_MAP },
  ce: { name: '7 Ages CE world map (341 areas)', map: CE_MAP },
}

export const DEFAULT_MAP = 'sample'
