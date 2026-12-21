import { defensePowerAt, enemiesOf, threatAgainstProvince } from "./ai/evaluate";
import { MAX_ARMY_STRENGTH, MAX_BUILDING_SLOTS, RECRUIT_STRENGTH } from "./constants";
import { getNationBuildings, MAX_FORT_LEVEL } from "./data/buildings";
import { nationShortName } from "./data/nations";
import { getNationUnits, UNIT_ROLES } from "./data/units";
import { provinceDef } from "./data/world";
import {
  armiesOf,
  armyAt,
  armyMaxStrength,
  armyStrength,
  buildingSlotsUsed,
  isAtWar,
  provinceName,
  provincesOwnedByState
} from "./engine/selectors";
import type { GameState, NationId, UnitRole } from "./types";

export type AdviceCta = "focus-army" | "open-orders" | "end-turn";

export interface NextStepAdvice {
  id: string;
  title: string;
  body: string;
  tone: "orders" | "defense" | "end" | "info";
  cta?: AdviceCta;
  focusArmyId?: string;
  focusProvinceId?: string;
}

function affordableRecruitRoleInProvince(state: GameState, nationId: NationId, provinceId: string): UnitRole | null {
  const nation = state.nations[nationId];
  const province = state.provinces[provinceId];
  if (province.orderedThisTurn) return null;
  const units = getNationUnits(nationId);
  const buildings = getNationBuildings(nationId);
  const army = armyAt(state, provinceId);
  const bonus = buildings.military.recruitBonus ?? 0;
  for (const role of UNIT_ROLES) {
    const def = units[role];
    if (nation.treasury < def.costGold || nation.manpower < def.costManpower) continue;
    const gained = RECRUIT_STRENGTH + (province.military && buildings.military.signatureRole === role ? bonus : 0);
    if (army && (armyStrength(army) + gained > MAX_ARMY_STRENGTH || armyMaxStrength(army) + gained > MAX_ARMY_STRENGTH)) continue;
    return role;
  }
  return null;
}

function canBuildAffordably(state: GameState, nationId: NationId, provinceId: string): boolean {
  const nation = state.nations[nationId];
  const province = state.provinces[provinceId];
  if (province.orderedThisTurn) return false;
  if (buildingSlotsUsed(province) >= MAX_BUILDING_SLOTS) return false;
  const buildings = getNationBuildings(nationId);
  if (!province.economy && nation.treasury >= buildings.economy.goldCost) return true;
  if (!province.military && nation.treasury >= buildings.military.goldCost) return true;
  if (province.fortLevel < MAX_FORT_LEVEL && nation.treasury >= buildings.fort.goldCost) return true;
  return false;
}

/** First friendly province that can take an affordable order of the requested kind. */
function pickOrderProvince(state: GameState, nationId: NationId, intent: "recruit" | "build" | "any"): string | undefined {
  for (const provinceId of provincesOwnedByState(state, nationId)) {
    if (intent !== "build" && affordableRecruitRoleInProvince(state, nationId, provinceId)) return provinceId;
    if (intent !== "recruit" && canBuildAffordably(state, nationId, provinceId)) return provinceId;
  }
  return undefined;
}

function countProvincesWithAffordableOrders(state: GameState, nationId: NationId): number {
  let count = 0;
  for (const provinceId of provincesOwnedByState(state, nationId)) {
    if (affordableRecruitRoleInProvince(state, nationId, provinceId) || canBuildAffordably(state, nationId, provinceId)) {
      count += 1;
    }
  }
  return count;
}

function threatenedPlayerProvinces(state: GameState, playerId: NationId): Array<{ id: string; name: string; ratio: number }> {
  const enemies = enemiesOf(state, playerId);
  if (enemies.length === 0) return [];
  const result: Array<{ id: string; name: string; ratio: number }> = [];
  for (const provinceId of provincesOwnedByState(state, playerId)) {
    const threat = threatAgainstProvince(state, provinceId, playerId, { includePotential: false });
    if (threat <= 0) continue;
    const defense = defensePowerAt(state, provinceId, playerId);
    if (defense < threat * 1.05) {
      result.push({ id: provinceId, name: provinceDef(provinceId).name, ratio: defense / threat });
    }
  }
  return result.sort((a, b) => a.ratio - b.ratio);
}

