import { MAX_ARMY_STRENGTH } from "../constants";
import { NATIONS } from "../data/nations";
import { BASELINE_COMPOSITION, effectiveAttackPower, effectiveDefensePower } from "../data/units";
import { provinceDef } from "../data/world";
import { applyAttack, applyMoveArmy } from "../engine/actions";
import {
  armiesOf,
  armyAt,
  armyStrength,
  getGarrisonUnits,
  isAtWar,
  targetBorderProvinces,
  territoryDefenseMultiplier
} from "../engine/selectors";
import type { Army, GameState, NationId } from "../types";
import {
  type AiContext,
  bestAttackForArmy,
  defensePowerAt,
  distanceFieldToTargets,
  enemiesOf,
  isProvinceThreatened,
  threatAgainstProvince
} from "./evaluate";

export interface AiMilitaryOptions {
  skipTargets: NationId[];
}

/** True when any foreign army stands next to our capital, so its field army must stay home. */
function foreignArmyAdjacentToCapital(state: GameState, nationId: NationId): boolean {
  const capitalId = NATIONS[nationId].capitalProvinceId;
  if (state.provinces[capitalId].owner !== nationId) return false;
  return provinceDef(capitalId).neighbors.some((neighborId) => {
    const foreignArmy = armyAt(state, neighborId);
    return foreignArmy !== null && foreignArmy.nationId !== nationId;
  });
}

function adjacentEnemyArmyExists(state: GameState, provinceId: string, nationId: NationId): boolean {
  return provinceDef(provinceId).neighbors.some((neighborId) => {
    const neighbor = state.provinces[neighborId];
    if (neighbor.owner === "neutral" || neighbor.owner === nationId) return false;
    return isAtWar(state, nationId, neighbor.owner) && armyAt(state, neighborId) !== null;
  });
}

/**
 * True when marching the field army out would likely lose its current province.
 * Capitals are held to a stricter standard than ordinary provinces.
 */
function isPinnedAtHome(state: GameState, army: Army): boolean {
  const me = army.nationId;
  const originId = army.provinceId;
  const originDef = provinceDef(originId);
  const garrisonUnits = getGarrisonUnits(state, originId);
  let threat = 0;
  for (const neighborId of originDef.neighbors) {
    const neighbor = state.provinces[neighborId];
    if (neighbor.owner === "neutral" || neighbor.owner === me) continue;
    if (!isAtWar(state, me, neighbor.owner)) continue;
    const enemyArmy = armyAt(state, neighborId);
    if (enemyArmy) {
      threat += effectiveAttackPower(neighbor.owner, enemyArmy.units, garrisonUnits) * territoryDefenseMultiplier(state, originId);
    }
  }
  if (threat <= 0) return false;
  const remainingDefense =
    effectiveDefensePower(me, garrisonUnits, BASELINE_COMPOSITION) * territoryDefenseMultiplier(state, originId);
  const isCapital = originDef.capitalOf === me;
  return threat > remainingDefense * (isCapital ? 0.65 : 0.95);
}

/** Own provinces that are in danger this turn: [capital first, then weakest defence ratio]. */
function findCriticalDefenseProvinces(state: GameState, nationId: NationId, enemies: NationId[]): string[] {
  if (enemies.length === 0) return [];
  const rows: Array<{ id: string; ratio: number; capital: boolean }> = [];
  for (const [id, province] of Object.entries(state.provinces)) {
    if (province.owner !== nationId) continue;
    const def = provinceDef(id);
    const threat = threatAgainstProvince(state, id, nationId, { includePotential: false });
    if (threat <= 0) continue;
    const defense = defensePowerAt(state, id, nationId);
    if (defense < threat * 1.15) {
      rows.push({ id, ratio: defense / threat, capital: def.capitalOf === nationId });
    }
  }
  rows.sort((a, b) => Number(b.capital) - Number(a.capital) || a.ratio - b.ratio);
  return rows.slice(0, 2).map((row) => row.id);
}

