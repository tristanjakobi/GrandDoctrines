import { describe, expect, it } from "vitest";
import {
  createGame,
  createRng,
  effectiveAttackPower,
  effectiveDefensePower,
  forecastAttack,
  getFortDefensePerLevel,
  simulateBattle,
  TERRAIN_INFO,
  unitCounts,
  type BattleOutcome
} from "../src/game";

function empirical(
  attackerStrength: number,
  attackerPower: number,
  defenderArmy: number,
  defenderGarrison: number,
  defenderPower: number,
  samples: number,
  seed: number
): { winRate: number; attackerLoss: number; defenderLoss: number } {
  const rng = createRng(seed);
  let wins = 0;
  let attackerLoss = 0;
  let defenderLoss = 0;
  const defenderStrength = defenderArmy + defenderGarrison;
  for (let i = 0; i < samples; i += 1) {
    const outcome = simulateBattle(attackerStrength, attackerPower, defenderArmy, defenderGarrison, defenderPower, rng);
    if (outcome.attackerWon) wins += 1;
    attackerLoss += attackerStrength - outcome.attackerLeft;
    defenderLoss += defenderStrength - (outcome.defenderArmyLeft + outcome.defenderGarrisonLeft);
  }
  return { winRate: wins / samples, attackerLoss: attackerLoss / samples, defenderLoss: defenderLoss / samples };
}

describe("battle simulation", () => {
  it("is deterministic for a given RNG seed", () => {
    const a = simulateBattle(12, 13.8, 8, 2, 14.4, createRng(777));
    const b = simulateBattle(12, 13.8, 8, 2, 14.4, createRng(777));
    expect(a).toEqual(b);
  });

  it("always returns a coherent outcome", () => {
    const rng = createRng(99);
    for (let i = 0; i < 2000; i += 1) {
      const attacker = 1 + (i % 48);
      const defenderArmy = (i * 7) % 30;
      const garrison = 1 + (i % 5);
      const outcome: BattleOutcome = simulateBattle(attacker, attacker, defenderArmy, garrison, (defenderArmy + garrison) * 1.2, rng);
      if (outcome.attackerWon) {
        expect(outcome.attackerLeft).toBeGreaterThanOrEqual(1);
        expect(outcome.attackerLeft).toBeLessThanOrEqual(attacker);
        expect(outcome.defenderArmyLeft).toBe(0);
        expect(outcome.defenderGarrisonLeft).toBe(0);
      } else {
        expect(outcome.defenderArmyLeft + outcome.defenderGarrisonLeft).toBeGreaterThanOrEqual(1);
        expect(outcome.attackerLeft).toBeGreaterThanOrEqual(0);
        expect(outcome.attackerLeft).toBeLessThan(attacker);
      }
    }
  });

  it("auto-wins against an empty defence without losing strength", () => {
    const outcome = simulateBattle(7, 9.1, 0, 0, 0, createRng(1));
    expect(outcome).toEqual({ attackerWon: true, attackerLeft: 7, defenderArmyLeft: 0, defenderGarrisonLeft: 0 });
  });

  it("turns effective power into smoothly increasing win chances", () => {
    // Defender: effective power 31.05. Scale attacker power around it.
    const baseDefense = 27 * 1.15;
    const ratios = [0.8, 0.9, 1.0, 1.1, 1.2, 1.35, 1.5];
    const rates = ratios.map((ratio) => {
      const attackerPower = baseDefense * ratio;
      return empirical(30, attackerPower, 24, 3, baseDefense, 6000, 2024).winRate;
    });
    for (let i = 1; i < rates.length; i += 1) {
      expect(rates[i]).toBeGreaterThan(rates[i - 1]);
    }
    expect(rates[2]).toBeGreaterThan(0.44);
    expect(rates[2]).toBeLessThan(0.56);
    expect(rates[4]).toBeGreaterThan(0.68);
    expect(rates[6]).toBeGreaterThan(0.9);
    expect(rates[0]).toBeLessThan(0.32);
  });

  it("makes the stronger side win the vast majority of the time", () => {
    const strong = empirical(24, 24 * 1.2, 10, 3, 13 * 1.1, 5000, 5);
    expect(strong.winRate).toBeGreaterThan(0.95);
    expect(strong.attackerLoss).toBeGreaterThan(2);
    expect(strong.defenderLoss).toBeGreaterThan(12);

    const weak = empirical(6, 6, 20, 3, 23 * 1.1, 5000, 6);
    expect(weak.winRate).toBeLessThan(0.05);
  });

  it("makes attackers pay more for close victories than for blowouts", () => {
    const close = empirical(31, 31, 24, 3, 27 * 1.15, 8000, 7);
    const blowout = empirical(48, 48, 12, 2, 14 * 1.1, 8000, 8);
    expect(close.attackerLoss).toBeGreaterThan(blowout.attackerLoss);
  });
});

