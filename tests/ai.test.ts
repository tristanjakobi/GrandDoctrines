import { describe, expect, it } from "vitest";
import {
  armyMaxStrength,
  armyStrength,
  computeFinance,
  createGame,
  evaluatePeaceOffer,
  getRelation,
  NATION_IDS,
  simulateAiRound,
  UNIT_ROLES,
  unitCounts,
  type GameState
} from "../src/game";
import { canDeclareWarNow } from "../src/game/ai/diplomacy";
import { runAiProvinceOrders } from "../src/game/ai/economy";
import { evaluateAttack, makeAiContext } from "../src/game/ai/evaluate";
import { runAiMilitary } from "../src/game/ai/military";
import { chooseAiRecruitRole, nationArmyComposition } from "../src/game/ai/units";

function runRounds(state: GameState, rounds: number): GameState {
  let current = state;
  for (let i = 0; i < rounds && current.status === "playing"; i += 1) {
    current = simulateAiRound(current);
  }
  return current;
}

function setUnits(army: GameState["armies"][string], partial: { infantry?: number; cavalry?: number; ranged?: number }): void {
  const units = unitCounts(partial);
  army.units = { ...units };
  army.maxUnits = { ...units };
}

describe("AI opening play", () => {
  it("expands into neutral provinces immediately but spares the player for the first two turns", () => {
    let state = createGame({ playerNation: "aurelia", difficulty: "field-marshal", tutorial: false, seed: 12345 });
    state = runRounds(state, 2);
    expect(state.turn).toBeGreaterThanOrEqual(3);

    const openingCaptures = state.log.filter(
      (event) => event.kind === "capture" && event.turn <= 2 && event.text.includes("from the Free Provinces")
    );
    expect(openingCaptures.length).toBeGreaterThanOrEqual(3);

    // No rival may declare war on the player during the opening two turns.
    const betrayals = state.log.filter(
      (event) => event.tone === "war" && event.turn <= 2 && event.text.includes("declares war on you")
    );
    expect(betrayals).toHaveLength(0);
    expect(state.nations.aurelia.alive).toBe(true);
  });

  it("invests in economy and grows its armies during the first rounds", () => {
    let state = createGame({ playerNation: "aurelia", difficulty: "field-marshal", tutorial: false, seed: 321 });
    for (let i = 0; i < 4 && state.status === "playing"; i += 1) {
      state = simulateAiRound(state);
    }
    const aiProvinces = Object.entries(state.provinces).filter(
      ([, province]) => province.owner !== "aurelia" && province.owner !== "neutral"
    );
    const improvements = aiProvinces.filter(
      ([, province]) => province.economy || province.military || province.fortLevel > 1
    );
    expect(improvements.length).toBeGreaterThanOrEqual(3);
    const aiArmies = Object.values(state.armies).filter((army) => army.nationId !== "aurelia");
    expect(aiArmies.some((army) => armyMaxStrength(army) > 8)).toBe(true);
  });

  it("recruits a varied unit mix and builds national buildings without any doctrine system", () => {
    let state = createGame({ playerNation: "aurelia", difficulty: "field-marshal", tutorial: false, seed: 777 });
    state = runRounds(state, 4);
    expect(state.turn).toBeGreaterThanOrEqual(5);
    const aiNations = NATION_IDS.filter((id) => id !== "aurelia" && state.nations[id].alive);
    expect(aiNations.length).toBeGreaterThan(0);

    let nationsWithBuildings = 0;
    let nationsThatRecruited = 0;
    for (const id of aiNations) {
      const keys = Object.keys(state.nations[id]);
      expect(keys).not.toContain("doctrinePoints");
      expect(keys).not.toContain("unlockedTenets");

      const composition = nationArmyComposition(state, id);
      const rolesUsed = UNIT_ROLES.filter((role) => composition[role] > 0);
      expect(rolesUsed.length).toBeGreaterThanOrEqual(2);

      // Each nation starts with 19 strength of maximum army capacity; recruiting raises the ceiling.
      const maxCapacity = Object.values(state.armies)
        .filter((army) => army.nationId === id)
        .reduce((sum, army) => sum + armyMaxStrength(army), 0);
      if (maxCapacity > 19) nationsThatRecruited += 1;

      const built = Object.values(state.provinces).some(
        (province) => province.owner === id && (province.economy || province.military || province.fortLevel > 1)
      );
      if (built) nationsWithBuildings += 1;
    }
    expect(nationsWithBuildings).toBeGreaterThanOrEqual(1);
    expect(nationsThatRecruited).toBeGreaterThanOrEqual(1);
    expect(state.log.some((event) => event.text.toLowerCase().includes("doctrine"))).toBe(false);
  });
});

