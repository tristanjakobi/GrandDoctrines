import { FORECAST_SAMPLES, TERRAIN_INFO } from "../constants";
import { getFortDefensePerLevel } from "../data/buildings";
import {
  addUnits,
  cloneUnits,
  effectiveAttackPower,
  effectiveDefensePower,
  emptyUnits,
  totalUnits,
  UNIT_ROLES
} from "../data/units";
import { provinceDef } from "../data/world";
import type { Army, AttackForecast, GameState, OwnerId, UnitCounts } from "../types";
import { createRng, hashSeed, nextRandom } from "./rng";
import {
  armyAt,
  attackBlockReason,
  getGarrison,
  getGarrisonUnits,
  ownerLabel,
  ownerShortName,
  warTargetForAttack
} from "./selectors";

export interface BattleOutcome {
  /** True when the attacker breaks the defenders and takes the province. */
  attackerWon: boolean;
  /** Surviving strength points (total across all roles). */
  attackerLeft: number;
  defenderArmyLeft: number;
  defenderGarrisonLeft: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * One battle, resolved as a single clash of effective power with fortune on both sides.
 *
 *   attackerPower = sum of attacker role points × unit attack × counter multipliers
 *   defenderPower = sum of defender role points × unit defense × counter multipliers × terrain/fort
 *   battle score  = effective power × luck (0.72 … 1.28)
 *
 * The higher score wins. A narrow edge gives a narrow chance; a 20% power edge
 * wins roughly three battles in four. Winners still pay in blood, so conquest is costly.
 */
export function simulateBattle(
  attackerStrength: number,
  attackerPower: number,
  defenderArmyStrength: number,
  defenderGarrison: number,
  defenderPower: number,
  rng: () => number
): BattleOutcome {
  const totalDefenders = defenderArmyStrength + defenderGarrison;
  if (totalDefenders <= 0) {
    return { attackerWon: attackerStrength > 0, attackerLeft: attackerStrength, defenderArmyLeft: 0, defenderGarrisonLeft: 0 };
  }

  const attackerScore = attackerPower * (0.72 + rng() * 0.56);
  const defenderScore = defenderPower * (0.72 + rng() * 0.56);

  if (attackerScore > defenderScore) {
    // Attacker breaks the defence. A close-run battle costs far more than a blowout.
    const ratio = attackerScore / defenderScore;
    const lossFraction = clamp(0.16 + 0.34 / ratio, 0.15, 0.72) * (0.85 + rng() * 0.3);
    const attackerLeft = Math.max(1, Math.min(attackerStrength, Math.round(attackerStrength * (1 - lossFraction))));
    return { attackerWon: true, attackerLeft, defenderArmyLeft: 0, defenderGarrisonLeft: 0 };
  }

  // Attack repulsed. Both sides take losses, and the defender always keeps at least one strength.
  const ratio = defenderScore / attackerScore;
  const attackerLossFraction = clamp(0.48 + 0.3 / ratio, 0.4, 0.86) * (0.88 + rng() * 0.24);
  // A repelled attack always costs at least one strength.
  const attackerLeft = Math.max(0, Math.min(attackerStrength - 1, Math.round(attackerStrength * (1 - attackerLossFraction))));
  const defenderLossFraction = clamp(0.14 + 0.3 / ratio, 0.15, 0.65) * (0.85 + rng() * 0.3);
  const defenderLoss = Math.min(totalDefenders - 1, Math.round(totalDefenders * defenderLossFraction));
  const armyLoss = Math.min(defenderArmyStrength, defenderLoss);
  return {
    attackerWon: false,
    attackerLeft,
    defenderArmyLeft: defenderArmyStrength - armyLoss,
    defenderGarrisonLeft: Math.max(0, defenderGarrison - (defenderLoss - armyLoss))
  };
}

function defenseMultiplier(state: GameState, targetProvinceId: string, owner: OwnerId): number {
  const def = provinceDef(targetProvinceId);
  const province = state.provinces[targetProvinceId];
  return 1 + TERRAIN_INFO[def.terrain].defenseBonus + province.fortLevel * getFortDefensePerLevel(owner);
}

export function forecastAttack(state: GameState, attacker: Army, targetProvinceId: string): AttackForecast {
  const targetDef = provinceDef(targetProvinceId);
  const targetState = state.provinces[targetProvinceId];
  const attackerDef = provinceDef(attacker.provinceId);
  const attackerNation = attacker.nationId;
  const defenderArmy = armyAt(state, targetProvinceId);
  const defenderGarrison = getGarrison(state, targetProvinceId);
  const defenderArmyStrength = defenderArmy ? totalUnits(defenderArmy.units) : 0;

  const attackerUnits = cloneUnits(attacker.units);
  const defenderUnits = addUnits(defenderArmy?.units ?? emptyUnits(), getGarrisonUnits(state, targetProvinceId));
  const attackerStrength = totalUnits(attackerUnits);
  const defenderStrength = totalUnits(defenderUnits);

  const attackerPower = effectiveAttackPower(attackerNation, attackerUnits, defenderUnits);
  const rawDefensePower = effectiveDefensePower(
    targetState.owner === "neutral" ? null : targetState.owner,
    defenderUnits,
    attackerUnits
  );
  const defenderPower = rawDefensePower * defenseMultiplier(state, targetProvinceId, targetState.owner);

  // The forecast depends only on the matchup, so identical battles always show identical odds.
  const compositionKey = UNIT_ROLES.map((role) => `${attackerUnits[role]}/${defenderUnits[role]}`).join(",");
  const rng = createRng(
    hashSeed(
      attackerStrength,
      attackerPower.toFixed(2),
      defenderStrength,
      defenderPower.toFixed(2),
      compositionKey,
      "forecast-v2"
    )
  );
  let wins = 0;
  let attackerLossTotal = 0;
  let defenderLossTotal = 0;

  for (let sample = 0; sample < FORECAST_SAMPLES; sample += 1) {
    const outcome = simulateBattle(attackerStrength, attackerPower, defenderArmyStrength, defenderGarrison, defenderPower, rng);
    if (outcome.attackerWon) wins += 1;
    attackerLossTotal += attackerStrength - outcome.attackerLeft;
    defenderLossTotal += defenderStrength - (outcome.defenderArmyLeft + outcome.defenderGarrisonLeft);
  }

  const winProbability = wins / FORECAST_SAMPLES;
  const verdict: AttackForecast["verdict"] =
    winProbability >= 0.8 ? "safe" : winProbability >= 0.6 ? "favorable" : winProbability >= 0.35 ? "risky" : "reckless";

  const blockedReason = attackBlockReason(state, attackerNation, targetProvinceId);
  const defenderName =
    targetState.owner === "neutral" ? `${targetDef.name} militia` : `${ownerShortName(targetState.owner)} ${targetDef.name}`;

  return {
    attackerId: attacker.id,
    targetProvinceId,
    attackerName: `${attacker.name} (${attackerDef.name})`,
    defenderName,
    attackerStrength,
    defenderStrength,
    attackerPower: Math.round(attackerPower * 10) / 10,
    defenderPower: Math.round(defenderPower * 10) / 10,
    attackerUnits,
    defenderUnits,
    winProbability,
    expectedAttackerLoss: Math.round((attackerLossTotal / FORECAST_SAMPLES) * 10) / 10,
    expectedDefenderLoss: Math.round((defenderLossTotal / FORECAST_SAMPLES) * 10) / 10,
    requiredWarWith: warTargetForAttack(state, attackerNation, targetProvinceId),
    blockedReason,
    verdict
  };
}

export interface RealBattleResult {
  outcome: BattleOutcome;
  attackerPower: number;
  defenderPower: number;
  attackerStrength: number;
  defenderArmyStrength: number;
  defenderGarrison: number;
  defenderUnits: UnitCounts;
}

/** Actual battle resolution using the game's persistent RNG stream. */
export function resolveRealBattle(state: GameState, attacker: Army, targetProvinceId: string): RealBattleResult {
  const targetState = state.provinces[targetProvinceId];
  const defenderArmy = armyAt(state, targetProvinceId);
  const defenderGarrison = getGarrison(state, targetProvinceId);
  const attackerStrength = totalUnits(attacker.units);
  const defenderArmyStrength = defenderArmy ? totalUnits(defenderArmy.units) : 0;
  const defenderUnits = addUnits(defenderArmy?.units ?? emptyUnits(), getGarrisonUnits(state, targetProvinceId));
  const attackerPower = effectiveAttackPower(attacker.nationId, attacker.units, defenderUnits);
  const rawDefensePower = effectiveDefensePower(
    targetState.owner === "neutral" ? null : targetState.owner,
    defenderUnits,
    attacker.units
  );
  const defenderPower = rawDefensePower * defenseMultiplier(state, targetProvinceId, targetState.owner);
  const rng = () => nextRandom(state);
  const outcome = simulateBattle(attackerStrength, attackerPower, defenderArmyStrength, defenderGarrison, defenderPower, rng);
  return { outcome, attackerPower, defenderPower, attackerStrength, defenderArmyStrength, defenderGarrison, defenderUnits };
}

export function describeOwner(owner: OwnerId): string {
  return ownerLabel(owner);
}
