import { describe, expect, it } from "vitest";
import {
  applyAttack,
  applyBuild,
  applyMoveArmy,
  applyRecruit,
  armyMaxStrength,
  armyStrength,
  BUILDING_CATEGORIES,
  buildingsPlaced,
  checkVictory,
  combineArmyUnits,
  computeFinance,
  createGame,
  dispatch,
  forecastAttack,
  getBuildingDefinition,
  getEndTurnWarnings,
  getGarrison,
  getNextStep,
  getNationBuildings,
  getNationUnits,
  getRelation,
  getUnitDefinition,
  getVictoryPoints,
  NATION_IDS,
  NATION_LIST,
  PROVINCE_LIST,
  provinceBuildStatus,
  provinceDef,
  provinceGoldIncome,
  provinceManpowerIncome,
  provinceMaxPlacements,
  RESOURCE_INFO,
  ROLE_INFO,
  splitUnitsProportionally,
  TERRAIN_INFO,
  TOTAL_VP,
  UNIT_ROLES,
  unitCounts,
  VICTORY_VP_REQUIRED,
  weightedCounter,
  type GameState,
  type UnitCounts
} from "../src/game";

function fresh(seed = 42, tutorial = true): GameState {
  return createGame({ playerNation: "valoria", difficulty: "field-marshal", tutorial, seed });
}

/** Finds a seed where Valoria's opening attack on Heartland wins (or loses, when wantWin is false). */
function findOpeningAttack(wantWin: boolean): GameState {
  for (let seed = 1; seed < 400; seed += 1) {
    const state = fresh(seed, false);
    const result = dispatch(state, { type: "attack", armyId: "army-valoria-2", toProvinceId: "heartland" });
    if (!result.ok) throw new Error(result.error);
    const won = result.state.provinces.heartland.owner === "valoria";
    if (won === wantWin) return result.state;
  }
  throw new Error(`No seed found with wantWin=${wantWin}`);
}

describe("campaign setup", () => {
  it("creates a complete, deterministic starting position with unit compositions", () => {
    const state = fresh(42);
    expect(state.version).toBe(4);
    expect(state.turn).toBe(1);
    expect(state.status).toBe("playing");
    expect(PROVINCE_LIST).toHaveLength(30);
    expect(TOTAL_VP).toBe(56);
    expect(VICTORY_VP_REQUIRED).toBe(28);
    expect(NATION_IDS.every((id) => state.nations[id].alive)).toBe(true);
    expect(state.nations.valoria.treasury).toBe(140);
    expect(state.nations.valoria.manpower).toBe(36);
    // The army sequence starts after the three pre-placed armies so new recruits never collide.
    expect(state.nations.valoria.armySeq).toBe(4);

    const armies = Object.values(state.armies).filter((army) => army.nationId === "valoria");
    expect(armies.map((army) => army.name)).toEqual(["1st Army", "2nd Army", "3rd Army"]);
    expect(armies.map((army) => armyStrength(army))).toEqual([8, 6, 5]);
    expect(armies.map((army) => army.units)).toEqual([
      { infantry: 4, cavalry: 2, ranged: 2 },
      { infantry: 2, cavalry: 2, ranged: 2 },
      { infantry: 3, cavalry: 1, ranged: 1 }
    ]);
    for (const army of armies) {
      expect(army.maxUnits).toEqual(army.units);
      expect(army.movesLeft).toBe(1);
      expect(army.attackedThisTurn).toBe(false);
    }

    // Capitals start with a level-1 fort and a permanent home guard.
    expect(state.provinces.aldenmark.fortLevel).toBe(1);
    expect(provinceDef("aldenmark").capitalOf).toBe("valoria");
    expect(getGarrison(state, "aldenmark")).toBe(3); // 1 base garrison + 2 capital home guard
    // Neutral provinces keep their militia.
    expect(state.provinces.heartland.owner).toBe("neutral");
    expect(state.provinces.heartland.militia).toBeGreaterThan(0);
    // Every pair of nations has a diplomatic relation.
    expect(Object.keys(state.relations)).toHaveLength(10);
    // Special resources start unbuilt.
    expect(state.provinces.kingsmere.resourceBuilt).toBe(false);
    expect(state.provinces.aldenmark.resourceBuilt).toBe(false);
    // There are no doctrine fields left in nation state.
    expect(Object.keys(state.nations.valoria).sort()).toEqual(["alive", "armySeq", "id", "manpower", "treasury"]);
  });

  it("gives every nation a unique unit in each role and unique buildings", () => {
    const allUnitNames = new Set<string>();
    const allBuildingNames = new Set<string>();
    for (const nation of NATION_LIST) {
      const units = getNationUnits(nation.id);
      for (const role of UNIT_ROLES) {
        expect(units[role].role).toBe(role);
        expect(units[role].nationId).toBe(nation.id);
        allUnitNames.add(units[role].name);
      }
      const buildings = getNationBuildings(nation.id);
      for (const category of BUILDING_CATEGORIES) {
        expect(buildings[category].category).toBe(category);
        allBuildingNames.add(buildings[category].name);
      }
      expect(buildings.military.signatureRole).toBe(nation.signatureRole);
      expect(buildings.military.recruitBonus).toBe(1);
    }
    expect(allUnitNames.size).toBe(15);
    expect(allBuildingNames.size).toBe(15);
  });
});