describe("AI economy choices", () => {
  it("builds the high-yield Gold Mine when it owns a Gold Lode province", () => {
    const state = createGame({ playerNation: "aurelia", difficulty: "field-marshal", tutorial: false, seed: 505 });
    state.provinces.kingsmere.owner = "krovia";
    state.provinces.kingsmere.militia = 0;
    state.nations.krovia.treasury = 200;
    const treasuryBefore = state.nations.krovia.treasury;
    const ctx = makeAiContext(state, "krovia");
    runAiProvinceOrders(state, ctx);
    expect(state.provinces.kingsmere.resourceBuilt).toBe(true);
    expect(state.nations.krovia.treasury).toBeLessThanOrEqual(treasuryBefore - 50);
    expect(computeFinance(state, "krovia").baseTax).toBeGreaterThanOrEqual(17 + 4 + 12);
  });

  it("rebuilds a destroyed resource building after recapturing the province", () => {
    const state = createGame({ playerNation: "aurelia", difficulty: "field-marshal", tutorial: false, seed: 506 });
    state.provinces.greymarch.owner = "aurelia";
    state.provinces.greymarch.militia = 0;
    // A freshly captured province waits a turn, then Aurelia (economy 0.95) invests in the War Camp.
    state.provinces.greymarch.orderedThisTurn = true;
    state.provinces.greymarch.capturedThisTurn = true;
    state.nations.aurelia.treasury = 200;
    state.nations.aurelia.manpower = 12; // low manpower makes the War Camp very attractive
    const ctx = makeAiContext(state, "aurelia");
    runAiProvinceOrders(state, ctx);
    expect(state.provinces.greymarch.resourceBuilt).toBe(false);
    state.provinces.greymarch.orderedThisTurn = false;
    state.provinces.greymarch.capturedThisTurn = false;
    // The other provinces already have their orders this turn, so only Greymarch competes for gold.
    state.nations.aurelia.treasury = 200;
    state.nations.aurelia.manpower = 12;
    const manpowerBefore = computeFinance(state, "aurelia").manpowerGain;
    runAiProvinceOrders(state, ctx);
    expect(state.provinces.greymarch.resourceBuilt).toBe(true);
    expect(computeFinance(state, "aurelia").manpowerGain).toBe(manpowerBefore + 8);
  });
});