/** Context-sensitive "what should I do next?" guidance shown in the Orders panel. */
export function getNextStep(state: GameState): NextStepAdvice {
  const player = state.playerNation;
  const tutorial = state.tutorial.active && !state.tutorial.completed;
  const readyArmies = armiesOf(state, player).filter((army) => army.movesLeft > 0);

  // 1. Defence warning.
  const threatened = threatenedPlayerProvinces(state, player);
  if (threatened.length > 0) {
    const target = threatened[0];
    return {
      id: "defend",
      title: `${target.name} is under threat`,
      body: "An enemy army outweighs the defenders there. Recruit a counter unit in that province, march an army in to help, or strike first if the forecast is in your favour.",
      tone: "defense",
      cta: "open-orders",
      focusProvinceId: target.id
    };
  }

  // Prefer an army that actually borders a foreign province, so "Select this army" shows useful orders.
  const armyWithAction =
    readyArmies.find((army) =>
      provinceDef(army.provinceId).neighbors.some((neighborId) => state.provinces[neighborId].owner !== player)
    ) ?? readyArmies[0];

  // 2. Tutorial checklist, in the order new players should learn it.
  if (tutorial) {
    if (!state.tutorial.movedArmy && readyArmies.length > 0) {
      return {
        id: "tutorial-army",
        title: "Order an army",
        body: "Click one of your shield tokens on the map. Dashed provinces show where it can march or attack — hover one to see the odds and unit matchups before you click.",
        tone: "orders",
        cta: "focus-army",
        focusArmyId: armyWithAction?.id
      };
    }
    if (!state.tutorial.recruited) {
      return {
        id: "tutorial-recruit",
        title: "Recruit a unit",
        body: "Select one of your provinces and choose a unit to recruit. Infantry beats Cavalry, Cavalry beats Ranged, and Ranged beats Infantry. Each province takes one order per turn.",
        tone: "orders",
        cta: "open-orders",
        focusProvinceId: pickOrderProvince(state, player, "recruit")
      };
    }
    if (!state.tutorial.built) {
      return {
        id: "tutorial-build",
        title: "Build your nation's specialty",
        body: "In one of your provinces, build your unique Economy, Military, or Fort building. Your Military building trains your signature unit with +1 extra strength.",
        tone: "orders",
        cta: "open-orders",
        focusProvinceId: pickOrderProvince(state, player, "build")
      };
    }
    if (!state.tutorial.endedTurn) {
      return {
        id: "tutorial-end",
        title: "End your turn",
        body: "You have given your orders. Press End Turn to let the rival nations act, then collect your income.",
        tone: "end",
        cta: "end-turn"
      };
    }
  }

  // 3. Idle armies.
  if (readyArmies.length > 0) {
    const army = armyWithAction ?? readyArmies[0];
    return {
      id: "army-waiting",
      title: `${readyArmies.length} arm${readyArmies.length === 1 ? "y" : "ies"} still ready`,
      body: `Select a shield token to march, merge, or attack. ${army.name} is waiting in ${provinceName(army.provinceId)}.`,
      tone: "orders",
      cta: "focus-army",
      focusArmyId: army.id
    };
  }

  // 4. Unspent gold.
  if (countProvincesWithAffordableOrders(state, player) > 0) {
    return {
      id: "spend",
      title: "Put your gold to work",
      body: "Some provinces have not received an order yet. Recruit a unit that counters your rivals or build an improvement before ending the turn.",
      tone: "orders",
      cta: "open-orders",
      focusProvinceId: pickOrderProvince(state, player, "any")
    };
  }

  // 5. All done.
  return {
    id: "end-turn",
    title: "Ready to end the turn",
    body: "Your armies have acted and your provinces are busy. End the turn to see what the rival powers do.",
    tone: "end",
    cta: "end-turn"
  };
}

export interface TurnWarning {
  id: "armies" | "provinces";
  text: string;
}

/** Things the player might still want to do before ending the turn. */
export function getEndTurnWarnings(state: GameState): TurnWarning[] {
  if (state.status !== "playing") return [];
  const player = state.playerNation;
  const warnings: TurnWarning[] = [];
  const ready = armiesOf(state, player).filter((army) => army.movesLeft > 0).length;
  if (ready > 0) {
    warnings.push({ id: "armies", text: `${ready} arm${ready === 1 ? "y" : "ies"} can still march or attack` });
  }
  const provinces = countProvincesWithAffordableOrders(state, player);
  if (provinces > 0) {
    warnings.push({
      id: "provinces",
      text: `${provinces} province${provinces === 1 ? "" : "s"} can still recruit or build`
    });
  }
  return warnings;
}

/** Short explanation of diplomatic standing for tooltips and tests. */
export function describeThreat(state: GameState, provinceId: string, nationId: NationId): string {
  const defender = state.provinces[provinceId].owner;
  if (defender === "neutral") return "Free Province militia";
  if (defender === nationId) return "Your own province";
  return isAtWar(state, nationId, defender)
    ? `${nationShortName(defender)} is at war with you`
    : `At peace with ${nationShortName(defender)}`;
}