describe("the unit counter cycle", () => {
  it("applies the rock-paper-scissors multipliers", () => {
    expect(ROLE_INFO.infantry.beats).toBe("cavalry");
    expect(ROLE_INFO.cavalry.beats).toBe("ranged");
    expect(ROLE_INFO.ranged.beats).toBe("infantry");
    expect(weightedCounter("infantry", unitCounts({ cavalry: 10 }))).toBeCloseTo(1.35, 5);
    expect(weightedCounter("infantry", unitCounts({ ranged: 10 }))).toBeCloseTo(0.8, 5);
    expect(weightedCounter("cavalry", unitCounts({ ranged: 10 }))).toBeCloseTo(1.35, 5);
    expect(weightedCounter("cavalry", unitCounts({ infantry: 10 }))).toBeCloseTo(0.8, 5);
    expect(weightedCounter("ranged", unitCounts({ infantry: 10 }))).toBeCloseTo(1.35, 5);
    expect(weightedCounter("ranged", unitCounts({ cavalry: 10 }))).toBeCloseTo(0.8, 5);
    expect(weightedCounter("infantry", unitCounts({ infantry: 10 }))).toBeCloseTo(1, 5);
    expect(weightedCounter("cavalry", unitCounts({ cavalry: 10 }))).toBeCloseTo(1, 5);
    expect(weightedCounter("ranged", unitCounts({ ranged: 10 }))).toBeCloseTo(1, 5);
    // Mixed enemy averages the bonuses out: 50% beaten, 50% countering role.
    expect(weightedCounter("infantry", unitCounts({ cavalry: 5, ranged: 5 }))).toBeCloseTo((1.35 + 0.8) / 2, 5);
  });

  it("shows unit quality as 1–5 ratings derived from the underlying stats", () => {
    expect(getUnitDefinition("valoria", "cavalry").attackRating).toBe(5); // Knights 1.30 attack
    expect(getUnitDefinition("valoria", "cavalry").defenseRating).toBe(2); // Knights 0.86 defense
    expect(getUnitDefinition("krovia", "infantry").defenseRating).toBe(5); // Halberdiers 1.30 defense
    expect(getUnitDefinition("aurelia", "ranged").defenseRating).toBe(1); // Bombards 0.78 defense
    expect(getUnitDefinition("aurelia", "infantry").attackRating).toBe(1); // Pikemen 0.92 attack
    for (const nation of NATION_LIST) {
      for (const role of UNIT_ROLES) {
        const unit = getUnitDefinition(nation.id, role);
        expect(unit.attackRating).toBeGreaterThanOrEqual(1);
        expect(unit.attackRating).toBeLessThanOrEqual(5);
        expect(unit.defenseRating).toBeGreaterThanOrEqual(1);
        expect(unit.defenseRating).toBeLessThanOrEqual(5);
      }
    }
    // Ratings still reflect the real stats: a stronger stat never gets a lower rating.
    const sortedByAttack = NATION_LIST.flatMap((nation) => UNIT_ROLES.map((role) => getUnitDefinition(nation.id, role))).sort(
      (a, b) => a.attack - b.attack
    );
    for (let i = 1; i < sortedByAttack.length; i += 1) {
      expect(sortedByAttack[i].attackRating).toBeGreaterThanOrEqual(sortedByAttack[i - 1].attackRating);
    }
  });

  it("splits and caps strength proportionally with whole points", () => {
    const units = unitCounts({ infantry: 4, cavalry: 2, ranged: 2 });
    const loss = splitUnitsProportionally(units, 3);
    expect(loss.infantry + loss.cavalry + loss.ranged).toBe(3);
    expect(loss.infantry).toBeGreaterThanOrEqual(loss.cavalry);
    expect(splitUnitsProportionally(units, 0)).toEqual(unitCounts());
    expect(splitUnitsProportionally(units, 100)).toEqual(units);

    const merged = combineArmyUnits(
      unitCounts({ infantry: 20, cavalry: 5, ranged: 5 }),
      unitCounts({ infantry: 20, cavalry: 5, ranged: 5 }),
      unitCounts({ infantry: 20, cavalry: 5, ranged: 5 }),
      unitCounts({ infantry: 20, cavalry: 5, ranged: 5 }),
      48
    );
    expect(merged.units.infantry + merged.units.cavalry + merged.units.ranged).toBe(48);
    expect(merged.maxUnits.infantry + merged.maxUnits.cavalry + merged.maxUnits.ranged).toBe(48);
    for (const role of UNIT_ROLES) {
      expect(merged.units[role]).toBeLessThanOrEqual(merged.maxUnits[role]);
    }
  });

  it("makes the right role stronger against a mono-unit enemy", () => {
    const state = fresh(61, false);
    const target = state.provinces.heartland;
    target.militia = 6; // pure Infantry militia
    const army = state.armies["army-valoria-2"];

    const probabilities: Record<string, number> = {};
    for (const role of UNIT_ROLES) {
      army.units = unitCounts({ [role]: 6 } as Partial<UnitCounts>);
      army.maxUnits = unitCounts({ [role]: 6 } as Partial<UnitCounts>);
      probabilities[role] = forecastAttack(state, army, "heartland").winProbability;
    }
    // Ranged counters Infantry, Infantry is even, Cavalry is countered by Infantry.
    expect(probabilities.ranged).toBeGreaterThan(probabilities.infantry);
    expect(probabilities.infantry).toBeGreaterThan(probabilities.cavalry);
    expect(probabilities.ranged - probabilities.cavalry).toBeGreaterThan(0.25);
  });
});