describe("AI counter-building", () => {
  function counterScenario(enemyComposition: { infantry?: number; cavalry?: number; ranged?: number }): GameState {
    const state = createGame({ playerNation: "valoria", difficulty: "field-marshal", tutorial: false, seed: 404 });
    state.provinces.heartland.owner = "krovia";
    setUnits(state.armies["army-valoria-2"], enemyComposition);
    const relation = getRelation(state, "krovia", "valoria");
    relation.atWar = true;
    relation.warStartTurn = 1;
    return state;
  }

  it("recruits Ranged when its border faces a mass of enemy Infantry", () => {
    const state = counterScenario({ infantry: 24 });
    const ctx = makeAiContext(state, "krovia");
    expect(chooseAiRecruitRole(state, ctx, "heartland")).toBe("ranged");
  });

  it("recruits Infantry when its border faces a mass of enemy Cavalry", () => {
    const state = counterScenario({ cavalry: 24 });
    const ctx = makeAiContext(state, "krovia");
    expect(chooseAiRecruitRole(state, ctx, "heartland")).toBe("infantry");
  });

  it("recruits Cavalry when its border faces a mass of enemy Ranged", () => {
    // Make every neutral neighbour friendly so only the Ranged army shapes the estimate.
    const state = counterScenario({ ranged: 24 });
    for (const id of ["kingsmere", "redbasin", "windgap", "hildal", "rosella"]) {
      state.provinces[id].owner = "krovia";
    }
    const ctx = makeAiContext(state, "krovia");
    expect(chooseAiRecruitRole(state, ctx, "heartland")).toBe("cavalry");
  });

  it("counter-recruits over several AI rounds when war erupts with a mono-unit neighbour", () => {
    let state = createGame({ playerNation: "aurelia", difficulty: "field-marshal", tutorial: false, seed: 405 });
    state.provinces.heartland.owner = "krovia";
    setUnits(state.armies["army-valoria-2"], { infantry: 24 });
    // Keep Valoria passive; give Krovia a war chest so it can recruit every turn.
    state.nations.krovia.treasury = 300;
    state.nations.krovia.manpower = 120;
    const relation = getRelation(state, "krovia", "valoria");
    relation.atWar = true;
    relation.warStartTurn = 1;
    state.aiMemory.krovia.warTarget = "valoria";
    // Krovia's economy then weighs building vs recruiting; over several turns it should still add Ranged strength.
    const rangedBefore = nationArmyComposition(state, "krovia").ranged;
    const ctx = makeAiContext(state, "krovia");
    // Run only Krovia's province orders directly so no other AI action changes the board.
    // (The exported round runner would also move armies; recruit role choice is what we test.)
    runAiProvinceOrders(state, ctx);
    expect(nationArmyComposition(state, "krovia").ranged).toBeGreaterThan(rangedBefore);
  });
});

describe("AI restraint and military planning", () => {
  it("never attacks across a non-aggression pact, even with an overwhelming army", () => {
    const state = createGame({ playerNation: "valoria", difficulty: "field-marshal", tutorial: false, seed: 101 });
    // Put a huge Krovian army on Valorian soil next door to Fairwood while a NAP is active.
    state.provinces.heartland.owner = "krovia";
    const kroviaArmy = state.armies["army-krovia-2"];
    kroviaArmy.provinceId = "heartland";
    setUnits(kroviaArmy, { infantry: 20, cavalry: 15, ranged: 5 });
    kroviaArmy.movesLeft = 1;
    setUnits(state.armies["army-valoria-2"], { infantry: 2, cavalry: 1, ranged: 1 });
    getRelation(state, "valoria", "krovia").nonAggressionUntilTurn = 10;

    const ctx = makeAiContext(state, "krovia");
    expect(evaluateAttack(state, ctx, kroviaArmy, "fairwood", { allowWar: true })).toBeNull();
    expect(canDeclareWarNow(state, ctx, "valoria")).toBe(false);

    runAiMilitary(state, ctx, { skipTargets: [] });
    expect(state.provinces.fairwood.owner).toBe("valoria");
    expect(getRelation(state, "valoria", "krovia").atWar).toBe(false);
  });

  it("masses armies and storms a defended capital when the forecast favors a two-wave assault", () => {
    const state = createGame({ playerNation: "aurelia", difficulty: "field-marshal", tutorial: false, seed: 102 });
    const relation = getRelation(state, "krovia", "valoria");
    relation.atWar = true;
    relation.warStartTurn = 1;
    state.aiMemory.krovia.warTarget = "valoria";

    // Two Krovian armies stand next to Aldenmark; Valoria's capital guard is weakened.
    // Valoria also holds distant Sunreach so one bad turn cannot wipe the nation off the map.
    state.provinces.westmere.owner = "krovia";
    state.provinces.highcliff.owner = "krovia";
    state.provinces.sunreach.owner = "valoria";
    for (const army of Object.values(state.armies)) {
      if (army.provinceId === "westmere" || army.provinceId === "highcliff") delete state.armies[army.id];
    }
    const second = state.armies["army-krovia-2"];
    second.provinceId = "westmere";
    setUnits(second, { infantry: 16, cavalry: 14, ranged: 10 });
    second.movesLeft = 1;
    const third = state.armies["army-krovia-3"];
    third.provinceId = "highcliff";
    setUnits(third, { infantry: 16, cavalry: 14, ranged: 10 });
    third.movesLeft = 1;
    setUnits(state.armies["army-valoria-1"], { infantry: 5, cavalry: 4, ranged: 3 });
    const treasuryBefore = state.nations.krovia.treasury;

    const ctx = makeAiContext(state, "krovia");
    runAiMilitary(state, ctx, { skipTargets: [] });

    expect(state.provinces.aldenmark.owner).toBe("krovia");
    expect(state.provinces.aldenmark.capturedThisTurn).toBe(true);
    expect(state.nations.valoria.alive).toBe(true);
    expect(state.nations.krovia.treasury).toBe(treasuryBefore + 15);
    expect(state.log.some((event) => event.headline && event.text.includes("Enemy capital captured"))).toBe(true);
  });

  it("only attacks when its forecast is acceptable", () => {
    const state = createGame({ playerNation: "aurelia", difficulty: "field-marshal", tutorial: false, seed: 103 });
    const relation = getRelation(state, "krovia", "valoria");
    relation.atWar = true;
    relation.warStartTurn = 1;
    state.aiMemory.krovia.warTarget = "valoria";
    // One weak Krovian army faces a fully defended Valorian capital. It should hold, not suicide.
    state.provinces.westmere.owner = "krovia";
    const second = state.armies["army-krovia-2"];
    second.provinceId = "westmere";
    setUnits(second, { infantry: 3, cavalry: 2, ranged: 1 });
    second.movesLeft = 1;
    // Remove every other Krovian field army except the capital guard (which stays at home).
    delete state.armies["army-krovia-3"];
    const ctx = makeAiContext(state, "krovia");
    const hopeless = evaluateAttack(state, ctx, second, "aldenmark");
    expect(hopeless === null || hopeless.acceptable === false).toBe(true);
    expect(hopeless?.forecast.winProbability ?? 0).toBeLessThan(0.2);
    runAiMilitary(state, ctx, { skipTargets: [] });
    expect(state.provinces.aldenmark.owner).toBe("valoria");
    expect(state.armies["army-krovia-2"].provinceId).toBe("westmere");
    expect(armyStrength(state.armies["army-krovia-2"])).toBe(6);
  });
});

