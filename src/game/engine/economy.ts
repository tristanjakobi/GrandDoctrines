import { getNationBuildings } from "../data/buildings";
import { addUnits, splitUnitsProportionally, totalUnits, unitCounts } from "../data/units";
import type { FinanceBreakdown, GameState, NationId } from "../types";
import { armiesOf, areTradePartners, computeFinance } from "./selectors";

/** Adds income, pays upkeep, and adds manpower for one nation. Mutates the state. */
export function applyEconomyTick(state: GameState, nationId: NationId): FinanceBreakdown {
  const nation = state.nations[nationId];
  const finance = computeFinance(state, nationId);
  if (!nation.alive) {
    return { ...finance, income: 0, baseTax: 0, trade: 0, upkeep: 0, net: 0, treasuryAfter: nation.treasury, manpowerGain: 0 };
  }
  nation.treasury += finance.income - finance.upkeep;
  nation.manpower += finance.manpowerGain;
  finance.treasuryAfter = nation.treasury;
  return finance;
}

/**
 * Heals armies stationed at home and refreshes their action points.
 * Base reinforcement is 1 strength per turn, +1 if the province has its owner's military building.
 * Healing is spread across roles toward each army's maximum composition.
 */
export function reinforceAndResetArmies(state: GameState, nationId: NationId): void {
  const militaryBuilding = getNationBuildings(nationId).military;
  for (const army of armiesOf(state, nationId)) {
    army.movesLeft = 1;
    army.attackedThisTurn = false;
    const province = state.provinces[army.provinceId];
    if (province.owner !== nationId) continue;

    const deficits = unitCounts({
      infantry: Math.max(0, army.maxUnits.infantry - army.units.infantry),
      cavalry: Math.max(0, army.maxUnits.cavalry - army.units.cavalry),
      ranged: Math.max(0, army.maxUnits.ranged - army.units.ranged)
    });
    const totalMissing = totalUnits(deficits);
    if (totalMissing <= 0) continue;

    const healAmount = 1 + (province.military ? militaryBuilding.reinforceBonus ?? 0 : 0);
    const healed = splitUnitsProportionally(deficits, Math.min(healAmount, totalMissing));
    army.units = addUnits(army.units, healed);
  }
}

export function resetProvinceOrders(state: GameState, nationId: NationId): void {
  for (const province of Object.values(state.provinces)) {
    if (province.owner === nationId) {
      province.orderedThisTurn = false;
      province.capturedThisTurn = false;
    }
  }
}

/** Slow diplomatic cooling/heating each round. */
export function applyRelationDrift(state: GameState): void {
  for (const relation of Object.values(state.relations)) {
    if (!state.nations[relation.a].alive || !state.nations[relation.b].alive) continue;
    if (relation.atWar) {
      relation.relations = Math.max(-100, relation.relations - 1);
      continue;
    }
    let delta = 0;
    if (relation.relations < 0) delta += 1;
    else if (relation.relations > 0) delta -= 1;
    if (areTradePartners(state, relation.a, relation.b) && relation.relations < 60) delta += 1;
    relation.relations = Math.max(-100, Math.min(100, relation.relations + delta));
  }
}
