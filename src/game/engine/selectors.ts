import {
  BASE_GARRISON,
  CAPITAL_GUARD_BONUS,
  DIFFICULTY_INFO,
  MAX_ARMY_STRENGTH,
  MAX_BUILDING_SLOTS,
  RECRUIT_STRENGTH,
  TERRAIN_INFO,
  TRADE_INCOME_BASE,
  UPKEEP_PER_STRENGTH
} from "../constants";
import {
  MAX_FORT_LEVEL,
  RESOURCE_INFO,
  getFortDefensePerLevel,
  getNationBuildings
} from "../data/buildings";
import {
  NATIONS,
  NATION_IDS,
  NEUTRAL_NAME,
  nationColor,
  nationName,
  nationShortName
} from "../data/nations";
import { addUnits, emptyUnits, getNationUnits, totalUnits, unitCounts, UNIT_ROLES } from "../data/units";
import { PROVINCES, VICTORY_VP_REQUIRED, provinceDef } from "../data/world";
import type {
  Army,
  FinanceBreakdown,
  GameState,
  NationDefinition,
  NationId,
  OwnerId,
  ProvinceDefinition,
  ProvinceState,
  ProvinceSummary,
  RelationState,
  UnitCounts
} from "../types";

// --- Relations ---------------------------------------------------------------

export function relationKey(a: NationId, b: NationId): string {
  return a < b ? `${a}__${b}` : `${b}__${a}`;
}

export function getRelation(state: GameState, a: NationId, b: NationId): RelationState {
  const relation = state.relations[relationKey(a, b)];
  if (!relation) {
    throw new Error(`Missing relation between ${a} and ${b}`);
  }
  return relation;
}

export function isAtWar(state: GameState, a: NationId, b: NationId): boolean {
  if (a === b) return false;
  return getRelation(state, a, b).atWar;
}

export function hasActiveNap(state: GameState, a: NationId, b: NationId): boolean {
  if (a === b) return false;
  return getRelation(state, a, b).nonAggressionUntilTurn >= state.turn;
}

export function hasActiveTruce(state: GameState, a: NationId, b: NationId): boolean {
  if (a === b) return false;
  return getRelation(state, a, b).truceUntilTurn > state.turn;
}

export function areTradePartners(state: GameState, a: NationId, b: NationId): boolean {
  if (a === b) return false;
  const relation = getRelation(state, a, b);
  return relation.trade && !relation.atWar && state.nations[a].alive && state.nations[b].alive;
}

/** A human-readable description of the diplomatic status between two nations. */
export function relationStatusLabel(state: GameState, a: NationId, b: NationId): string {
  if (a === b) return "Your own nation";
  const relation = getRelation(state, a, b);
  if (relation.atWar) return "At war";
  const bits: string[] = [];
  if (relation.trade) bits.push("Trade pact");
  if (hasActiveNap(state, a, b)) bits.push(`Non-aggression until turn ${relation.nonAggressionUntilTurn}`);
  if (hasActiveTruce(state, a, b)) bits.push("Truce");
  return bits.length > 0 ? bits.join(" · ") : "At peace";
}

export function relationMood(relations: number): "Hostile" | "Wary" | "Neutral" | "Cordial" | "Friendly" {
  if (relations <= -50) return "Hostile";
  if (relations < -15) return "Wary";
  if (relations < 20) return "Neutral";
  if (relations < 50) return "Cordial";
  return "Friendly";
}

/** Why an attack on this province is currently forbidden (null means allowed, possibly after declaring war). */
export function attackBlockReason(state: GameState, attacker: NationId, targetProvinceId: string): string | null {
  const target = state.provinces[targetProvinceId];
  if (!target) return "Unknown province";
  if (target.owner === attacker) return "That province is already yours.";
  if (target.owner === "neutral") return null;
  const relation = getRelation(state, attacker, target.owner);
  if (relation.atWar) return null;
  if (hasActiveNap(state, attacker, target.owner)) {
    return `Non-aggression pact with ${nationShortName(target.owner)} lasts until turn ${relation.nonAggressionUntilTurn}.`;
  }
  if (hasActiveTruce(state, attacker, target.owner)) {
    return `Truce with ${nationShortName(target.owner)} holds until turn ${relation.truceUntilTurn}.`;
  }
  return null;
}