describe("economy and province orders", () => {
  it("computes starting income and applies unit-specific recruitment costs", () => {
    let state = fresh(1);
    const finance = computeFinance(state, "valoria");
    expect(finance.baseTax).toBe(20);
    expect(finance.income).toBe(20);
    expect(finance.upkeep).toBe(5); // ceil(19 / 4)
    expect(finance.net).toBe(15);
    expect(finance.manpowerGain).toBe(12);

    // Recruit Knights (cavalry: 26 gold, 8 manpower) in Fairwood.
    const knights = getUnitDefinition("valoria", "cavalry");
    expect(knights.name).toBe("Knights");
    expect(knights.costGold).toBe(26);
    const recruit = dispatch(state, { type: "recruit", provinceId: "fairwood", role: "cavalry" });
    expect(recruit.ok).toBe(true);
    state = recruit.state;
    expect(state.armies["army-valoria-2"].units).toEqual({ infantry: 2, cavalry: 6, ranged: 2 });
    expect(state.armies["army-valoria-2"].maxUnits).toEqual({ infantry: 2, cavalry: 6, ranged: 2 });
    expect(armyStrength(state.armies["army-valoria-2"])).toBe(10);
    expect(state.nations.valoria.treasury).toBe(140 - knights.costGold);
    expect(state.nations.valoria.manpower).toBe(36 - knights.costManpower);
    expect(state.provinces.fairwood.orderedThisTurn).toBe(true);
    expect(state.stats.recruits).toBe(1);
    expect(state.stats.goldSpent).toBe(knights.costGold);

    // One order per province per turn.
    const secondOrder = dispatch(state, { type: "recruit", provinceId: "fairwood", role: "infantry" });
    expect(secondOrder.ok).toBe(false);
    expect(secondOrder.error).toMatch(/already received an order/i);

    // Build the Valorian economy building (Crown Treasury, 45 gold) in Highcliff.
    const treasuryBuilding = getBuildingDefinition("valoria", "economy");
    expect(treasuryBuilding.name).toBe("Crown Treasury");
    expect(treasuryBuilding.goldCost).toBe(45);
    expect(treasuryBuilding.goldPerTurn).toBe(4);
    const built = dispatch(state, { type: "build", provinceId: "highcliff", category: "economy" });
    expect(built.ok).toBe(true);
    state = built.state;
    expect(state.provinces.highcliff.economy).toBe(true);
    expect(state.nations.valoria.treasury).toBe(114 - 45);
    // 24 tax (20 + 4 Crown Treasury) minus 6 upkeep (23 strength / 4) = net 18.
    const afterFactory = computeFinance(state, "valoria");
    expect(afterFactory.baseTax).toBe(24);
    expect(afterFactory.upkeep).toBe(6);
    expect(afterFactory.net).toBe(18);

    // Build the Valorian military building (Knight's Chapter, 38 gold) in Aldenmark.
    const chapter = getBuildingDefinition("valoria", "military");
    expect(chapter.name).toBe("Knight's Chapter");
    expect(chapter.manpowerPerTurn).toBe(3);
    expect(chapter.reinforceBonus).toBe(1);
    expect(chapter.signatureRole).toBe("cavalry");
    const military = dispatch(state, { type: "build", provinceId: "aldenmark", category: "military" });
    expect(military.ok).toBe(true);
    state = military.state;
    expect(state.provinces.aldenmark.military).toBe(true);
    expect(state.nations.valoria.treasury).toBe(69 - 38);
    expect(computeFinance(state, "valoria").manpowerGain).toBe(15); // 12 + 3 from Knight's Chapter
  });

  it("recruits ranged units at ranged costs and respects nation-specific costs", () => {
    const state = fresh(2, false);
    const longbowmen = getUnitDefinition("valoria", "ranged");
    expect(longbowmen.name).toBe("Longbowmen");
    expect(longbowmen.costGold).toBe(24);
    expect(longbowmen.costManpower).toBe(6);
    const result = dispatch(state, { type: "recruit", provinceId: "fairwood", role: "ranged" });
    expect(result.ok).toBe(true);
    expect(result.state.nations.valoria.treasury).toBe(140 - 24);
    expect(result.state.nations.valoria.manpower).toBe(36 - 6);
    expect(result.state.armies["army-valoria-2"].units.ranged).toBe(6);

    expect(getNationBuildings("krovia").fort.goldCost).toBe(28);
    expect(getNationBuildings("krovia").fort.defensePerLevel).toBe(0.17);
    expect(getNationBuildings("aurelia").military.name).toBe("Bombard Foundry");
    expect(getNationBuildings("norlund").military.goldCost).toBe(34);
    const halberdiers = getUnitDefinition("krovia", "infantry");
    expect(halberdiers.costGold).toBe(22);
    expect(halberdiers.defense).toBe(1.3);
  });

  it("gives the signature unit +1 strength in a province with the military building", () => {
    // Cavalry (signature) gets +5 in a province with Knight's Chapter, other roles still get +4.
    const withBuilding = fresh(4, false);
    withBuilding.provinces.fairwood.military = true;
    const cav = dispatch(withBuilding, { type: "recruit", provinceId: "fairwood", role: "cavalry" });
    expect(cav.ok).toBe(true);
    expect(cav.state.armies["army-valoria-2"].units.cavalry).toBe(2 + 5);

    const otherRole = fresh(4, false);
    otherRole.provinces.fairwood.military = true;
    const inf = dispatch(otherRole, { type: "recruit", provinceId: "fairwood", role: "infantry" });
    expect(inf.ok).toBe(true);
    expect(inf.state.armies["army-valoria-2"].units.infantry).toBe(2 + 4);

    // A different nation gets its own signature bonus (Aurelia: Bombards).
    const aurelia = createGame({ playerNation: "aurelia", difficulty: "field-marshal", tutorial: false, seed: 4 });
    aurelia.provinces.rosella.military = true;
    const bombard = dispatch(aurelia, { type: "recruit", provinceId: "rosella", role: "ranged" });
    expect(bombard.ok).toBe(true);
    expect(bombard.state.armies["army-aurelia-2"].units.ranged).toBe(2 + 5);
  });

  it("rejects unaffordable, invalid, duplicated or over-limit orders", () => {
    const state = fresh(1, false);
    state.nations.valoria.treasury = 5;
    const poor = dispatch(state, { type: "recruit", provinceId: "fairwood", role: "infantry" });
    expect(poor.ok).toBe(false);
    expect(poor.error).toMatch(/treasury/i);

    state.nations.valoria.treasury = 500;
    state.nations.valoria.manpower = 0;
    const noMen = dispatch(state, { type: "recruit", provinceId: "fairwood", role: "infantry" });
    expect(noMen.ok).toBe(false);
    expect(noMen.error).toMatch(/manpower/i);

    state.nations.valoria.manpower = 100;
    const foreign = dispatch(state, { type: "recruit", provinceId: "heartland", role: "infantry" });
    expect(foreign.ok).toBe(false);
    expect(foreign.error).toMatch(/do not control/i);

    // Duplicate economy building rejected.
    state.provinces.highcliff.economy = true;
    const duplicate = dispatch(state, { type: "build", provinceId: "highcliff", category: "economy" });
    expect(duplicate.ok).toBe(false);
    expect(duplicate.error).toMatch(/already has/i);

    // Forts cap at level 2.
    state.provinces.fairwood.fortLevel = 2;
    const fortMax = dispatch(state, { type: "build", provinceId: "fairwood", category: "fort" });
    expect(fortMax.ok).toBe(false);
    expect(fortMax.error).toMatch(/strongest/i);

    // Three slots max: economy + military + fort 1 = full.
    state.provinces.aldenmark.economy = true;
    state.provinces.aldenmark.military = true;
    const noSlots = dispatch(state, { type: "build", provinceId: "aldenmark", category: "fort" });
    expect(noSlots.ok).toBe(false);
    expect(noSlots.error).toMatch(/no free building slots/i);

    // A neutral attack cannot be ordered as a march.
    const marchIntoNeutral = dispatch(state, { type: "move-army", armyId: "army-valoria-2", toProvinceId: "heartland" });
    expect(marchIntoNeutral.ok).toBe(false);
    expect(marchIntoNeutral.error).toMatch(/use attack/i);

    // Army cap: a 48-strength army cannot recruit more.
    state.provinces.fairwood.orderedThisTurn = false;
    state.armies["army-valoria-2"].units = unitCounts({ infantry: 20, cavalry: 20, ranged: 8 });
    state.armies["army-valoria-2"].maxUnits = unitCounts({ infantry: 20, cavalry: 20, ranged: 8 });
    const atCap = dispatch(state, { type: "recruit", provinceId: "fairwood", role: "ranged" });
    expect(atCap.ok).toBe(false);
    expect(atCap.error).toMatch(/maximum strength/i);
  });
});