/** BFS distance through own provinces from any friendly province to the target own provinces. */
function defenseDistanceField(state: GameState, nationId: NationId, targetProvinceIds: string[]): Record<string, number> {
  const distance: Record<string, number> = {};
  const queue: string[] = [];
  for (const id of targetProvinceIds) {
    if (state.provinces[id]?.owner === nationId) {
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

/**
 * Chooses the next own province to step into along a distance field.
 * Prefers empty provinces, then the weaker garrison (to reinforce the most exposed spot).
 */
function chooseAdvanceDestination(state: GameState, army: Army, field: Record<string, number>): string | null {
  const me = army.nationId;
  const currentDistance = field[army.provinceId];
  if (currentDistance === undefined || currentDistance <= 0) return null;
  const candidates = provinceDef(army.provinceId).neighbors.filter((neighborId) => {
    if (state.provinces[neighborId].owner !== me) return false;
    if (field[neighborId] === undefined || field[neighborId] >= currentDistance) return false;
    // Never waste strength by merging into a stack that cannot absorb the whole army.
    const occupant = armyAt(state, neighborId);
    if (occupant && occupant.nationId === me && armyStrength(occupant) + armyStrength(army) > MAX_ARMY_STRENGTH) return false;
    return true;
  });
  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const aOccupied = armyAt(state, a) !== null ? 1 : 0;
    const bOccupied = armyAt(state, b) !== null ? 1 : 0;
    return (
      (field[a] ?? 99) - (field[b] ?? 99) ||
      aOccupied - bOccupied ||
      defensePowerAt(state, a, me) - defensePowerAt(state, b, me)
    );
  });
  return candidates[0] ?? null;
}

/** Attempts exactly one action (attack or move) with the given army. Returns true if something happened. */
function actWithArmy(state: GameState, ctx: AiContext, army: Army, options: AiMilitaryOptions): boolean {
  const me = ctx.nationId;
  // The capital's field army stays home while any foreign army is next to the capital.
  if (provinceDef(army.provinceId).capitalOf === me && foreignArmyAdjacentToCapital(state, me)) return false;
  const adjacent = provinceDef(army.provinceId).neighbors;
  const enemies = enemiesOf(state, me).filter((enemy) => !options.skipTargets.includes(enemy));
  const memory = state.aiMemory[me];
  const mainEnemy =
    memory.warTarget && enemies.includes(memory.warTarget) ? memory.warTarget : (enemies[0] ?? null);

  // 1. Attack an adjacent enemy if the forecast is favourable.
  const adjacentEnemyTargets = adjacent.filter((id) => {
    const owner = state.provinces[id].owner;
    return owner !== "neutral" && enemies.includes(owner);
  });
  if (!army.attackedThisTurn && adjacentEnemyTargets.length > 0) {
    const bestEnemyAttack = bestAttackForArmy(state, ctx, army, adjacentEnemyTargets);
    if (bestEnemyAttack) {
      const result = applyAttack(state, me, army.id, bestEnemyAttack.targetId);
      if (result.ok) return true;
    }
  }

  // 2. Neutral expansion: always at peace; during war only from quiet provinces.
  const adjacentNeutralTargets = adjacent.filter((id) => state.provinces[id].owner === "neutral");
  if (!army.attackedThisTurn && adjacentNeutralTargets.length > 0) {
    const bestNeutralAttack = bestAttackForArmy(state, ctx, army, adjacentNeutralTargets);
    if (bestNeutralAttack) {
      const safeDuringWar =
        !mainEnemy || (!isPinnedAtHome(state, army) && !adjacentEnemyArmyExists(state, army.provinceId, me));
      if (safeDuringWar && (!mainEnemy || bestNeutralAttack.valueScore >= 8)) {
        const result = applyAttack(state, me, army.id, bestNeutralAttack.targetId);
        if (result.ok) return true;
      }
    }
  }

  // 3. Hold threatened ground. An army whose province would fall without it stays put.
  if (isPinnedAtHome(state, army)) return false;

  // 4. Reinforce the most critical threatened province (capital first).
  if (enemies.length > 0) {
    const critical = findCriticalDefenseProvinces(state, me, enemies);
    if (critical.length > 0) {
      const defenseField = defenseDistanceField(state, me, critical);
      const currentDistance = defenseField[army.provinceId];
      if (currentDistance !== undefined && currentDistance > 0) {
        const destination = chooseAdvanceDestination(state, army, defenseField);
        if (destination) {
          const result = applyMoveArmy(state, me, army.id, destination);
          if (result.ok) return true;
        }
      }
    }
  }

  // 5. March toward the front.
  let field: Record<string, number> = {};
  if (mainEnemy) {
    const enemyProvinceIds = new Set(
      Object.keys(state.provinces).filter((id) => enemies.includes(state.provinces[id].owner as NationId))
    );
    field = distanceFieldToTargets(state, me, enemyProvinceIds);
  } else {
    const neutralIds = new Set(Object.keys(state.provinces).filter((id) => state.provinces[id].owner === "neutral"));
    if (neutralIds.size > 0) {
      const neutralField = distanceFieldToTargets(state, me, neutralIds);
      if (Object.keys(neutralField).length > 0) field = neutralField;
    }
    if (Object.keys(field).length === 0 && memory.futureTarget && state.nations[memory.futureTarget].alive) {
      const borderTargets = new Set(targetBorderProvinces(state, me, memory.futureTarget));
      field = distanceFieldToTargets(state, me, borderTargets);
    }
  }

  const myDistance = field[army.provinceId];
  if (myDistance === undefined || myDistance === 0) return false;
  const destination = chooseAdvanceDestination(state, army, field);
  if (!destination) return false;
  const result = applyMoveArmy(state, me, army.id, destination);
  return result.ok;
}

function armyPriority(state: GameState, army: Army, enemies: NationId[]): number {
  const adjacent = provinceDef(army.provinceId).neighbors;
  let score = armyStrength(army);
  const touchesEnemy = adjacent.some((id) => {
    const owner = state.provinces[id].owner;
    return owner !== "neutral" && enemies.includes(owner);
  });
  const touchesNeutral = adjacent.some((id) => state.provinces[id].owner === "neutral");
  if (touchesEnemy) score += 400;
  else if (touchesNeutral) score += 150;
  if (isProvinceThreatened(state, army.provinceId, army.nationId)) score += 80;
  return score;
}

export function runAiMilitary(state: GameState, ctx: AiContext, options: AiMilitaryOptions): void {
  const me = ctx.nationId;
  const skip = options.skipTargets;
  const maxPasses = 6;

  for (let pass = 0; pass < maxPasses; pass += 1) {
    if (state.status !== "playing" || !state.nations[me].alive) return;
    const enemies = enemiesOf(state, me).filter((enemy) => !skip.includes(enemy));
    const ready = armiesOf(state, me)
      .filter((army) => army.movesLeft > 0)
      .sort((a, b) => armyPriority(state, b, enemies) - armyPriority(state, a, enemies));
    if (ready.length === 0) break;

    let actedAny = false;
    for (const snapshot of ready) {
      if (state.status !== "playing" || !state.nations[me].alive) return;
      const army = state.armies[snapshot.id];
      if (!army || army.movesLeft <= 0) continue;
      const movesBefore = army.movesLeft;
      const provinceBefore = army.provinceId;
      actWithArmy(state, ctx, army, { skipTargets: skip });
      const after = state.armies[snapshot.id];
      if (!after || after.movesLeft < movesBefore || after.provinceId !== provinceBefore) {
        actedAny = true;
      }
    }
    if (!actedAny) break;
  }
}