/** Returns the nation that would be dragged into war if this attack is launched. */
export function warTargetForAttack(state: GameState, attacker: NationId, targetProvinceId: string): NationId | null {
  const owner = state.provinces[targetProvinceId]?.owner;
  if (!owner || owner === "neutral" || owner === attacker) return null;
  return getRelation(state, attacker, owner).atWar ? null : owner;
}

// --- Armies ------------------------------------------------------------------

export function getArmy(state: GameState, armyId: string): Army | null {
  return state.armies[armyId] ?? null;
}

export function armyAt(state: GameState, provinceId: string): Army | null {
  for (const army of Object.values(state.armies)) {
    if (army.provinceId === provinceId) return army;
  }
  return null;
}

export function armiesOf(state: GameState, nationId: NationId): Army[] {
  return Object.values(state.armies)
    .filter((army) => army.nationId === nationId)
    .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
}

export function armyStrength(army: Army): number {
  return totalUnits(army.units);
}

export function armyMaxStrength(army: Army): number {
  return totalUnits(army.maxUnits);
}

export function totalArmyStrength(state: GameState, nationId: NationId): number {
  let total = 0;
  for (const army of Object.values(state.armies)) {
    if (army.nationId === nationId) total += armyStrength(army);
  }
  return total;
}

export function nationUnitTotals(state: GameState, nationId: NationId): UnitCounts {
  let totals = emptyUnits();
  for (const army of Object.values(state.armies)) {
    if (army.nationId === nationId) totals = addUnits(totals, army.units);
  }
  return totals;
}

export function playerReadyArmies(state: GameState): Army[] {
  return armiesOf(state, state.playerNation).filter((army) => army.movesLeft > 0);
}

// --- Provinces & defenses ----------------------------------------------------

export function getGarrison(state: GameState, provinceId: string): number {
  const province = state.provinces[provinceId];
  if (!province) return 0;
  if (province.owner === "neutral") return province.militia;
  const def = PROVINCES[provinceId];
  const capitalGuard = def.capitalOf === province.owner ? CAPITAL_GUARD_BONUS : 0;
  return BASE_GARRISON + capitalGuard;
}

/** Garrisons and neutral militia always fight as Infantry. */
export function getGarrisonUnits(state: GameState, provinceId: string): UnitCounts {
  return unitCounts({ infantry: getGarrison(state, provinceId) });
}

/** All defending strength at a province: the stationed field army plus its garrison. */
export function defendingUnitsAt(state: GameState, provinceId: string): UnitCounts {
  const army = armyAt(state, provinceId);
  return addUnits(army?.units ?? emptyUnits(), getGarrisonUnits(state, provinceId));
}

/** Terrain and fort multipliers for a defending province. */
export function territoryDefenseMultiplier(state: GameState, provinceId: string): number {
  const def = provinceDef(provinceId);
  const province = state.provinces[provinceId];
  const terrain = TERRAIN_INFO[def.terrain].defenseBonus;
  const fort = province.fortLevel * getFortDefensePerLevel(province.owner);
  return 1 + terrain + fort;
}

/** Regular building slots used (economy, military, fort levels). The special resource building is tracked separately. */
export function buildingSlotsUsed(province: ProvinceState): number {
  return (province.economy ? 1 : 0) + (province.military ? 1 : 0) + province.fortLevel;
}

/** All buildings standing in a province, including the special resource building. */
export function buildingsPlaced(province: ProvinceState): number {
  return buildingSlotsUsed(province) + (province.resourceBuilt ? 1 : 0);
}

/** Total buildings a province can ever hold: 3 regular slots, plus one for its special resource. */
export function provinceMaxPlacements(def: ProvinceDefinition): number {
  return MAX_BUILDING_SLOTS + (def.resource ? 1 : 0);
}

/** Extra gold per turn from the special resource building (0 if absent, destroyed or a different resource). */
export function resourceGoldIncome(def: ProvinceDefinition, province: ProvinceState): number {
  return def.resource === "gold" && province.resourceBuilt ? RESOURCE_INFO.gold.goldPerTurn ?? 0 : 0;
}

/** Extra manpower per turn from the special resource building. */
export function resourceManpowerIncome(def: ProvinceDefinition, province: ProvinceState): number {
  return def.resource === "manpower" && province.resourceBuilt ? RESOURCE_INFO.manpower.manpowerPerTurn ?? 0 : 0;
}