describe("attack forecasts", () => {
  it("stays close to a large Monte-Carlo estimate", () => {
    const state = createGame({ playerNation: "valoria", difficulty: "field-marshal", tutorial: false, seed: 314 });
    const army = state.armies["army-valoria-2"];
    army.units = unitCounts({ infantry: 14 });
    army.maxUnits = unitCounts({ infantry: 14 });
    const forecast = forecastAttack(state, army, "heartland");
    const militia = state.provinces.heartland.militia;
    expect(militia).toBe(5);
    const defenderUnits = unitCounts({ infantry: militia });
    const attackPower = effectiveAttackPower("valoria", army.units, defenderUnits);
    const defensePower = effectiveDefensePower(null, defenderUnits, army.units);
    expect(forecast.attackerUnits).toEqual({ infantry: 14, cavalry: 0, ranged: 0 });
    expect(forecast.defenderUnits).toEqual({ infantry: 5, cavalry: 0, ranged: 0 });
    expect(forecast.attackerPower).toBeCloseTo(attackPower, 1);
    expect(forecast.defenderPower).toBeCloseTo(defensePower, 1);

    const estimate = empirical(14, attackPower, 0, militia, defensePower, 6000, 2718);
    expect(Math.abs(forecast.winProbability - estimate.winRate)).toBeLessThan(0.06);
    expect(forecast.expectedAttackerLoss).toBeGreaterThan(0);
    expect(forecast.expectedAttackerLoss).toBeLessThan(14);
    expect(forecast.expectedDefenderLoss).toBeGreaterThan(4);
    expect(forecast.expectedDefenderLoss).toBeLessThanOrEqual(5);
    expect(forecast.verdict).toBe("safe");
  });

  it("is deterministic for the same matchup", () => {
    const state = createGame({ playerNation: "valoria", difficulty: "field-marshal", tutorial: false, seed: 3141 });
    const first = forecastAttack(state, state.armies["army-valoria-2"], "heartland");
    const second = forecastAttack(state, state.armies["army-valoria-2"], "heartland");
    expect(second).toEqual(first);
  });

  it("reports lower odds against fortified mountain provinces with a field army", () => {
    const state = createGame({ playerNation: "krovia", difficulty: "field-marshal", tutorial: false, seed: 315 });
    // Valoria holds Karsk (mountains) with a field army and a level-2 fort; Krovia's 3rd Army attacks from Volgrad.
    delete state.armies["army-krovia-2"];
    state.provinces.karsk.owner = "valoria";
    const defenderArmy = state.armies["army-valoria-2"];
    defenderArmy.provinceId = "karsk";
    defenderArmy.units = unitCounts({ infantry: 4 });
    defenderArmy.maxUnits = unitCounts({ infantry: 4 });
    state.provinces.karsk.fortLevel = 1;
    const attacker = state.armies["army-krovia-3"];
    attacker.movesLeft = 1;

    const fort1 = forecastAttack(state, attacker, "karsk");
    const defenderUnits = unitCounts({ infantry: 5 }); // 4 field + 1 garrison
    const attackPower = effectiveAttackPower("krovia", attacker.units, defenderUnits);
    const baseDefense = effectiveDefensePower("valoria", defenderUnits, attacker.units);
    const terrain = TERRAIN_INFO.mountain.defenseBonus;
    const fortPerLevel = getFortDefensePerLevel("valoria");
    expect(fortPerLevel).toBe(0.15);
    expect(fort1.attackerPower).toBeCloseTo(attackPower, 1);
    expect(fort1.defenderPower).toBeCloseTo(baseDefense * (1 + terrain + fortPerLevel), 1);

    state.provinces.karsk.fortLevel = 2;
    const fort2 = forecastAttack(state, attacker, "karsk");
    expect(fort2.defenderPower).toBeCloseTo(baseDefense * (1 + terrain + 2 * fortPerLevel), 1);
    expect(fort2.defenderPower / fort1.defenderPower).toBeCloseTo((1 + terrain + 0.3) / (1 + terrain + 0.15), 2);
    expect(fort2.winProbability).toBeLessThan(fort1.winProbability);
    expect(fort2.winProbability).toBeLessThan(0.15);
    expect(fort2.verdict).toBe("reckless");
  });

  it("rewards the countering role in the forecast (Ranged cracks an Infantry garrison)", () => {
    const state = createGame({ playerNation: "aurelia", difficulty: "field-marshal", tutorial: false, seed: 319 });
    const army = state.armies["army-aurelia-2"];
    army.provinceId = "rosella";
    // Turn Fairwood into a neutral province defended only by a 6-strength Infantry militia.
    delete state.armies["army-valoria-2"];
    state.provinces.fairwood.owner = "neutral";
    state.provinces.fairwood.militia = 6;
    state.provinces.fairwood.fortLevel = 0;
    const odds: Record<string, number> = {};
    for (const role of ["infantry", "cavalry", "ranged"] as const) {
      army.units = unitCounts({ [role]: 8 });
      army.maxUnits = unitCounts({ [role]: 8 });
      odds[role] = forecastAttack(state, army, "fairwood").winProbability;
    }
    expect(odds.ranged).toBeGreaterThan(odds.infantry);
    expect(odds.infantry).toBeGreaterThan(odds.cavalry);
  });

  it("shows no chance against a defender far stronger than the attacker", () => {
    const state = createGame({ playerNation: "aurelia", difficulty: "field-marshal", tutorial: false, seed: 316 });
    state.armies["army-aurelia-2"].units = unitCounts({ infantry: 2 });
    state.armies["army-aurelia-2"].maxUnits = unitCounts({ infantry: 2 });
    state.armies["army-valoria-2"].units = unitCounts({ infantry: 16, cavalry: 14, ranged: 10 });
    state.armies["army-valoria-2"].maxUnits = unitCounts({ infantry: 16, cavalry: 14, ranged: 10 });
    const forecast = forecastAttack(state, state.armies["army-aurelia-2"], "fairwood");
    expect(forecast.winProbability).toBeLessThan(0.02);
    expect(forecast.verdict).toBe("reckless");
  });

  it("uses each nation's own unit stats when computing power", () => {
    const aurelia = createGame({ playerNation: "aurelia", difficulty: "field-marshal", tutorial: false, seed: 317 });
    const attacker = aurelia.armies["army-aurelia-2"];
    attacker.units = unitCounts({ ranged: 6 }); // Bombards: attack 1.2
    attacker.maxUnits = unitCounts({ ranged: 6 });
    const defenderUnits = unitCounts({ infantry: 5 });
    // 6 Bombards × 1.2 attack × 1.35 vs Infantry = 9.72 attack power.
    expect(effectiveAttackPower("aurelia", attacker.units, defenderUnits)).toBeCloseTo(6 * 1.2 * 1.35, 5);
    // Valoria's Longbowmen would hit less hard: 6 × 1.12 × 1.35.
    expect(effectiveAttackPower("valoria", unitCounts({ ranged: 6 }), defenderUnits)).toBeCloseTo(6 * 1.12 * 1.35, 5);
    // Valorian garrison defends as Men-at-Arms (defense 1.14): 5 × 1.14 × 0.8 counter vs 6 Ranged (Ranged beats Infantry).
    expect(effectiveDefensePower("valoria", defenderUnits, attacker.units)).toBeCloseTo(5 * 1.14 * 0.8, 5);
    // Neutral militia defends at 1.0 instead.
    expect(effectiveDefensePower(null, defenderUnits, attacker.units)).toBeCloseTo(5 * 1.0 * 0.8, 5);
  });
});