describe("AI diplomacy judgement", () => {
  it("accepts peace only when the war has turned against it", () => {
    const winning = createGame({ playerNation: "aurelia", difficulty: "field-marshal", tutorial: false, seed: 201 });
    getRelation(winning, "krovia", "valoria").atWar = true;
    getRelation(winning, "krovia", "valoria").warStartTurn = 1;
    winning.provinces.karsk.owner = "valoria";
    winning.provinces.dravik.owner = "valoria";
    for (const army of Object.values(winning.armies)) {
      if (army.nationId === "krovia") setUnits(army, { infantry: 1 });
    }
    expect(evaluatePeaceOffer(winning, "krovia", "valoria")).toBe(true);
    expect(evaluatePeaceOffer(winning, "valoria", "krovia")).toBe(false);

    const losing = createGame({ playerNation: "aurelia", difficulty: "field-marshal", tutorial: false, seed: 202 });
    getRelation(losing, "krovia", "valoria").atWar = true;
    getRelation(losing, "krovia", "valoria").warStartTurn = 1;
    losing.provinces.fairwood.owner = "krovia";
    losing.provinces.highcliff.owner = "krovia";
    expect(evaluatePeaceOffer(losing, "krovia", "valoria")).toBe(false);
  });
});

describe("difficulty settings", () => {
  it("adjusts only AI income, never the player's", () => {
    const common = { playerNation: "norlund", tutorial: false, seed: 55 } as const;
    const cadet = createGame({ ...common, difficulty: "cadet" });
    const normal = createGame({ ...common, difficulty: "field-marshal" });
    const hard = createGame({ ...common, difficulty: "grandmaster" });

    expect(computeFinance(normal, "valoria").income).toBe(20);
    expect(computeFinance(cadet, "valoria").income).toBe(17); // 20 × 0.85
    expect(computeFinance(hard, "valoria").income).toBe(23); // 20 × 1.15

    // The player always uses neutral income rules (Norlund's four provinces yield 19 base tax).
    expect(computeFinance(cadet, "norlund").income).toBe(19);
    expect(computeFinance(hard, "norlund").income).toBe(19);
    expect(computeFinance(normal, "norlund").income).toBe(19);
  });
});