export function provinceGoldIncome(state: GameState, provinceId: string): number {
  const def = provinceDef(provinceId);
  const province = state.provinces[provinceId];
  if (!province || province.owner === "neutral") return 0;
  const economyBuilding = getNationBuildings(province.owner).economy;
  return def.gold + (province.economy ? economyBuilding.goldPerTurn ?? 0 : 0) + resourceGoldIncome(def, province);
}

export function provinceManpowerIncome(state: GameState, provinceId: string): number {
  const def = provinceDef(provinceId);
  const province = state.provinces[provinceId];
  if (!province || province.owner === "neutral") return 0;
  const militaryBuilding = getNationBuildings(province.owner).military;
  return def.manpower + (province.military ? militaryBuilding.manpowerPerTurn ?? 0 : 0) + resourceManpowerIncome(def, province);
}

export type BuildStatusTone = "green" | "red" | "grey";

export interface ProvinceBuildStatus {
  tone: BuildStatusTone;
  /** Short explanation shown on hover / in the build panel when no order is possible. */
  reason: string | null;
  placed: number;
  max: number;
  /** When green: whether a building or a recruitment can be afforded right now. */
  action: "build" | "recruit" | null;
}

/**
 * Build-map-mode status of a province for the player. The Build tab handles both province
 * orders (recruit or build), so green means an affordable order is possible this turn:
 *  - green: your province, not yet ordered, and something is affordable
 *  - red:   your province, but it cannot take an order now (already ordered, nothing left, too poor)
 *  - grey:  not your territory
 */
export function provinceBuildStatus(state: GameState, provinceId: string): ProvinceBuildStatus {
  const def = provinceDef(provinceId);
  const province = state.provinces[provinceId];
  const placed = buildingsPlaced(province);
  const max = provinceMaxPlacements(def);
  const playerId = state.playerNation;

  if (province.owner !== playerId) {
    return { tone: "grey", reason: "Not your territory", placed, max, action: null };
  }
  if (province.orderedThisTurn) {
    return {
      tone: "red",
      reason: province.capturedThisTurn ? "Just captured — ready next turn" : "Already ordered this turn",
      placed,
      max,
      action: null
    };
  }

  const nation = state.nations[playerId];
  const buildings = getNationBuildings(playerId);

  // Buildings that could still be raised here (ignoring cost).
  const buildCosts: number[] = [];
  if (buildingSlotsUsed(province) < MAX_BUILDING_SLOTS) {
    if (!province.economy) buildCosts.push(buildings.economy.goldCost);
    if (!province.military) buildCosts.push(buildings.military.goldCost);
    if (province.fortLevel < MAX_FORT_LEVEL) buildCosts.push(buildings.fort.goldCost);
  }
  if (def.resource && !province.resourceBuilt) {
    buildCosts.push(RESOURCE_INFO[def.resource].goldCost);
  }
  if (buildCosts.some((cost) => nation.treasury >= cost)) {
    return { tone: "green", reason: null, placed, max, action: "build" };
  }

  // Roles that could still be recruited here (ignoring cost).
  const units = getNationUnits(playerId);
  const army = armyAt(state, provinceId);
  const militaryBonus = buildings.military.recruitBonus ?? 0;
  const recruitOptions = UNIT_ROLES.filter((role) => {
    if (!army) return true;
    const gained =
      RECRUIT_STRENGTH + (province.military && buildings.military.signatureRole === role ? militaryBonus : 0);
    return armyStrength(army) + gained <= MAX_ARMY_STRENGTH && armyMaxStrength(army) + gained <= MAX_ARMY_STRENGTH;
  });
  const affordableRecruit = recruitOptions.some(
    (role) => nation.treasury >= units[role].costGold && nation.manpower >= units[role].costManpower
  );
  if (affordableRecruit) {
    return { tone: "green", reason: null, placed, max, action: "recruit" };
  }

  // Red: explain what is blocking an order.
  const cheapestBuild = buildCosts.length > 0 ? Math.min(...buildCosts) : Number.POSITIVE_INFINITY;
  const cheapestRecruit =
    recruitOptions.length > 0 ? Math.min(...recruitOptions.map((role) => units[role].costGold)) : Number.POSITIVE_INFINITY;
  const cheapest = Math.min(cheapestBuild, cheapestRecruit);
  if (!Number.isFinite(cheapest)) {
    return { tone: "red", reason: "Nothing left to build", placed, max, action: null };
  }
  if (nation.treasury < cheapest) {
    return { tone: "red", reason: `Need ${cheapest} gold`, placed, max, action: null };
  }
  if (cheapestRecruit < cheapestBuild) {
    // Gold covers the cheapest option (a recruit), so manpower must be the blocker.
    const minManpower = Math.min(...recruitOptions.map((role) => units[role].costManpower));
    return { tone: "red", reason: `Need ${minManpower} manpower`, placed, max, action: null };
  }
  return { tone: "red", reason: "Nothing left to build", placed, max, action: null };
}