describe("special resources", () => {
  it("places three gold lodes and three muster grounds on the map", () => {
    const gold = PROVINCE_LIST.filter((province) => province.resource === "gold").map((province) => province.id).sort();
    const manpower = PROVINCE_LIST.filter((province) => province.resource === "manpower").map((province) => province.id).sort();
    expect(gold).toEqual(["eastwatch", "kingsmere", "westreach"]);
    expect(manpower).toEqual(["greymarch", "redbasin", "saltcoast"]);
    expect(provinceDef("kingsmere").resource).toBe("gold");
    expect(provinceDef("greymarch").resource).toBe("manpower");
    expect(provinceDef("fairwood").resource).toBeNull();
  });

  it("builds a high-yield Gold Mine or War Camp on a resource province", () => {
    // Gold Lode: give Kingsmere to Valoria so we can build there.
    let state = fresh(71, false);
    state.provinces.kingsmere.owner = "valoria";
    expect(provinceBuildStatus(state, "kingsmere").tone).toBe("green");
    expect(provinceGoldIncome(state, "kingsmere")).toBe(4);
    const treasuryBefore = state.nations.valoria.treasury;
    const goldMine = dispatch(state, { type: "build", provinceId: "kingsmere", category: "resource" });
    expect(goldMine.ok).toBe(true);
    state = goldMine.state;
    expect(state.provinces.kingsmere.resourceBuilt).toBe(true);
    expect(state.provinces.kingsmere.orderedThisTurn).toBe(true);
    expect(state.nations.valoria.treasury).toBe(treasuryBefore - RESOURCE_INFO.gold.goldCost);
    // Base tax rises by +12/turn from the Gold Mine (and includes Kingsmere's own 4 gold).
    expect(provinceGoldIncome(state, "kingsmere")).toBe(16);
    expect(computeFinance(state, "valoria").baseTax).toBe(20 + 4 + 12);
    // Only one resource building per province, and the province is busy this turn.
    expect(dispatch(state, { type: "build", provinceId: "kingsmere", category: "resource" }).ok).toBe(false);
    state.provinces.kingsmere.orderedThisTurn = false;
    const again = dispatch(state, { type: "build", provinceId: "kingsmere", category: "resource" });
    expect(again.ok).toBe(false);
    expect(again.error).toMatch(/already has/i);

    // Muster Grounds: War Camp adds +8 manpower per turn.
    let state2 = fresh(72, false);
    state2.provinces.redbasin.owner = "valoria";
    const manpowerBefore = computeFinance(state2, "valoria").manpowerGain;
    const warCamp = dispatch(state2, { type: "build", provinceId: "redbasin", category: "resource" });
    expect(warCamp.ok).toBe(true);
    state2 = warCamp.state;
    expect(state2.provinces.redbasin.resourceBuilt).toBe(true);
    expect(state2.nations.valoria.treasury).toBe(140 - RESOURCE_INFO.manpower.goldCost);
    expect(computeFinance(state2, "valoria").manpowerGain).toBe(manpowerBefore + 8);
    expect(provinceManpowerIncome(state2, "redbasin")).toBe(3 + 8);
  });

  it("rejects resource buildings on provinces without a resource or not owned", () => {
    const state = fresh(73, false);
    const noResource = dispatch(state, { type: "build", provinceId: "fairwood", category: "resource" });
    expect(noResource.ok).toBe(false);
    expect(noResource.error).toMatch(/no special resource/i);

    const foreign = dispatch(state, { type: "build", provinceId: "kingsmere", category: "resource" });
    expect(foreign.ok).toBe(false);
    expect(foreign.error).toMatch(/do not control/i);

    state.provinces.kingsmere.owner = "valoria";
    state.nations.valoria.treasury = 10;
    const poor = dispatch(state, { type: "build", provinceId: "kingsmere", category: "resource" });
    expect(poor.ok).toBe(false);
    expect(poor.error).toMatch(/treasury/i);
  });

  it("destroys the special building when the province is captured", () => {
    let state = fresh(74, false);
    // Valoria owns Kingsmere with a Gold Mine; Krovia's 2nd Army (48 strength) stands ready in Ostmark.
    state.provinces.kingsmere.owner = "valoria";
    state.provinces.kingsmere.resourceBuilt = true;
    state.provinces.kingsmere.orderedThisTurn = false;
    state.armies["army-krovia-2"].provinceId = "ostmark";
    state.armies["army-krovia-2"].units = unitCounts({ infantry: 16, cavalry: 16, ranged: 16 });
    state.armies["army-krovia-2"].maxUnits = unitCounts({ infantry: 16, cavalry: 16, ranged: 16 });
    // Kingsmere adds its own 4 gold plus the Gold Mine's 12.
    expect(computeFinance(state, "valoria").baseTax).toBe(20 + 4 + 12);

    // Krovia is not the player nation here, so call applyAttack directly (dispatch only commands the player).
    const result = applyAttack(state, "krovia", "army-krovia-2", "kingsmere");
    expect(result.ok).toBe(true);
    expect(state.provinces.kingsmere.owner).toBe("krovia");
    expect(state.provinces.kingsmere.resourceBuilt).toBe(false);
    expect(state.provinces.kingsmere.capturedThisTurn).toBe(true);
    expect(state.provinces.kingsmere.orderedThisTurn).toBe(true);
    expect(result.message).toMatch(/Gold Mine destroyed/i);
    expect(state.log.some((event) => event.headline && event.text.includes("Gold Mine destroyed"))).toBe(true);
    // Valoria no longer earns the Gold Mine's income.
    expect(computeFinance(state, "valoria").baseTax).toBe(20);

    // The resource itself remains: the new owner can rebuild once the province is ready.
    const kroviaBefore = state.nations.krovia.treasury;
    expect(applyBuild(state, "krovia", "kingsmere", "resource").ok).toBe(false); // just captured
    state.provinces.kingsmere.orderedThisTurn = false;
    const rebuilt = applyBuild(state, "krovia", "kingsmere", "resource");
    expect(rebuilt.ok).toBe(true);
    expect(state.provinces.kingsmere.resourceBuilt).toBe(true);
    expect(state.nations.krovia.treasury).toBe(kroviaBefore - 50);
  });

  it("reports build-mode status, placement counts and max placements per province", () => {
    const state = fresh(75, false);
    // Own, free and affordable → green.
    expect(provinceBuildStatus(state, "fairwood")).toMatchObject({ tone: "green", reason: null, placed: 0, max: 3 });
    // Capitals start with a level-1 fort → 1/3.
    expect(provinceBuildStatus(state, "aldenmark")).toMatchObject({ tone: "green", placed: 1, max: 3 });
    // Resource provinces can hold one extra building → 0/4.
    expect(provinceBuildStatus(state, "kingsmere")).toMatchObject({ tone: "grey", placed: 0, max: 4 });
    expect(provinceDef("kingsmere").resource).not.toBeNull();
    expect(provinceMaxPlacements(provinceDef("fairwood"))).toBe(3);
    expect(provinceMaxPlacements(provinceDef("kingsmere"))).toBe(4);
    // Not player-owned → grey.
    expect(provinceBuildStatus(state, "rosella").tone).toBe("grey");
    // Own but already ordered → red with a reason.
    state.provinces.fairwood.orderedThisTurn = true;
    expect(provinceBuildStatus(state, "fairwood")).toMatchObject({ tone: "red", reason: "Already ordered this turn" });
    state.provinces.fairwood.orderedThisTurn = false;
    // Own but can't afford the cheapest building → red.
    state.nations.valoria.treasury = 5;
    expect(provinceBuildStatus(state, "fairwood").tone).toBe("red");
    expect(provinceBuildStatus(state, "fairwood").reason).toMatch(/need \d+ gold/i);
    // Regular slots full: building is done, but recruiting is still possible, so the province stays green.
    state.nations.valoria.treasury = 500;
    state.provinces.fairwood.economy = true;
    state.provinces.fairwood.military = true;
    state.provinces.fairwood.fortLevel = 1;
    expect(buildingsPlaced(state.provinces.fairwood)).toBe(3);
    expect(provinceBuildStatus(state, "fairwood")).toMatchObject({
      tone: "green",
      reason: null,
      action: "recruit",
      placed: 3,
      max: 3
    });
    // With the province full and its army at max strength, nothing can be ordered any more.
    state.armies["army-valoria-2"].units = unitCounts({ infantry: 20, cavalry: 20, ranged: 8 });
    state.armies["army-valoria-2"].maxUnits = unitCounts({ infantry: 20, cavalry: 20, ranged: 8 });
    expect(provinceBuildStatus(state, "fairwood")).toMatchObject({
      tone: "red",
      reason: "Nothing left to build",
      placed: 3,
      max: 3,
      action: null
    });
    // A resource province with all regular slots full can still build its special building.
    state.provinces.kingsmere.owner = "valoria";
    state.provinces.kingsmere.economy = true;
    state.provinces.kingsmere.military = true;
    state.provinces.kingsmere.fortLevel = 1;
    expect(provinceBuildStatus(state, "kingsmere")).toMatchObject({ tone: "green", action: "build", placed: 3, max: 4 });
    const resourceBuilt = dispatch(state, { type: "build", provinceId: "kingsmere", category: "resource" });
    expect(resourceBuilt.ok).toBe(true);
    expect(buildingsPlaced(resourceBuilt.state.provinces.kingsmere)).toBe(4);
    expect(provinceBuildStatus(resourceBuilt.state, "kingsmere").reason).toBe("Already ordered this turn");
    resourceBuilt.state.provinces.kingsmere.orderedThisTurn = false;
    // All 4 buildings are up, but with no army there the province can still recruit.
    expect(provinceBuildStatus(resourceBuilt.state, "kingsmere")).toMatchObject({
      tone: "green",
      action: "recruit",
      placed: 4,
      max: 4
    });
    // Put a maxed-out army there: now nothing is left to do in this province.
    resourceBuilt.state.armies["army-valoria-4"] = {
      id: "army-valoria-4",
      nationId: "valoria",
      name: "4th Army",
      provinceId: "kingsmere",
      units: unitCounts({ infantry: 20, cavalry: 20, ranged: 8 }),
      maxUnits: unitCounts({ infantry: 20, cavalry: 20, ranged: 8 }),
      movesLeft: 1,
      attackedThisTurn: false
    };
    expect(provinceBuildStatus(resourceBuilt.state, "kingsmere")).toMatchObject({
      tone: "red",
      reason: "Nothing left to build",
      placed: 4,
      max: 4
    });

    // Recruiting spends the province's single order, so the province turns red for building too.
    const recruited = fresh(76, false);
    const recruitResult = dispatch(recruited, { type: "recruit", provinceId: "fairwood", role: "infantry" });
    expect(recruitResult.ok).toBe(true);
    expect(provinceBuildStatus(recruitResult.state, "fairwood")).toMatchObject({
      tone: "red",
      reason: "Already ordered this turn"
    });
  });
});

