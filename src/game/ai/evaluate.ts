import { DIFFICULTY_INFO, TERRAIN_INFO } from "../constants";
import { NATIONS } from "../data/nations";
import {
  BASELINE_COMPOSITION,
  effectiveAttackPower,
  effectiveDefensePower,
  totalUnits
} from "../data/units";
import { PROVINCES, provinceDef } from "../data/world";
import { forecastAttack } from "../engine/combat";
import {
  armyAt,
  armyStrength,
  attackBlockReason,
  defendingUnitsAt,
  getGarrisonUnits,
  isAtWar,
  territoryDefenseMultiplier,
  totalArmyStrength
} from "../engine/selectors";
import type {
  Army,
  AttackForecast,
  GameState,
  NationId,
  OwnerId,
  ProvinceDefinition
} from "../types";

export interface AiContext {
  nationId: NationId;
  aggression: number;
  caution: number;
  economy: number;
  diplomacy: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function makeAiContext(state: GameState, nationId: NationId): AiContext {
  const personality = NATIONS[nationId].personality;
  const difficulty = DIFFICULTY_INFO[state.difficulty];
  return {
    nationId,
    aggression: clamp(personality.aggression + difficulty.aiAggressionShift, 0, 1),
    caution: personality.caution,
    economy: personality.economy,
    diplomacy: personality.diplomacy
  };
}

/** Nations currently at war with `nationId` (alive only). */
export function enemiesOf(state: GameState, nationId: NationId): NationId[] {
  const enemies: NationId[] = [];
  for (const relation of Object.values(state.relations)) {
    if (!relation.atWar) continue;
    if (relation.a === nationId && state.nations[relation.b].alive) enemies.push(relation.b);
    if (relation.b === nationId && state.nations[relation.a].alive) enemies.push(relation.a);
  }
  return enemies;
}

export function countWars(state: GameState, nationId: NationId): number {
  return enemiesOf(state, nationId).length;
}

/** Win probability an AI requires before committing to an attack. */
export function attackThreshold(
  state: GameState,
  ctx: AiContext,
  targetProvinceId: string,
  targetOwner: OwnerId,
  options: { allowWar?: boolean } = {}
): number {
  const targetDef = PROVINCES[targetProvinceId];
  let threshold = 0.6 + ctx.caution * 0.08 - ctx.aggression * 0.04;
  let floor = 0.53;
  let isDecisiveTarget = false;

  if (targetOwner === "neutral") {
    threshold -= 0.02;
  } else {
    const ownerWars = countWars(state, targetOwner);
    if (ownerWars > (isAtWar(state, ctx.nationId, targetOwner) ? 1 : 0)) threshold -= 0.025;
    if (!options.allowWar && isAtWar(state, ctx.nationId, targetOwner) && countWars(state, ctx.nationId) > 1) {
      // Avoid getting bogged down on secondary fronts.
      threshold += 0.03;
    }

    const isLastStand =
      state.provinces[targetProvinceId].owner === targetOwner && countOwnedProvinces(state, targetOwner) === 1;
    isDecisiveTarget = targetDef.capitalOf === targetOwner || isLastStand;
    if (isDecisiveTarget) {
      threshold -= isLastStand ? 0.03 : 0.055;
    }
  }

  // Wave assaults: when two or more of our armies can hit the same province this turn, a bloody
  // first wave is worthwhile because the second wave exploits the damage. This is how fortified
  // border provinces and capitals are broken without throwing single armies to their deaths.
  const defenders = totalUnits(defendingUnitsAt(state, targetProvinceId));
  let waveCount = 0;
  let waveStrength = 0;
  for (const neighborId of targetDef.neighbors) {
    const neighborArmy = armyAt(state, neighborId);
    if (neighborArmy && neighborArmy.nationId === ctx.nationId && neighborArmy.movesLeft > 0) {
      waveCount += 1;
      waveStrength += armyStrength(neighborArmy);
    }
  }
  if (waveCount >= 2 && defenders > 0) {
    if (isDecisiveTarget && waveStrength >= defenders * 1.35) {
      threshold -= 0.24;
      floor = 0.3;
    } else if (!isDecisiveTarget && targetOwner !== "neutral" && waveStrength >= defenders * 1.35) {
      threshold -= 0.18;
      floor = 0.36;
    }
  }
  return clamp(threshold, floor, 0.9);
}

function countOwnedProvinces(state: GameState, owner: OwnerId): number {
  if (owner === "neutral") return 0;
  let count = 0;
  for (const province of Object.values(state.provinces)) {
    if (province.owner === owner) count += 1;
  }
  return count;
}

/** Strategic worth of a province to an attacker. */
export function provinceValue(state: GameState, provinceId: string, perspective: NationId): number {
  const def = PROVINCES[provinceId];
  const ps = state.provinces[provinceId];
  let value = def.vp * 6 + def.gold * 1.4 + (ps.economy ? 8 : 0) + (ps.military ? 4 : 0) + ps.fortLevel * 4;
  // Special resources are worth fighting for even after the old owner's building is gone.
  if (def.resource === "gold") value += 14;
  else if (def.resource === "manpower") value += 10;
  if (def.capitalOf !== null && def.capitalOf === ps.owner && def.capitalOf !== perspective) {
    value += 20;
  }
  return value;
}

/**
 * Baseline defensive power of a province: (field army + garrison) with their real unit stats
 * and counters, evaluated against a balanced attacker mix and multiplied by terrain and forts.
 * Used for threat comparisons and AI decisions.
 */
export function defensePowerAt(state: GameState, provinceId: string, nationId: NationId): number {
  const ps = state.provinces[provinceId];
  if (ps.owner !== nationId) return 0;
  const defenderUnits = defendingUnitsAt(state, provinceId);
  const raw = effectiveDefensePower(nationId, defenderUnits, BASELINE_COMPOSITION);
  return raw * territoryDefenseMultiplier(state, provinceId);
}

/** Offensive power that enemies (or potential enemies) can bring against a province next turn. */
export function threatAgainstProvince(
  state: GameState,
  provinceId: string,
  nationId: NationId,
  options: { includePotential?: boolean; includeNeutral?: boolean } = {}
): number {
  const def = provinceDef(provinceId);
  const defenderUnits = defendingUnitsAt(state, provinceId);
  const defenseScale = territoryDefenseMultiplier(state, provinceId);
  let threat = 0;
  for (const neighborId of def.neighbors) {
    const neighbor = state.provinces[neighborId];
    if (neighbor.owner === nationId) continue;
    const army = armyAt(state, neighborId);
    if (!army) continue;
    if (neighbor.owner === "neutral") {
      if (options.includeNeutral) threat += neighbor.militia * defenseScale;
      continue;
    }
    const attackPower = effectiveAttackPower(neighbor.owner, army.units, defenderUnits) * defenseScale;
    if (isAtWar(state, nationId, neighbor.owner)) {
      threat += attackPower;
    } else if (options.includePotential) {
      threat += attackPower * 0.35;
    }
  }
  return threat;
}

export function isProvinceThreatened(
  state: GameState,
  provinceId: string,
  nationId: NationId,
  options: { includePotential?: boolean } = {}
): boolean {
  const threat = threatAgainstProvince(state, provinceId, nationId, options);
  if (threat <= 0) return false;
  return defensePowerAt(state, provinceId, nationId) < threat * 0.95;
}

/**
 * Penalty for vacating the army's current province. Capturing the target removes that
 * target's own threat from the origin's neighbourhood, so it is excluded here.
 */
export function originExposurePenalty(
  state: GameState,
  army: { provinceId: string; nationId: NationId },
  targetProvinceId: string
): number {
  const originId = army.provinceId;
  const originDef = provinceDef(originId);
  const nationId = army.nationId;
  const garrisonUnits = getGarrisonUnits(state, originId);
  let threat = 0;
  for (const neighborId of originDef.neighbors) {
    if (neighborId === targetProvinceId) continue;
    const neighbor = state.provinces[neighborId];
    if (neighbor.owner === "neutral" || neighbor.owner === nationId) continue;
    if (!isAtWar(state, nationId, neighbor.owner)) continue;
    const enemyArmy = armyAt(state, neighborId);
    if (enemyArmy) threat += effectiveAttackPower(neighbor.owner, enemyArmy.units, garrisonUnits);
  }
  if (threat <= 0) return 0;
  const remainingDefense =
    effectiveDefensePower(nationId, garrisonUnits, BASELINE_COMPOSITION) * territoryDefenseMultiplier(state, originId);
  const isCapital = originDef.capitalOf === nationId;
  if (threat <= remainingDefense * 0.8) return 0;
  if (threat <= remainingDefense * 1.25) {
    return 8 + originDef.vp * 2 + (isCapital ? 22 : 0);
  }
  return 16 + originDef.vp * 3 + (isCapital ? 48 : 0);
}

export interface AttackEvaluation {
  targetId: string;
  forecast: AttackForecast;
  threshold: number;
  targetValue: number;
  exposurePenalty: number;
  valueScore: number;
  acceptable: boolean;
}

interface EvaluateAttackOptions {
  /** Evaluate attacking a nation we are at peace with (for war planning). */
  allowWar?: boolean;
}

export function evaluateAttack(
  state: GameState,
  ctx: AiContext,
  army: Army,
  targetProvinceId: string,
  options: EvaluateAttackOptions = {}
): AttackEvaluation | null {
  const nationId = ctx.nationId;
  const targetState = state.provinces[targetProvinceId];
  if (!targetState || targetState.owner === nationId) return null;
  const targetDef = provinceDef(targetProvinceId);
  const originDef = provinceDef(army.provinceId);
  if (!originDef.neighbors.includes(targetProvinceId)) return null;

  const targetOwner = targetState.owner;
  if (targetOwner !== "neutral") {
    if (!state.nations[targetOwner].alive) return null;
    if (!isAtWar(state, nationId, targetOwner) && !options.allowWar) return null;
  }
  const blocked = attackBlockReason(state, nationId, targetProvinceId);
  if (blocked) return null;

  const forecast = forecastAttack(state, army, targetProvinceId);
  if (forecast.blockedReason) return null;
  const threshold = attackThreshold(state, ctx, targetProvinceId, targetOwner, { allowWar: options.allowWar });
  const targetValue = provinceValue(state, targetProvinceId, nationId);
  let exposurePenalty = originExposurePenalty(state, army, targetProvinceId);
  if (targetOwner !== "neutral" && targetDef.capitalOf === targetOwner) {
    // Decapitating an enemy capital is worth accepting more risk at home.
    exposurePenalty *= 0.35;
  }
  if (targetDef.capitalOf === nationId) exposurePenalty *= 1.5;

  const valueScore =
    targetValue +
    (forecast.winProbability - threshold) * 55 -
    forecast.expectedAttackerLoss * (0.9 + ctx.caution * 0.9) -
    exposurePenalty;

  const acceptable =
    forecast.winProbability >= threshold && forecast.winProbability >= 0.56 && valueScore > 0;

  return {
    targetId: targetProvinceId,
    forecast,
    threshold,
    targetValue,
    exposurePenalty,
    valueScore,
    acceptable
  };
}

/** Best acceptable attack for an army among a set of candidate target provinces. */
export function bestAttackForArmy(
  state: GameState,
  ctx: AiContext,
  army: Army,
  targetIds: string[],
  options: EvaluateAttackOptions = {}
): AttackEvaluation | null {
  let best: AttackEvaluation | null = null;
  for (const targetId of targetIds) {
    const evaluation = evaluateAttack(state, ctx, army, targetId, options);
    if (!evaluation || !evaluation.acceptable) continue;
    if (!best || evaluation.valueScore > best.valueScore) best = evaluation;
  }
  return best;
}

/**
 * BFS distance (in own-province steps) from every friendly province to a province
 * that borders one of the target provinces. Frontier provinces have distance 0.
 */
export function distanceFieldToTargets(
  state: GameState,
  nationId: NationId,
  targetIds: Set<string>
): Record<string, number> {
  const distance: Record<string, number> = {};
  const queue: string[] = [];
  for (const [id, province] of Object.entries(state.provinces)) {
    if (province.owner !== nationId) continue;
    const touches = provinceDef(id).neighbors.some((neighborId) => targetIds.has(neighborId));
    if (touches) {
      distance[id] = 0;
      queue.push(id);
    }
  }
  let head = 0;
  while (head < queue.length) {
    const current = queue[head];
    head += 1;
    for (const neighborId of provinceDef(current).neighbors) {
      if (state.provinces[neighborId].owner !== nationId) continue;
      if (distance[neighborId] !== undefined) continue;
      distance[neighborId] = distance[current] + 1;
      queue.push(neighborId);
    }
  }
  return distance;
}

export function isBorder(def: ProvinceDefinition, state: GameState): boolean {
  const owner = state.provinces[def.id].owner;
  return def.neighbors.some((neighborId) => state.provinces[neighborId].owner !== owner);
}

// Re-exported for AI modules that still reason about raw field strength.
export { totalArmyStrength };
export const TERRAIN_DEFENSE = TERRAIN_INFO;