export function summarizeProvince(state: GameState, provinceId: string): ProvinceSummary {
  const def = provinceDef(provinceId);
  const province = state.provinces[provinceId];
  const army = armyAt(state, provinceId);
  const playerOwned = province.owner === state.playerNation;
  return {
    def,
    state: province,
    ownerName: nationName(province.owner),
    isPlayerOwned: playerOwned,
    garrison: getGarrison(state, provinceId),
    army,
    vp: def.vp,
    placements: buildingsPlaced(province),
    maxPlacements: provinceMaxPlacements(def),
    goldIncome: playerOwned ? provinceGoldIncome(state, provinceId) : 0,
    manpowerIncome: playerOwned ? provinceManpowerIncome(state, provinceId) : 0
  };
}

export function provincesOwnedByState(state: GameState, nationId: NationId): string[] {
  return Object.keys(state.provinces).filter((id) => state.provinces[id].owner === nationId);
}

export function ownedProvinceCount(state: GameState, nationId: NationId): number {
  let count = 0;
  for (const province of Object.values(state.provinces)) {
    if (province.owner === nationId) count += 1;
  }
  return count;
}

/** Provinces that touch at least one province owned by a different owner. */
export function isBorderProvince(state: GameState, provinceId: string): boolean {
  const owner = state.provinces[provinceId].owner;
  return provinceDef(provinceId).neighbors.some((neighborId) => state.provinces[neighborId].owner !== owner);
}

export function adjacentOwnedProvinces(state: GameState, provinceId: string, owner: OwnerId): string[] {
  return provinceDef(provinceId).neighbors.filter((neighborId) => state.provinces[neighborId].owner === owner);
}

/** True when a province of nation `a` directly borders a province of nation `b`. */
export function sharesBorder(state: GameState, a: NationId, b: NationId): boolean {
  for (const [id, province] of Object.entries(state.provinces)) {
    if (province.owner !== a) continue;
    for (const neighbor of provinceDef(id).neighbors) {
      if (state.provinces[neighbor].owner === b) return true;
    }
  }
  return false;
}

/** Provinces owned by `a` that directly border any province owned by `b`. */
export function borderProvinces(state: GameState, a: NationId, b: NationId | "neutral"): string[] {
  const result: string[] = [];
  for (const [id, province] of Object.entries(state.provinces)) {
    if (province.owner !== a) continue;
    if (provinceDef(id).neighbors.some((neighbor) => state.provinces[neighbor].owner === b)) {
      result.push(id);
    }
  }
  return result;
}

/** Provinces owned by `b` that directly border any province owned by `a`. */
export function targetBorderProvinces(state: GameState, a: NationId, b: NationId | "neutral"): string[] {
  const result: string[] = [];
  for (const [id, province] of Object.entries(state.provinces)) {
    if (province.owner !== b) continue;
    if (provinceDef(id).neighbors.some((neighbor) => state.provinces[neighbor].owner === a)) {
      result.push(id);
    }
  }
  return result;
}

// --- Economy & victory -------------------------------------------------------

/** Difficulty only adjusts AI income; the player always plays with neutral rules. */
export function incomeMultiplierFor(state: GameState, nationId: NationId): number {
  if (nationId === state.playerNation) return 1;
  return DIFFICULTY_INFO[state.difficulty].aiIncomeMultiplier;
}