describe("the empty-province recruitment bug", () => {
  it("musters a new army without overwriting any existing army", () => {
    let state = fresh(3, false);
    // Merge the 2nd Army into the 1st at Aldenmark, leaving Fairwood empty.
    const moved = dispatch(state, { type: "move-army", armyId: "army-valoria-2", toProvinceId: "aldenmark" });
    expect(moved.ok).toBe(true);
    state = moved.state;
    expect(state.armies["army-valoria-2"]).toBeUndefined();
    expect(state.armies["army-valoria-1"].units).toEqual({ infantry: 6, cavalry: 4, ranged: 4 });
    expect(Object.values(state.armies).filter((a) => a.provinceId === "fairwood")).toHaveLength(0);

    // Recruit in the now-empty Fairwood: this used to reuse id army-valoria-1 and delete the capital army!
    const recruited = dispatch(state, { type: "recruit", provinceId: "fairwood", role: "infantry" });
    expect(recruited.ok).toBe(true);
    state = recruited.state;

    // The old armies are untouched; the new army received a fresh sequential id and name.
    expect(state.armies["army-valoria-1"]).toBeDefined();
    expect(armyStrength(state.armies["army-valoria-1"])).toBe(14);
    expect(state.armies["army-valoria-1"].provinceId).toBe("aldenmark");
    expect(state.armies["army-valoria-3"]).toBeDefined();
    const valoriaArmies = Object.values(state.armies).filter((army) => army.nationId === "valoria");
    expect(valoriaArmies).toHaveLength(3);
    const created = state.armies["army-valoria-4"];
    expect(created).toBeDefined();
    expect(created.name).toBe("4th Army");
    expect(created.provinceId).toBe("fairwood");
    expect(created.units).toEqual({ infantry: 4, cavalry: 0, ranged: 0 });
    expect(armyStrength(created)).toBe(4);
    expect(created.movesLeft).toBe(1);
    expect(state.nations.valoria.armySeq).toBe(5);

    // The freshly mustered army can act immediately.
    const attack = dispatch(state, { type: "attack", armyId: "army-valoria-4", toProvinceId: "heartland" });
    expect(attack.ok).toBe(true);
  });

  it("keeps sequential ids when raising several new armies in different provinces", () => {
    let state = fresh(8, false);
    // Clear Fairwood and Highcliff by merging their armies away.
    state = dispatch(state, { type: "move-army", armyId: "army-valoria-2", toProvinceId: "aldenmark" }).state;
    // The 3rd Army at Highcliff moves to Aldenmark as well (merging into the 1st).
    state = dispatch(state, { type: "move-army", armyId: "army-valoria-3", toProvinceId: "aldenmark" }).state;
    expect(Object.values(state.armies).filter((army) => army.nationId === "valoria")).toHaveLength(1);

    const first = dispatch(state, { type: "recruit", provinceId: "fairwood", role: "infantry" });
    expect(first.ok).toBe(true);
    state = first.state;
    const second = dispatch(state, { type: "recruit", provinceId: "highcliff", role: "ranged" });
    expect(second.ok).toBe(true);
    state = second.state;

    expect(state.armies["army-valoria-1"]).toBeDefined();
    expect(state.armies["army-valoria-4"]).toBeDefined();
    expect(state.armies["army-valoria-5"]).toBeDefined();
    expect(state.armies["army-valoria-4"].provinceId).toBe("fairwood");
    expect(state.armies["army-valoria-5"].provinceId).toBe("highcliff");
    expect(state.armies["army-valoria-5"].units).toEqual({ infantry: 0, cavalry: 0, ranged: 4 });
    expect(Object.values(state.armies).filter((army) => army.nationId === "valoria")).toHaveLength(3);
  });

  it("applyRecruit directly also preserves existing armies", () => {
    const state = fresh(9, false);
    const outcome = applyRecruit(state, "valoria", "fairwood", "cavalry");
    expect(outcome.ok).toBe(true);
    expect(state.armies["army-valoria-1"]).toBeDefined();
    expect(state.armies["army-valoria-2"]).toBeDefined();
    expect(state.armies["army-valoria-3"]).toBeDefined();
  });
});

