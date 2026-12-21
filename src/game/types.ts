// Core domain types for Grand Doctrines.
// Everything in GameState is plain JSON so it can be cloned, tested, saved, and reloaded.

export type NationId = "valoria" | "aurelia" | "krovia" | "qaresh" | "norlund";
export type OwnerId = NationId | "neutral";
export type DifficultyId = "cadet" | "field-marshal" | "grandmaster";
export type TerrainId = "plains" | "forest" | "hills" | "mountain" | "desert";
export type UnitRole = "infantry" | "cavalry" | "ranged";
export type BuildingCategory = "economy" | "military" | "fort";
/** Special province resources. Each one can host a high-yield building that is destroyed on capture. */
export type SpecialResource = "gold" | "manpower";
/** Everything the player can build in a province: regular categories plus the special resource building. */
export type BuildChoice = BuildingCategory | "resource";
export type GameStatus = "playing" | "won" | "lost";
export type WinReason = "victory-points" | "rival-victory" | "eliminated" | "armistice";

export type EventTone = "neutral" | "good" | "bad" | "war" | "diplomacy" | "warning";
export type EventKind = "info" | "battle" | "capture" | "diplomacy" | "economy" | "warning" | "system";

export type TerrainDecorKind = "tree" | "hill" | "peak" | "dune" | "cactus" | "grass";

export interface TerrainDecorItem {
  kind: TerrainDecorKind;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  flip: boolean;
}

export interface ProvinceDefinition {
  id: string;
  name: string;
  owner: OwnerId;
  capitalOf: NationId | null;
  terrain: TerrainId;
  vp: number;
  gold: number;
  manpower: number;
  militia: number;
  /** Special resource found here, if any. Capturing the province is the only way to gain access to it. */
  resource: SpecialResource | null;
  seed: [number, number];
  label: [number, number];
  neighbors: string[];
  area: number;
  path: string;
  /** Baked terrain motifs (trees, hills, peaks, dunes, cacti, grass tufts) placed inside the province. */
  terrainDecor: TerrainDecorItem[];
}

export interface WorldGeometry {
  generatedBy: string;
  width: number;
  height: number;
  coastPath: string;
  islands: string[];
  provinces: ProvinceDefinition[];
}

/** Strength points per role. Every field is an integer and non-negative. */
export interface UnitCounts {
  infantry: number;
  cavalry: number;
  ranged: number;
}

export interface UnitDefinition {
  id: string;
  nationId: NationId;
  role: UnitRole;
  /** Display name, used for both singular and plural ("Knights", "Men-at-Arms"). */
  name: string;
  blurb: string;
  attack: number;
  defense: number;
  /** 1–5 rating shown as icons in the UI. */
  attackRating: number;
  /** 1–5 rating shown as icons in the UI. */
  defenseRating: number;
  costGold: number;
  costManpower: number;
}

export interface BuildingDefinition {
  id: string;
  nationId: NationId;
  category: BuildingCategory;
  name: string;
  blurb: string;
  effectLabels: string[];
  goldCost: number;
  /** Economy building: extra gold per turn. */
  goldPerTurn?: number;
  /** Military building: extra manpower per turn, reinforcement bonus and signature unit bonus. */
  manpowerPerTurn?: number;
  reinforceBonus?: number;
  signatureRole?: UnitRole;
  recruitBonus?: number;
  /** Fort: defense bonus per level (0.15 = +15%). */
  defensePerLevel?: number;
}

export interface AiPersonality {
  /** Willingness to start wars and take calculated risks (0..1). */
  aggression: number;
  /** Extra win-probability required before attacking (0..1). */
  caution: number;
  /** Preference for economy buildings and long-term growth (0..1). */
  economy: number;
  /** Preference for trade pacts and peaceful coexistence (0..1). */
  diplomacy: number;
}

export interface NationDefinition {
  id: NationId;
  name: string;
  shortName: string;
  adjective: string;
  leader: string;
  color: string;
  colorDark: string;
  colorLight: string;
  emblem: "crown" | "scale" | "shield" | "sun" | "banner";
  setupBlurb: string;
  playstyle: string;
  difficulty: "Beginner" | "Intermediate" | "Advanced";
  /** The unit role this nation's military building trains best. */
  signatureRole: UnitRole;
  capitalProvinceId: string;
  startingArmyProvinces: Array<{ provinceId: string; strength: number }>;
  personality: AiPersonality;
}

export interface ProvinceState {
  owner: OwnerId;
  /** Economy building (name and exact effect come from the owner's building roster). */
  economy: boolean;
  /** Military building (name and exact effect come from the owner's building roster). */
  military: boolean;
  fortLevel: number;
  /** Special building standing on this province's resource. Destroyed whenever the province changes hands. */
  resourceBuilt: boolean;
  /** Neutral militia defending this province. Once owned, garrison is derived from rules instead. */
  militia: number;
  /** True when the province already recruited or built this turn (or was captured this turn). */
  orderedThisTurn: boolean;
  /** True only on the turn the province changed hands, for clearer messaging. */
  capturedThisTurn: boolean;
}

