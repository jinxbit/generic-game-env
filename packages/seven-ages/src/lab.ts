// The chronicle lab's door into 7 Ages (packages/chronicle-lab): everything
// the lab runs the chronicle pipeline with, in one entry, so the lab never
// reaches into this package's files one by one. The lab runs the same brief
// builders, parsers and checks the game ships; nothing here is lab-only
// logic, and nothing here changes what a move does.

export { gameDefinition, gameDefinitionV1, gameDefinitionV2, gameDefinitionV3, gameDefinitionV4, gameDefinitionV6, gameDefinitionV7, gameDefinitionV8, gameDefinitionV9, gameDefinitionV10, gameDefinitionV11, gameDefinitionV12, gameDefinitionV13, gameDefinitionV14, gameDefinitionV15, gameDefinitionV16, gameDefinitionV17, gameDefinitionV18, gameDefinitionV19, gameDefinitionV20, gameDefinitionV21, gameDefinitionV22, gameDefinitionV23, gameDefinitionV24, gameDefinitionV25, gameDefinitionV26, gameDefinitionV27, gameDefinitionV28, gameDefinitionV29, gameDefinitionV30, gameDefinitionV31, gameDefinitionV32, gameDefinitionV33, gameDefinitionV34, gameDefinitionV35, gameDefinitionV36, gameDefinitionV37, gameDefinitionV38, gameDefinitionV39, gameDefinitionV40, gameDefinitionV41, gameDefinitionV42, gameDefinitionV43, gameDefinitionV44, gameDefinitionV45, gameDefinitionV46, gameDefinitionV47, gameDefinitionV48, gameDefinitionV49, gameDefinitionV50, gameDefinitionV51, gameDefinitionV55, gameDefinitionV56, gameDefinitionV57, gameDefinitionV58, gameDefinitionV59, gameDefinitionV60, gameDefinitionV61, gameDefinitionV62, gameDefinitionV63, gameDefinitionV64, gameDefinitionV65, gameDefinitionV66, gameDefinitionV67, gameDefinitionV54, gameDefinitionV53, gameDefinitionV52, type GameState } from './rules.ts'
export { annalsRequest, critiqueRequest, sourcesAction, sourcesRequest, SYSTEM as CHRONICLE_SYSTEM, type AIRequest } from './chronicleAI.ts'
export { unfoldingBrief, UNFOLDING_GUIDE } from './chronicleAnnals.ts'
export { phrasesReused, pipelineWords, sameOpenings, varietyBrief, VARIETY_GUIDE, wornPhrases, type WornPhrase } from './chronicleWording.ts'
export { NO_HINDSIGHT, STANDING_BONDS } from './chronicleFrame.ts'
export { annalsAction, annalsEnd, annalsFixRequest, annalsLedger, annalsThrough, gameWords, parseAnnalsReply, UNTOLD_KINDS, type ParsedAnnals } from './chronicleAnnals.ts'
export { ANNALS_GUIDE_VERSION, expandBrief, nextPass, parseCritiqueReply, passMeta, sourcesDue, SOURCES_GUIDE_VERSION, subjectName, type ParsedSources } from './chronicleSources.ts'
export { parseReasonsReply, reasonsBrief, reasonsFixRequest, REASONS_SYSTEM, venturesOf, withReasons, type ParsedReasons, type Reason, type Venture } from './chronicleReasons.ts'
export { grudgeProblems, grudgesBetween, grudgesFed, grudgesText, toldGrudges, GRUDGES, type Grudge, type Grievance } from './chronicleGrudges.ts'
export { actionFor, CACHE_MARK, empireActions, frameBrief, frameFixRequest, FRAME_SYSTEM, parseFrameReply, scopeOf, scopeText, actionText, toldFixRequest, toldProblems, stakesText, withFrame, type EmpireAction, type EventGroup, type Frame, type ParsedFrame, type Scope } from './chronicleFrame.ts'
export { narrativeFeed, type NarrativeFeed } from './chronicleFeed.ts'
export { CONTINUITY_RULE, LEADUP_RULE, NEAR_STEPS, parseRelationsReply, relationCues, relationsBrief, relationsFixRequest, relationsMarkdown, RELATIONS_SYSTEM, standingBonds, withRelations, type ParsedRelations, type RelationCue, type RelationCuesOptions, type RelationsBriefOptions } from './chronicleRelations.ts'
export { annalsCauseSection, identityTags, lastTurn, parseThreadsReply, threadsBrief, threadsDue, threadsFixRequest, THREADS_SYSTEM, type ParsedThreads, type ThreadBeat, type ThreadCue, type ThreadSeedState } from './chronicleThreads.ts'
export { eventText } from './chronicleHappenings.ts'
export { companies, companyLine, veteransIn, type Company } from './chronicleUnits.ts'
export { recordRolls, type Roll } from './chronicleRolls.ts'
export type { AnnalCritiquePoint, AnnalEntry, AnnalSource, ChronicleEvent, GameAction, GameData } from './types.ts'
// Stage 4 of the lab, the formats players read: short stories, podcast episodes and encyclopedia articles.
export { articleAction, articleMarkdown, articleRequest, podcastRequest, shortStoryRequest } from './chronicleAI.ts'
export { narratorLabel, storyAction, storyEvents, storyPick, storyRoll, storyText, styleById, STORY_GUIDE_VERSION, type StorySetup } from './chronicleStories.ts'
export { podcastAction, podcastPick, podcastText, PODCAST_GUIDE_VERSION } from './chroniclePodcast.ts'
export { annalSubjects } from './chronicleSources.ts'
export type { ChronicleArticle } from './types.ts'
// The witnesses and compilers (the lab's `witnesses` recipe): plan, settings, accounts, histories.
export { accountChecks, aRole, checkWitnessPlan, compileBrief, compileMaterial, compileRelations, compileSettingBrief, compileSkeleton, compileTriggers, COMPILE_SYSTEM, cultureBrief, CULTURE_SYSTEM, eventSize, frameForWitness, frameKey, nameSheet, namesBrief, NAMES_SYSTEM, parseNamesReply, planMarkdown, recordFate, recordsAsOf, rulerOf, seatOf, settingBrief, settingLine, SETTING_SYSTEM, witnessBrief, witnessCandidates, witnessPlan, WITNESS_SYSTEM, yearWarnings, type CompileTrigger, type KeptName, type RecordFate, type WitnessAuthor, type WitnessCandidate, type WitnessEntry, type WitnessPlan, type WitnessPlanOptions, type YearsOf } from './chronicleWitnesses.ts'
export { ACCOUNTS_FEWER, ACCOUNTS_MORE, ACCOUNTS_PER_PERIOD } from './data/chronicleWitnesses.ts'
export { calendar, yearText } from './chronicleReadings.ts'
export { age as worldAge, warOutcome } from './chronicleRelations.ts'