describe("armies, merging and battles", () => {
  it("marches into an occupied friendly province to merge armies and their compositions", () => {
    let state = fresh(2, false);
    const result = dispatch(state, { type: "move-army", armyId: "army-valoria-2", toProvinceId: "aldenmark" });
    expect(result.ok).toBe(true);
    state = result.state;
    expect(state.armies["army-valoria-2"]).toBeUndefined();
    expect(state.armies["army-valoria-1"].units).toEqual({ infantry: 6, cavalry: 4, ranged: 4 });
    expect(state.armies["army-valoria-1"].maxUnits).toEqual({ infantry: 6, cavalry: 4, ranged: 4 });
    expect(armyStrength(state.armies["army-valoria-1"])).toBe(14);
    expect(armyMaxStrength(state.armies["army-valoria-1"])).toBe(14);
    expect(state.armies["army-valoria-1"].movesLeft).toBe(0);
  });

  it("caps merging armies at 48 strength while keeping units within maxUnits", () => {
    const state = fresh(5, false);
    const a = state.armies["army-valoria-1"];
    const b = state.armies["army-valoria-2"];
    a.units = unitCounts({ infantry: 20, cavalry: 15, ranged: 5 }); // 40
    a.maxUnits = unitCounts({ infantry: 20, cavalry: 15, ranged: 5 });
    b.units = unitCounts({ infantry: 10, cavalry: 10, ranged: 10 }); // 30
    b.maxUnits = unitCounts({ infantry: 10, cavalry: 10, ranged: 10 });
    b.provinceId = "rosella";
    // Move the 2nd Army next to Aldenmark by placing it in Westmere (owned, empty) first.
    state.armies["army-valoria-2"].provinceId = "aldenmark";
    const beforeCount = Object.values(state.armies).filter((army) => army.nationId === "valoria").length;
    const merged = applyMoveArmy(state, "valoria", "army-valoria-2", "aldenmark");
    expect(merged.ok).toBe(false); // already there
    state.armies["army-valoria-2"].provinceId = "westmere";
    const mergedMove = applyMoveArmy(state, "valoria", "army-valoria-2", "aldenmark");
    expect(mergedMove.ok).toBe(true);
    expect(mergedMove.message).toMatch(/merged/i);
    expect(Object.values(state.armies).filter((army) => army.nationId === "valoria")).toHaveLength(beforeCount - 1);
    expect(armyStrength(state.armies["army-valoria-1"])).toBe(48);
    expect(armyMaxStrength(state.armies["army-valoria-1"])).toBe(48);
    for (const role of UNIT_ROLES) {
      expect(state.armies["army-valoria-1"].units[role]).toBeLessThanOrEqual(state.armies["army-valoria-1"].maxUnits[role]);
    }
  });

  it("wins a province on a successful attack, distributes losses, and rotates the occupying army in", () => {
    const state = findOpeningAttack(true);
    expect(state.turn).toBe(1);
    expect(state.provinces.heartland.owner).toBe("valoria");
    expect(state.provinces.heartland.orderedThisTurn).toBe(true);
    expect(state.provinces.heartland.capturedThisTurn).toBe(true);
    expect(state.provinces.heartland.militia).toBe(0);
    const army = state.armies["army-valoria-2"];
    expect(army.provinceId).toBe("heartland");
    expect(armyStrength(army)).toBeGreaterThanOrEqual(1);
    expect(armyStrength(army)).toBeLessThan(6);
    expect(army.movesLeft).toBe(0);
    expect(army.attackedThisTurn).toBe(true);
    expect(state.stats.battlesWon).toBe(1);
    expect(state.stats.provincesCaptured).toBe(1);
    expect(state.tutorial.movedArmy).toBe(true);
    expect(state.log.some((event) => event.headline && event.text.includes("capture Heartland"))).toBe(true);
    expect(getVictoryPoints(state, "valoria")).toBe(10);
    // No unit count is negative, and all remaining units are within their maximums.
    for (const role of UNIT_ROLES) {
      expect(army.units[role]).toBeGreaterThanOrEqual(0);
      expect(army.units[role]).toBeLessThanOrEqual(army.maxUnits[role]);
    }
  });

  it("repels a failed attack, leaving surviving attackers at home and a weakened defender in place", () => {
    const state = findOpeningAttack(false);
    expect(state.provinces.heartland.owner).toBe("neutral");
    expect(state.provinces.heartland.militia).toBeGreaterThanOrEqual(1);
    const army = state.armies["army-valoria-2"];
    if (army) {
      expect(army.provinceId).toBe("fairwood");
      expect(armyStrength(army)).toBeLessThan(armyMaxStrength(army));
    }
    expect(state.stats.battlesLost).toBe(1);
    expect(state.tutorial.movedArmy).toBe(true);
    expect(state.log.some((event) => event.kind === "battle" && event.text.includes("repulsed"))).toBe(true);
  });

  it("forbids attacking your own, non-adjacent, or already-used army's targets", () => {
    let state = fresh(5, false);
    const own = dispatch(state, { type: "attack", armyId: "army-valoria-2", toProvinceId: "aldenmark" });
    expect(own.ok).toBe(false);
    expect(own.error).toMatch(/already yours/i);
    const far = dispatch(state, { type: "attack", armyId: "army-valoria-1", toProvinceId: "heartland" });
    expect(far.ok).toBe(false);
    expect(far.error).toMatch(/not adjacent/i);

    // Any army that has acted (or attacked) has no actions left this turn.
    const attacked = dispatch(state, { type: "attack", armyId: "army-valoria-2", toProvinceId: "heartland" });
    expect(attacked.ok).toBe(true);
    state = attacked.state;
    const again = dispatch(state, { type: "attack", armyId: "army-valoria-2", toProvinceId: "windgap" });
    expect(again.ok).toBe(false);
    expect(again.error).toMatch(/already acted/i);
  });

  it("declares war automatically when attacking a nation at peace, and cancels its trade pact", () => {
    const custom = fresh(7, false);
    custom.provinces.rosella.owner = "aurelia";
    custom.armies["army-valoria-4"] = {
      id: "army-valoria-4",
      nationId: "valoria",
      name: "4th Army",
      provinceId: "fairwood",
      units: unitCounts({ infantry: 16, cavalry: 16, ranged: 16 }),
      maxUnits: unitCounts({ infantry: 16, cavalry: 16, ranged: 16 }),
      movesLeft: 1,
      attackedThisTurn: false
    };
    for (const army of Object.values(custom.armies)) {
      if (army.provinceId === "rosella") delete custom.armies[army.id];
    }
    const relation = getRelation(custom, "valoria", "aurelia");
    relation.trade = true;
    expect(relation.atWar).toBe(false);
    const result = dispatch(custom, { type: "attack", armyId: "army-valoria-4", toProvinceId: "rosella" });
    expect(result.ok).toBe(true);
    expect(result.state.provinces.rosella.owner).toBe("valoria");
    const after = getRelation(result.state, "valoria", "aurelia");
    expect(after.atWar).toBe(true);
    expect(after.trade).toBe(false);
    expect(result.state.log.some((event) => event.tone === "war" && event.text.includes("declare war on Aurelian Republic"))).toBe(true);
  });

  it("awards 3 VP and 15 gold plunder for an enemy capital, without eliminating a nation that still has provinces", () => {
    const state = fresh(11, false);
    state.provinces.karsk.owner = "valoria";
    delete state.armies["army-krovia-2"];
    delete state.armies["army-krovia-3"];
    state.armies["army-valoria-1"].provinceId = "karsk";
    state.armies["army-valoria-1"].units = unitCounts({ infantry: 16, cavalry: 16, ranged: 16 });
    state.armies["army-valoria-1"].maxUnits = unitCounts({ infantry: 16, cavalry: 16, ranged: 16 });
    state.armies["army-krovia-1"].units = unitCounts({ infantry: 1 });
    state.armies["army-krovia-1"].maxUnits = unitCounts({ infantry: 1 });
    const treasuryBefore = state.nations.valoria.treasury;

    const result = dispatch(state, { type: "attack", armyId: "army-valoria-1", toProvinceId: "dravik" });
    expect(result.ok).toBe(true);
    expect(result.state.provinces.dravik.owner).toBe("valoria");
    expect(result.state.nations.krovia.alive).toBe(true);
    expect(result.state.nations.valoria.treasury).toBe(treasuryBefore + 15);
    expect(getRelation(result.state, "valoria", "krovia").atWar).toBe(true);
    expect(result.state.log.some((event) => event.headline && event.text.includes("Enemy capital captured: +15 gold plunder"))).toBe(true);
    expect(getVictoryPoints(result.state, "valoria")).toBeGreaterThanOrEqual(11);
  });

  it("eliminates a nation when its final province falls", () => {
    const state = fresh(13, false);
    for (const [id, province] of Object.entries(state.provinces)) {
      if (province.owner === "krovia" && id !== "varnhold") province.owner = "neutral";
    }
    for (const army of Object.values(state.armies)) {
      if (army.nationId === "krovia") delete state.armies[army.id];
    }
    state.provinces.varnhold.owner = "krovia";
    state.provinces.varnhold.fortLevel = 0;
    state.provinces.karsk.owner = "valoria";
    state.armies["army-valoria-1"].provinceId = "karsk";
    state.armies["army-valoria-1"].units = unitCounts({ infantry: 16, cavalry: 16, ranged: 16 });
    state.armies["army-valoria-1"].maxUnits = unitCounts({ infantry: 16, cavalry: 16, ranged: 16 });

    const result = dispatch(state, { type: "attack", armyId: "army-valoria-1", toProvinceId: "varnhold" });
    expect(result.ok).toBe(true);
    expect(result.state.provinces.varnhold.owner).toBe("valoria");
    expect(result.state.nations.krovia.alive).toBe(false);
    expect(Object.values(result.state.armies).some((army) => army.nationId === "krovia")).toBe(false);
    expect(getRelation(result.state, "valoria", "krovia").atWar).toBe(false);
    expect(result.state.log.some((event) => event.headline && event.text.includes("Krovian Directorate has been wiped off the map"))).toBe(true);
    expect(result.state.status).toBe("playing");
  });
});

