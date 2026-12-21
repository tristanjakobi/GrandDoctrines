import { getNationBuildings } from "../data/buildings";
import { COUNTER_MATRIX, getUnitDefinition, totalUnits, UNIT_ROLES } from "../data/units";
import { provinceDef } from "../data/world";
import { armyAt, isAtWar } from "../engine/selectors";
import type { GameState, NationId, UnitRole } from "../types";
import type { AiContext } from "./evaluate";

/**
 * Picks the unit role an AI should recruit in a province.
 *
 * It estimates the enemy mix from bordering armies (real wars weigh much more than
 * potential threats), blends that with a balanced baseline so it never over-specialises,
 * then scores each role on:
 *  - expected counter multiplier against that mix,
 *  - unit stats and cost efficiency,
 *  - local/national diversity (avoids mono-unit armies),
 *  - synergy with the nation's military building (signature unit +1 strength).
 */
export function chooseAiRecruitRole(state: GameState, ctx: AiContext, provinceId: string): UnitRole {
  const me = ctx.nationId;
  const def = provinceDef(provinceId);
  const province = state.provinces[provinceId];

  const observed = { infantry: 0, cavalry: 0, ranged: 0 };
  for (const neighborId of def.neighbors) {
    const neighborProvince = state.provinces[neighborId];
    const owner = neighborProvince.owner;
    if (owner === me) continue;
    if (owner === "neutral") {
      // Neutral militias fight as infantry; they are a common early target.
      observed.infantry += neighborProvince.militia * 0.65;
      continue;
    }
    const atWar = isAtWar(state, me, owner);
    const weight = atWar ? 1 : 0.35;
    const neighborArmy = armyAt(state, neighborId);
    if (neighborArmy) {
      observed.infantry += neighborArmy.units.infantry * weight;
      observed.cavalry += neighborArmy.units.cavalry * weight;
      observed.ranged += neighborArmy.units.ranged * weight;
    }
    if (atWar) {
      // Garrisons add a little defending infantry weight.
      observed.infantry += weight;
    }
  }

  const observedTotal = observed.infantry + observed.cavalry + observed.ranged;
  const baseline = { infantry: 0.4, cavalry: 0.3, ranged: 0.3 };
  const weights =
    observedTotal > 0
      ? {
          infantry: (observed.infantry / observedTotal) * 0.68 + baseline.infantry * 0.32,
          cavalry: (observed.cavalry / observedTotal) * 0.68 + baseline.cavalry * 0.32,
          ranged: (observed.ranged / observedTotal) * 0.68 + baseline.ranged * 0.32
        }
      : baseline;

  const localArmy = armyAt(state, provinceId);
  const localTotal = localArmy ? totalUnits(localArmy.units) : 0;

  const nationalTotals = { infantry: 0, cavalry: 0, ranged: 0 };
  for (const army of Object.values(state.armies)) {
    if (army.nationId !== me) continue;
    nationalTotals.infantry += army.units.infantry;
    nationalTotals.cavalry += army.units.cavalry;
    nationalTotals.ranged += army.units.ranged;
  }
  const nationalTotal = Math.max(1, nationalTotals.infantry + nationalTotals.cavalry + nationalTotals.ranged);
  const militaryBuilding = getNationBuildings(me).military;

  let bestRole: UnitRole = "infantry";
  let bestScore = -Infinity;

  for (const role of UNIT_ROLES) {
    const unit = getUnitDefinition(me, role);
    const counterScore =
      weights.infantry * COUNTER_MATRIX[role].infantry +
      weights.cavalry * COUNTER_MATRIX[role].cavalry +
      weights.ranged * COUNTER_MATRIX[role].ranged;
    const statScore = (unit.attack + unit.defense) / 2;
    const costEfficiency = Math.pow(22 / unit.costGold, 0.35);

    let balance = 1;
    const localShare = localTotal > 0 && localArmy ? localArmy.units[role] / localTotal : 0;
    if (localTotal > 0) {
      if (localShare > 0.5) balance *= 0.76;
      else if (localShare > 0.36) balance *= 0.9;
      else if (localShare < 0.14) balance *= 1.12;
    }
    const nationalShare = nationalTotals[role] / nationalTotal;
    if (nationalShare > 0.46) balance *= 0.88;
    else if (nationalShare < 0.2) balance *= 1.07;

    let buildingBonus = 1;
    if (province.military && militaryBuilding.signatureRole === role) buildingBonus *= 1.16;
    else if (militaryBuilding.signatureRole === role && ctx.economy >= 0.5) buildingBonus *= 1.04;

    const score = statScore * counterScore * costEfficiency * balance * buildingBonus;
    if (score > bestScore) {
      bestScore = score;
      bestRole = role;
    }
  }
  return bestRole;
}

export function nationArmyComposition(state: GameState, nationId: NationId): { infantry: number; cavalry: number; ranged: number } {
  const totals = { infantry: 0, cavalry: 0, ranged: 0 };
  for (const army of Object.values(state.armies)) {
    if (army.nationId !== nationId) continue;
    totals.infantry += army.units.infantry;
    totals.cavalry += army.units.cavalry;
    totals.ranged += army.units.ranged;
  }
  return totals;
}