export interface Army {
  id: string;
  nationId: NationId;
  name: string;
  provinceId: string;
  /** Current strength points by role. Total strength is the sum. */
  units: UnitCounts;
  /** Reinforcing heals toward these caps. Recruiting raises both units and maxUnits. */
  maxUnits: UnitCounts;
  movesLeft: number;
  attackedThisTurn: boolean;
}

export interface NationState {
  id: NationId;
  alive: boolean;
  treasury: number;
  manpower: number;
  /** Next sequential number for newly mustered armies. */
  armySeq: number;
}

export interface RelationState {
  a: NationId;
  b: NationId;
  atWar: boolean;
  relations: number;
  trade: boolean;
  nonAggressionUntilTurn: number;
  truceUntilTurn: number;
  warStartTurn: number | null;
}

export type OfferKind = "peace" | "trade" | "nap";

export interface PendingOffer {
  id: string;
  from: NationId;
  to: NationId;
  kind: OfferKind;
  createdTurn: number;
  expiresTurn: number;
}

export interface GameEvent {
  id: number;
  turn: number;
  kind: EventKind;
  tone: EventTone;
  text: string;
  nationId?: NationId;
  headline: boolean;
}

export interface AiMemory {
  warTarget: NationId | null;
  futureTarget: NationId | null;
}

export interface FinanceBreakdown {
  baseTax: number;
  trade: number;
  income: number;
  upkeep: number;
  net: number;
  treasuryBefore: number;
  treasuryAfter: number;
  manpowerGain: number;
}

export interface TurnReport {
  completedTurn: number;
  finance: FinanceBreakdown;
  headlines: GameEvent[];
  newOffers: PendingOffer[];
  warsDeclared: number;
  provincesCaptured: number;
}

export interface TutorialProgress {
  active: boolean;
  movedArmy: boolean;
  recruited: boolean;
  built: boolean;
  endedTurn: boolean;
  completed: boolean;
}

export interface GameStats {
  battlesWon: number;
  battlesLost: number;
  provincesCaptured: number;
  goldSpent: number;
  recruits: number;
  buildingsBuilt: number;
}

export interface GameState {
  version: number;
  seed: number;
  rngState: number;
  turn: number;
  playerNation: NationId;
  difficulty: DifficultyId;
  status: GameStatus;
  winner: NationId | null;
  winReason: WinReason | null;
  nations: Record<NationId, NationState>;
  provinces: Record<string, ProvinceState>;
  armies: Record<string, Army>;
  relations: Record<string, RelationState>;
  pendingOffers: PendingOffer[];
  /** Cooldown turn until which an AI will not repeat a declined offer (keyed kind:from:to). */
  offerCooldowns: Record<string, number>;
  nextOfferSeq: number;
  nextEventSeq: number;
  log: GameEvent[];
  lastReport: TurnReport | null;
  aiMemory: Record<NationId, AiMemory>;
  tutorial: TutorialProgress;
  stats: GameStats;
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export type DiplomacyAction = "trade" | "nap" | "war" | "peace";

export type GameAction =
  | { type: "move-army"; armyId: string; toProvinceId: string }
  | { type: "attack"; armyId: string; toProvinceId: string }
  | { type: "recruit"; provinceId: string; role: UnitRole }
  | { type: "build"; provinceId: string; category: BuildChoice }
  | { type: "diplomacy"; target: NationId; action: DiplomacyAction }
  | { type: "respond-offer"; offerId: string; accept: boolean }
  | { type: "end-turn" };

export interface ActionResult {
  ok: boolean;
  error?: string;
  /** Optional short confirmation for the UI after a successful action. */
  message?: string;
  state: GameState;
}

// ---------------------------------------------------------------------------
// Read-only projections used by the UI and AI
// ---------------------------------------------------------------------------

export interface ArmyView {
  army: Army;
  nation: NationDefinition;
  province: ProvinceDefinition;
  canAct: boolean;
}

export interface AttackForecast {
  attackerId: string;
  targetProvinceId: string;
  attackerName: string;
  defenderName: string;
  attackerStrength: number;
  defenderStrength: number;
  attackerPower: number;
  defenderPower: number;
  attackerUnits: UnitCounts;
  defenderUnits: UnitCounts;
  winProbability: number;
  expectedAttackerLoss: number;
  expectedDefenderLoss: number;
  requiredWarWith: NationId | null;
  blockedReason: string | null;
  verdict: "safe" | "favorable" | "risky" | "reckless";
}

export interface ProvinceSummary {
  def: ProvinceDefinition;
  state: ProvinceState;
  ownerName: string;
  isPlayerOwned: boolean;
  garrison: number;
  army: Army | null;
  vp: number;
  /** Buildings standing in the province (regular slots + special resource building). */
  placements: number;
  /** Maximum buildings the province can hold (3 regular slots, +1 with a special resource). */
  maxPlacements: number;
  goldIncome: number;
  manpowerIncome: number;
}