describe("victory and defeat", () => {
  it("declares victory when the player reaches 28 Victory Points", () => {
    const state = fresh(17, false);
    for (const [id, province] of Object.entries(state.provinces)) {
      if (id === "sunreach" || id === "saltcoast") continue;
      province.owner = "valoria";
    }
    expect(getVictoryPoints(state, "valoria")).toBeGreaterThanOrEqual(28);
    checkVictory(state);
    expect(state.status).toBe("won");
    expect(state.winner).toBe("valoria");
    expect(state.winReason).toBe("victory-points");
  });

  it("declares defeat when a rival reaches 28 Victory Points first", () => {
    const state = fresh(19, false);
    for (const province of Object.values(state.provinces)) {
      if (province.owner === "valoria") province.owner = "neutral";
    }
    for (const [id, province] of Object.entries(state.provinces)) {
      if (id === "aldenmark") continue;
      province.owner = "krovia";
    }
    state.provinces.aldenmark.owner = "valoria";
    state.provinces.aldenmark.fortLevel = 0;
    expect(getVictoryPoints(state, "krovia")).toBeGreaterThanOrEqual(28);
    checkVictory(state);
    expect(state.status).toBe("lost");
    expect(state.winner).toBe("krovia");
    expect(state.winReason).toBe("rival-victory");
  });
});

describe("turn cycle", () => {
  it("collects income, reinforces across roles, resets orders and produces a report", () => {
    let state = fresh(23, true);
    state.armies["army-valoria-2"].units = unitCounts({ infantry: 1, cavalry: 0, ranged: 1 }); // 2 of 6
    state.armies["army-valoria-2"].maxUnits = unitCounts({ infantry: 2, cavalry: 2, ranged: 2 });

    // Build Knight's Chapter (Valoria's military building, 38 gold) in Fairwood.
    const built = dispatch(state, { type: "build", provinceId: "fairwood", category: "military" });
    expect(built.ok).toBe(true);
    state = built.state;
    const startTreasury = state.nations.valoria.treasury;
    const startManpower = state.nations.valoria.manpower;
    expect(startTreasury).toBe(102);

    const end1 = dispatch(state, { type: "end-turn" });
    expect(end1.ok).toBe(true);
    state = end1.state;
    expect(state.turn).toBe(2);
    expect(state.status).toBe("playing");

    // The 2nd Army was reduced to 2 strength, so total strength is 8 + 2 + 5 = 15 → upkeep ceil(15 / 4) = 4.
    // 102 + 20 tax - 4 upkeep = 118. Manpower: 12 + 3 from Knight's Chapter.
    expect(state.nations.valoria.treasury).toBe(118);
    expect(state.nations.valoria.manpower).toBe(startManpower + 15);
    expect(state.lastReport?.completedTurn).toBe(1);
    expect(state.lastReport?.finance.baseTax).toBe(20);
    expect(state.lastReport?.finance.trade).toBe(0);
    expect(state.lastReport?.finance.upkeep).toBe(4);
    expect(state.lastReport?.finance.net).toBe(16);
    expect(state.lastReport?.finance.manpowerGain).toBe(15);

    // Fairwood is free again; base reinforcement 1 + Knight's Chapter 1 = 2 points healed.
    expect(state.provinces.fairwood.orderedThisTurn).toBe(false);
    const healed = state.armies["army-valoria-2"];
    expect(armyStrength(healed)).toBe(4);
    expect(armyStrength(healed)).toBeLessThanOrEqual(armyMaxStrength(healed));
    for (const role of UNIT_ROLES) {
      expect(healed.units[role]).toBeLessThanOrEqual(healed.maxUnits[role]);
    }
    expect(healed.movesLeft).toBe(1);
    expect(healed.attackedThisTurn).toBe(false);
    expect(state.tutorial.endedTurn).toBe(true);
  });

  it("never grants doctrine points or tenets because the doctrine system is gone", () => {
    let state = fresh(31, false);
    for (let i = 0; i < 3 && state.status === "playing"; i += 1) {
      const result = dispatch(state, { type: "end-turn" });
      expect(result.ok).toBe(true);
      state = result.state;
    }
    expect(state.turn).toBeGreaterThanOrEqual(4);
    for (const nationId of NATION_IDS) {
      const keys = Object.keys(state.nations[nationId]);
      expect(keys).not.toContain("doctrinePoints");
      expect(keys).not.toContain("unlockedTenets");
    }
    expect(state.log.some((event) => event.text.toLowerCase().includes("doctrine"))).toBe(false);
  });

  it("completes the guided checklist after a full first turn", () => {
    let state = fresh(29, true);
    const attacked = dispatch(state, { type: "attack", armyId: "army-valoria-3", toProvinceId: "windgap" });
    expect(attacked.ok).toBe(true);
    state = attacked.state;
    const recruited = dispatch(state, { type: "recruit", provinceId: "fairwood", role: "infantry" });
    expect(recruited.ok).toBe(true);
    state = recruited.state;
    const built = dispatch(state, { type: "build", provinceId: "aldenmark", category: "economy" });
    expect(built.ok).toBe(true);
    state = built.state;
    expect(state.tutorial.movedArmy).toBe(true);
    expect(state.tutorial.recruited).toBe(true);
    expect(state.tutorial.built).toBe(true);
    expect(state.tutorial.completed).toBe(false);
    const ended = dispatch(state, { type: "end-turn" });
    expect(ended.ok).toBe(true);
    state = ended.state;
    expect(state.tutorial.endedTurn).toBe(true);
    expect(state.tutorial.completed).toBe(true);
    expect(state.tutorial.active).toBe(false);
  });
});

describe("diplomacy", () => {
  it("signs trade pacts and NAPs through player proposals and blocks war while a pact holds", () => {
    let state = fresh(31, false);
    const trade = dispatch(state, { type: "diplomacy", target: "aurelia", action: "trade" });
    expect(trade.ok).toBe(true);
    expect(trade.message).toMatch(/accepts a trade pact/i);
    state = trade.state;
    expect(getRelation(state, "valoria", "aurelia").trade).toBe(true);
    expect(computeFinance(state, "valoria").trade).toBe(4);

    const war = dispatch(state, { type: "diplomacy", target: "aurelia", action: "war" });
    expect(war.ok).toBe(true);
    state = war.state;
    expect(getRelation(state, "valoria", "aurelia").atWar).toBe(true);
    expect(getRelation(state, "valoria", "aurelia").trade).toBe(false);

    const nap = dispatch(state, { type: "diplomacy", target: "norlund", action: "nap" });
    expect(nap.ok).toBe(true);
    expect(nap.message).toMatch(/signs a non-aggression pact/i);
    state = nap.state;
    expect(getRelation(state, "valoria", "norlund").nonAggressionUntilTurn).toBe(6);
    const blockedWar = dispatch(state, { type: "diplomacy", target: "norlund", action: "war" });
    expect(blockedWar.ok).toBe(false);
    expect(blockedWar.error).toMatch(/non-aggression/i);
  });

  it("offers peace when the war turns bad and applies a truce after acceptance", () => {
    let state = fresh(37, false);
    state = dispatch(state, { type: "diplomacy", target: "krovia", action: "war" }).state;
    const relation = getRelation(state, "valoria", "krovia");
    relation.warStartTurn = state.turn;
    state.provinces.fairwood.owner = "krovia";
    state.provinces.highcliff.owner = "krovia";
    state.provinces.windgap.owner = "krovia";
    const rejected = dispatch(state, { type: "diplomacy", target: "krovia", action: "peace" });
    expect(rejected.ok).toBe(true);
    expect(rejected.message).toMatch(/rejects your peace offer/i);
    expect(getRelation(rejected.state, "valoria", "krovia").atWar).toBe(true);

    const winning = fresh(41, false);
    let atWar = dispatch(winning, { type: "diplomacy", target: "krovia", action: "war" }).state;
    getRelation(atWar, "valoria", "krovia").warStartTurn = atWar.turn;
    atWar.provinces.karsk.owner = "valoria";
    atWar.provinces.dravik.owner = "valoria";
    for (const army of Object.values(atWar.armies)) {
      if (army.nationId === "krovia") {
        army.units = unitCounts({ infantry: 1 });
        army.maxUnits = unitCounts({ infantry: 1 });
      }
    }
    const accepted = dispatch(atWar, { type: "diplomacy", target: "krovia", action: "peace" });
    expect(accepted.ok).toBe(true);
    expect(accepted.message).toMatch(/peace with krovian directorate/i);
    const after = accepted.state;
    const rel = getRelation(after, "valoria", "krovia");
    expect(rel.atWar).toBe(false);
    expect(rel.truceUntilTurn).toBe(after.turn + 2);
    const warDuringTruce = dispatch(after, { type: "diplomacy", target: "krovia", action: "war" });
    expect(warDuringTruce.ok).toBe(false);
    expect(warDuringTruce.error).toMatch(/truce/i);
  });
});

