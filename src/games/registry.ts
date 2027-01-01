// The games this deployment runs — the one list to edit when adding, removing
// or version-pinning a game. Imported for its side effect by every entry
// point that runs rules: the browser (src/main.tsx), the Edge Functions
// (supabase/functions/_shared/games.ts) and the test setup
// (src/test/setup.ts). A site with one game registered is a single-game
// site; with several, the create-game screen offers a picker.
//
// Server-reachable: every import here must resolve in the Edge Runtime too,
// which means each package specifier needs an entry in
// supabase/functions/deno.json (edgeFunctionImports.test.ts checks this).
//
// To keep games that started under an older rules version playable after a
// replay-incompatible rules change, register the old version alongside the
// new one (e.g. install it under an npm alias) until no game uses it.

import { registerGame } from '@game-platform/sdk'
import { gameDefinition as bauernschlau } from '@game-platform/bauernschlau/rules'
import { gameDefinition as incorporated } from '@game-platform/incorporated/rules'
import { gameDefinition as kogge } from '@game-platform/kogge/rules'
import { gameDefinition as magic } from '@game-platform/magic/rules'
import { gameDefinition as magnaGrecia } from '@game-platform/magna-grecia/rules'
import { gameDefinition as riseAndFall } from '@game-platform/rise-and-fall/rules'
import { gameDefinition as sevenAges, gameDefinitionV1 as sevenAgesV1, gameDefinitionV2 as sevenAgesV2, gameDefinitionV3 as sevenAgesV3, gameDefinitionV4 as sevenAgesV4, gameDefinitionV6 as sevenAgesV6, gameDefinitionV7 as sevenAgesV7, gameDefinitionV8 as sevenAgesV8, gameDefinitionV9 as sevenAgesV9, gameDefinitionV10 as sevenAgesV10, gameDefinitionV11 as sevenAgesV11, gameDefinitionV12 as sevenAgesV12, gameDefinitionV13 as sevenAgesV13, gameDefinitionV14 as sevenAgesV14, gameDefinitionV15 as sevenAgesV15, gameDefinitionV16 as sevenAgesV16, gameDefinitionV17 as sevenAgesV17, gameDefinitionV18 as sevenAgesV18, gameDefinitionV19 as sevenAgesV19, gameDefinitionV20 as sevenAgesV20, gameDefinitionV21 as sevenAgesV21, gameDefinitionV22 as sevenAgesV22, gameDefinitionV23 as sevenAgesV23, gameDefinitionV24 as sevenAgesV24, gameDefinitionV25 as sevenAgesV25, gameDefinitionV26 as sevenAgesV26, gameDefinitionV27 as sevenAgesV27, gameDefinitionV28 as sevenAgesV28, gameDefinitionV29 as sevenAgesV29, gameDefinitionV30 as sevenAgesV30, gameDefinitionV31 as sevenAgesV31, gameDefinitionV32 as sevenAgesV32, gameDefinitionV33 as sevenAgesV33, gameDefinitionV34 as sevenAgesV34, gameDefinitionV35 as sevenAgesV35, gameDefinitionV36 as sevenAgesV36, gameDefinitionV37 as sevenAgesV37, gameDefinitionV38 as sevenAgesV38, gameDefinitionV39 as sevenAgesV39, gameDefinitionV42 as sevenAgesV42, gameDefinitionV43 as sevenAgesV43, gameDefinitionV44 as sevenAgesV44, gameDefinitionV45 as sevenAgesV45, gameDefinitionV46 as sevenAgesV46, gameDefinitionV47 as sevenAgesV47, gameDefinitionV48 as sevenAgesV48, gameDefinitionV49 as sevenAgesV49, gameDefinitionV50 as sevenAgesV50, gameDefinitionV51 as sevenAgesV51, gameDefinitionV55 as sevenAgesV55, gameDefinitionV56 as sevenAgesV56, gameDefinitionV57 as sevenAgesV57, gameDefinitionV58 as sevenAgesV58, gameDefinitionV59 as sevenAgesV59, gameDefinitionV60 as sevenAgesV60, gameDefinitionV61 as sevenAgesV61, gameDefinitionV62 as sevenAgesV62, gameDefinitionV63 as sevenAgesV63, gameDefinitionV64 as sevenAgesV64, gameDefinitionV65 as sevenAgesV65, gameDefinitionV66 as sevenAgesV66, gameDefinitionV67 as sevenAgesV67, gameDefinitionV54 as sevenAgesV54, gameDefinitionV53 as sevenAgesV53, gameDefinitionV52 as sevenAgesV52, gameDefinitionV41 as sevenAgesV41, gameDefinitionV40 as sevenAgesV40 } from '@game-platform/seven-ages/rules'
import { gameDefinition as shark, gameDefinitionV1 as sharkV1 } from '@game-platform/shark/rules'
import { gameDefinition as texasHoldem } from '@game-platform/texas-holdem/rules'
import { gameDefinition as uniquePick } from '@game-platform/unique-pick/rules'

export const REGISTERED_GAMES = [uniquePick, incorporated, kogge, shark, sharkV1, riseAndFall, texasHoldem, bauernschlau, magnaGrecia, magic, sevenAges, sevenAgesV62, sevenAgesV63, sevenAgesV64, sevenAgesV65, sevenAgesV66, sevenAgesV67, sevenAgesV61, sevenAgesV60, sevenAgesV59, sevenAgesV58, sevenAgesV57, sevenAgesV56, sevenAgesV55, sevenAgesV54, sevenAgesV53, sevenAgesV52, sevenAgesV51, sevenAgesV50, sevenAgesV49, sevenAgesV48, sevenAgesV47, sevenAgesV46, sevenAgesV45, sevenAgesV44, sevenAgesV43, sevenAgesV42, sevenAgesV41, sevenAgesV40, sevenAgesV39, sevenAgesV38, sevenAgesV37, sevenAgesV36, sevenAgesV35, sevenAgesV34, sevenAgesV33, sevenAgesV32, sevenAgesV31, sevenAgesV30, sevenAgesV29, sevenAgesV28, sevenAgesV27, sevenAgesV26, sevenAgesV25, sevenAgesV24, sevenAgesV23, sevenAgesV22, sevenAgesV21, sevenAgesV20, sevenAgesV19, sevenAgesV18, sevenAgesV17, sevenAgesV16, sevenAgesV15, sevenAgesV14, sevenAgesV13, sevenAgesV12, sevenAgesV11, sevenAgesV10, sevenAgesV9, sevenAgesV8, sevenAgesV7, sevenAgesV6, sevenAgesV4, sevenAgesV3, sevenAgesV2, sevenAgesV1]

for (const definition of REGISTERED_GAMES) registerGame(definition)