export function computeFinance(state: GameState, nationId: NationId, treasuryBeforeOverride?: number): FinanceBreakdown {
  const nation = state.nations[nationId];
  const buildings = getNationBuildings(nationId);
  const ownedIds = provincesOwnedByState(state, nationId);

  let rawGold = 0;
  let rawManpower = 0;
  for (const id of ownedIds) {
    const def = PROVINCES[id];
    const province = state.provinces[id];
    rawGold += def.gold + (province.economy ? buildings.economy.goldPerTurn ?? 0 : 0) + resourceGoldIncome(def, province);
    rawManpower +=
      def.manpower +
      (province.military ? buildings.military.manpowerPerTurn ?? 0 : 0) +
      resourceManpowerIncome(def, province);
  }

  let tradePartners = 0;
  if (nation.alive) {
    for (const otherId of NATION_IDS) {
      if (otherId === nationId) continue;
      if (areTradePartners(state, nationId, otherId)) tradePartners += 1;
    }
  }

  const incomeMultiplier = incomeMultiplierFor(state, nationId);
  const baseTax = Math.round(rawGold * incomeMultiplier);
  const trade = Math.round(tradePartners * TRADE_INCOME_BASE * incomeMultiplier);
  const income = baseTax + trade;
  const upkeep = Math.ceil(totalArmyStrength(state, nationId) / UPKEEP_PER_STRENGTH);
  const treasuryBefore = treasuryBeforeOverride ?? nation.treasury;
  const manpowerGain = rawManpower;

  return {
    baseTax,
    trade,
    income,
    upkeep,
    net: income - upkeep,
    treasuryBefore,
    treasuryAfter: treasuryBefore + income - upkeep,
    manpowerGain
  };
}

export function getVictoryPoints(state: GameState, nationId: NationId): number {
  let vp = 0;
  for (const [id, province] of Object.entries(state.provinces)) {
    if (province.owner === nationId) vp += PROVINCES[id].vp;
  }
  return vp;
}

export function nationCapitalHeld(state: GameState, nationId: NationId): boolean {
  const capitalId = NATIONS[nationId].capitalProvinceId;
  return state.provinces[capitalId]?.owner === nationId;
}

export interface StandingRow {
  nationId: NationId;
  name: string;
  shortName: string;
  color: string;
  alive: boolean;
  isPlayer: boolean;
  vp: number;
  vpShare: number;
  provinces: number;
  armyStrength: number;
  treasury: number;
  capitalHeld: boolean;
}

export function standings(state: GameState): StandingRow[] {
  const rows: StandingRow[] = NATION_IDS.map((nationId) => {
    const nation = state.nations[nationId];
    const vp = getVictoryPoints(state, nationId);
    return {
      nationId,
      name: NATIONS[nationId].name,
      shortName: NATIONS[nationId].shortName,
      color: NATIONS[nationId].color,
      alive: nation.alive,
      isPlayer: nationId === state.playerNation,
      vp,
      vpShare: vp / VICTORY_VP_REQUIRED,
      provinces: ownedProvinceCount(state, nationId),
      armyStrength: totalArmyStrength(state, nationId),
      treasury: nation.treasury,
      capitalHeld: nationCapitalHeld(state, nationId)
    };
  });
  return rows.sort((a, b) => {
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    return b.vp - a.vp || b.armyStrength - a.armyStrength || a.shortName.localeCompare(b.shortName);
  });
}

export function ownerLabel(owner: OwnerId): string {
  return owner === "neutral" ? NEUTRAL_NAME : nationName(owner);
}

export function ownerShortName(owner: OwnerId): string {
  return owner === "neutral" ? NEUTRAL_NAME : nationShortName(owner);
}

export function ownerColor(owner: OwnerId): string {
  return owner === "neutral" ? "#b9aa8c" : nationColor(owner);
}

// --- Convenience formatting / descriptor helpers ------------------------------

export function nationDef(nationId: NationId): NationDefinition {
  return NATIONS[nationId];
}

export function provinceName(provinceId: string): string {
  return PROVINCES[provinceId]?.name ?? provinceId;
}

export function provinceOwner(state: GameState, provinceId: string): OwnerId {
  return state.provinces[provinceId]?.owner ?? "neutral";
}

export function provinceNeighbors(provinceId: string): ProvinceDefinition[] {
  return provinceDef(provinceId).neighbors.map((id) => PROVINCES[id]);
}

export const neighborsOfProvince = provinceNeighbors;

/** Rough combined military weight used by diplomacy and the AI's strategic layer. */
export function militaryPower(state: GameState, nationId: NationId): number {
  let power = totalArmyStrength(state, nationId);
  for (const [id, province] of Object.entries(state.provinces)) {
    if (province.owner === nationId) {
      power += getGarrison(state, id) * 0.6;
      power += province.fortLevel * 1.5;
    }
  }
  return power;
}

export function maxBuildingSlots(): number {
  return MAX_BUILDING_SLOTS;
}