describe("advice and turn warnings", () => {
  it("guides a new player from army orders to recruiting a unit, building and ending the turn", () => {
    const state = fresh(43, true);
    const first = getNextStep(state);
    expect(first.id).toBe("tutorial-army");
    expect(first.cta).toBe("focus-army");
    expect(first.focusArmyId).toBe("army-valoria-2");
    const army = state.armies[first.focusArmyId!];
    expect(provinceDef(army.provinceId).neighbors.some((id) => state.provinces[id].owner !== "valoria")).toBe(true);

    const warnings = getEndTurnWarnings(state);
    expect(warnings.map((warning) => warning.id)).toEqual(["armies", "provinces"]);

    state.tutorial.movedArmy = true;
    const recruitAdvice = getNextStep(state);
    expect(recruitAdvice.id).toBe("tutorial-recruit");
    expect(recruitAdvice.cta).toBe("open-orders");
    expect(recruitAdvice.focusProvinceId).toBeDefined();
    expect(state.provinces[recruitAdvice.focusProvinceId!].owner).toBe("valoria");

    state.tutorial.recruited = true;
    const buildAdvice = getNextStep(state);
    expect(buildAdvice.id).toBe("tutorial-build");
    // The build tutorial step opens build mode with a province focused.
    expect(buildAdvice.cta).toBe("open-build");
    expect(buildAdvice.focusProvinceId).toBeDefined();
    expect(state.provinces[buildAdvice.focusProvinceId!].owner).toBe("valoria");

    state.tutorial.built = true;
    expect(getNextStep(state).id).toBe("tutorial-end");
    expect(getNextStep(state).cta).toBe("end-turn");
  });

  it("prioritises a threatened province and never mentions doctrines", () => {
    const state = fresh(47, false);
    // Simulate an enemy army next to Fairwood with at war status and low local defense.
    const relation = getRelation(state, "valoria", "krovia");
    relation.atWar = true;
    state.armies["army-krovia-2"].provinceId = "heartland";
    state.provinces.heartland.owner = "krovia";
    state.armies["army-krovia-2"].units = unitCounts({ infantry: 20, cavalry: 20, ranged: 0 });
    state.armies["army-krovia-2"].maxUnits = unitCounts({ infantry: 20, cavalry: 20, ranged: 0 });
    const advice = getNextStep(state);
    expect(advice.id).toBe("defend");
    expect(advice.focusProvinceId).toBeDefined();
    expect(advice.body.toLowerCase()).not.toContain("doctrine");
    expect(advice.body.toLowerCase()).not.toContain("tenet");
  });
});

describe("opening forecasts", () => {
  it("produces a sane forecast with composition and counter details", () => {
    const state = fresh(53, false);
    const forecast = forecastAttack(state, state.armies["army-valoria-2"], "heartland");
    expect(forecast.winProbability).toBeGreaterThan(0.7);
    expect(forecast.winProbability).toBeLessThanOrEqual(1);
    expect(forecast.expectedAttackerLoss).toBeGreaterThan(0);
    expect(forecast.expectedDefenderLoss).toBeGreaterThan(0);
    expect(forecast.requiredWarWith).toBeNull();
    expect(forecast.verdict).toBe("safe");
    expect(forecast.attackerUnits).toEqual({ infantry: 2, cavalry: 2, ranged: 2 });
    expect(forecast.defenderUnits).toEqual({ infantry: 5, cavalry: 0, ranged: 0 });
    // 2 Men-at-Arms (×1.0 vs infantry) + 2 Knights (×0.8 vs infantry) + 2 Longbowmen (×1.35 vs infantry)
    const expectedAttack = 2 * 1.0 * 1.0 + 2 * 1.3 * 0.8 + 2 * 1.12 * 1.35;
    expect(forecast.attackerPower).toBeCloseTo(expectedAttack, 1);
    // 5 Infantry militia × defense 1.0 × counter vs the 1/3-1/3-1/3 attacker mix (1.05).
    expect(forecast.defenderPower).toBeCloseTo(5 * 1.0 * 1.05, 1);
  });

  it("marks attacks on another nation as requiring a declaration of war", () => {
    const state = fresh(59, false);
    state.armies["army-valoria-2"].units = unitCounts({ infantry: 8, cavalry: 8, ranged: 8 });
    state.armies["army-valoria-2"].maxUnits = unitCounts({ infantry: 8, cavalry: 8, ranged: 8 });
    const forecast = forecastAttack(state, state.armies["army-valoria-2"], "rosella");
    expect(forecast.requiredWarWith).toBe("aurelia");
    expect(forecast.blockedReason).toBeNull();
  });

  it("includes terrain and Krovian fortifications in the defence power", () => {
    const state = fresh(67, false);
    // Valoria's 2nd Army stands in Frostwood next to the Krovian capital Dravik.
    const army = state.armies["army-valoria-2"];
    army.provinceId = "frostwood";
    army.units = unitCounts({ infantry: 4, cavalry: 4, ranged: 4 });
    army.maxUnits = unitCounts({ infantry: 4, cavalry: 4, ranged: 4 });
    state.armies["army-krovia-1"].units = unitCounts({ infantry: 4 });
    state.armies["army-krovia-1"].maxUnits = unitCounts({ infantry: 4 });
    state.provinces.dravik.fortLevel = 1;
    const fort1 = forecastAttack(state, army, "dravik");
    state.provinces.dravik.fortLevel = 2;
    const fort2 = forecastAttack(state, army, "dravik");
    // Krovia's Mountain Keep gives +17% defense per level → multiplier goes from 1 + 0.25 + 0.17 to +0.34.
    expect(fort2.defenderPower / fort1.defenderPower).toBeCloseTo((1 + TERRAIN_INFO.hills.defenseBonus + 0.34) / (1 + TERRAIN_INFO.hills.defenseBonus + 0.17), 2);
    expect(fort2.winProbability).toBeLessThan(fort1.winProbability);
  });
});
