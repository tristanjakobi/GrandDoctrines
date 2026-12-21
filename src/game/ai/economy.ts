import {
  MAX_ARMY_STRENGTH,
  MAX_BUILDING_SLOTS,
  RECRUIT_STRENGTH,
  SIGNATURE_RECRUIT_BONUS
} from "../constants";
import { getNationBuildings, MAX_FORT_LEVEL, RESOURCE_INFO } from "../data/buildings";
import { getUnitDefinition } from "../data/units";
import { provinceDef } from "../data/world";
import { applyBuild, applyRecruit } from "../engine/actions";
import {
  armyAt,
  armyMaxStrength,
  armyStrength,
  buildingSlotsUsed,
  isAtWar,
  provincesOwnedByState,
  totalArmyStrength
} from "../engine/selectors";
import type { BuildChoice, GameState, UnitRole } from "../types";
import {
  type AiContext,
  countWars,
  defensePowerAt,
  isBorder,
  isProvinceThreatened,
  threatAgainstProvince
} from "./evaluate";
import { chooseAiRecruitRole } from "./units";

type OrderCandidate =
  | {
      kind: "recruit";
      provinceId: string;
      role: UnitRole;
      score: number;
      gold: number;
      manpower: number;
      gained: number;
      emergency: boolean;
    }
  | {
      kind: "build";
      provinceId: string;
      category: BuildChoice;
      score: number;
      gold: number;
      emergency: boolean;
    };

export function desiredArmyStrength(
  state: GameState,
  ctx: AiContext,
  options: { atWar: boolean; hasWarObjective: boolean }
): number {
  const owned = provincesOwnedByState(state, ctx.nationId).length;
  let target = owned * 2.2 + 4 + ctx.aggression * 5;
  if (options.hasWarObjective) target += 4 + ctx.aggression * 3;
  if (options.atWar) target += 5 + ctx.aggression * 5;
  // Turn surplus gold into soldiers: idle treasuries are wasted deterrence.
  const treasury = state.nations[ctx.nationId].treasury;
  const surplus = Math.max(0, treasury - 60);
  if (surplus > 0) {
    const divisor = options.atWar ? 7 : options.hasWarObjective ? 10 : 14;
    target += Math.floor(surplus / divisor);
  }
  return Math.round(target);
}

/** Greedily assigns one order per province: recruit (with a counter-aware unit role), economy, military, or fort. */
export function runAiProvinceOrders(state: GameState, ctx: AiContext): void {
  const me = ctx.nationId;
  const nation = state.nations[me];
  const owned = provincesOwnedByState(state, me);
  if (owned.length === 0) return;

  const atWar = countWars(state, me) > 0;
  const futureTarget = state.aiMemory[me].futureTarget;
  const hasWarObjective = atWar || futureTarget !== null;
  const desiredStrength = desiredArmyStrength(state, ctx, { atWar, hasWarObjective });
  const buildings = getNationBuildings(me);

  const hasThreatenedProvince = () => owned.some((id) => isProvinceThreatened(state, id, me));

  for (let iteration = 0; iteration < owned.length; iteration += 1) {
    const remainingNeed = desiredStrength - totalArmyStrength(state, me);
    const threatenedNow = hasThreatenedProvince();
    const economyCount = owned.filter((id) => state.provinces[id].economy).length;
    const militaryCount = owned.filter((id) => state.provinces[id].military).length;
    const resourceBuiltCount = owned.filter((id) => state.provinces[id].resourceBuilt).length;
    const candidates: OrderCandidate[] = [];

    for (const provinceId of owned) {
      const ps = state.provinces[provinceId];
      if (ps.orderedThisTurn) continue;
      const def = provinceDef(provinceId);
      const army = armyAt(state, provinceId);
      const slots = buildingSlotsUsed(ps);
      const isCapital = def.capitalOf === me;
      const border = isBorder(def, state);
      const threat = threatAgainstProvince(state, provinceId, me);
      const defense = defensePowerAt(state, provinceId, me);
      const threatened = threat > 0 && defense < threat * 0.95;
      const adjacentEnemyArmy = def.neighbors.some((neighborId) => {
        const neighbor = state.provinces[neighborId];
        if (neighbor.owner === "neutral" || neighbor.owner === me) return false;
        return isAtWar(state, me, neighbor.owner) && armyAt(state, neighborId) !== null;
      });

      // --- Recruit: pick the role that best counters nearby threats -----------
      const role = chooseAiRecruitRole(state, ctx, provinceId);
      const unit = getUnitDefinition(me, role);
      const signature = ps.military && buildings.military.signatureRole === role;
      const gained = RECRUIT_STRENGTH + (signature ? SIGNATURE_RECRUIT_BONUS : 0);
      const atRecruitCap =
        army !== null &&
        (armyStrength(army) + gained > MAX_ARMY_STRENGTH || armyMaxStrength(army) + gained > MAX_ARMY_STRENGTH);

      if (!atRecruitCap && nation.treasury >= unit.costGold && nation.manpower >= unit.costManpower) {
        let score = -Infinity;
        if (remainingNeed > 0) {
          score = 55 + Math.min(remainingNeed, 16) * 1.3;
          if (army === null && border) score += 4;
          if (army === null && !border) score -= 3;
          if (isCapital && hasWarObjective) score += 8;
          if (signature) score += 4;
        }
        if (threatened) {
          score = Math.max(score, 88 + (isCapital ? 8 : 0));
        }
        if (threat > 0 && defense < threat * 0.55) {
          score = Math.max(score, 104);
        }
        if (score > -Infinity) {
          candidates.push({
            kind: "recruit",
            provinceId,
            role,
            score,
            gold: unit.costGold,
            manpower: unit.costManpower,
            gained,
            emergency: threatened || (threat > 0 && defense < threat * 0.55)
          });
        }
      }

      // --- Economy building ----------------------------------------------------
      if (!ps.economy && slots < MAX_BUILDING_SLOTS) {
        const cost = buildings.economy.goldCost;
        if (nation.treasury >= cost) {
          let score = 46 + ctx.economy * 22 - (atWar ? 8 : 0) - economyCount * 5;
          if (economyCount >= 3) score -= 10;
          if (isCapital) score += 4;
          if (threatened) score -= 12;
          candidates.push({ kind: "build", provinceId, category: "economy", score, gold: cost, emergency: false });
        }
      }

      // --- Military building ---------------------------------------------------
      if (!ps.military && slots < MAX_BUILDING_SLOTS) {
        const cost = buildings.military.goldCost;
        if (nation.treasury >= cost) {
          let score =
            30 +
            ctx.economy * 10 +
            (atWar ? 9 : 0) +
            (nation.manpower < 18 ? 18 : 0) +
            (army ? 4 : 0) +
            (border ? 4 : 0) -
            militaryCount * 6;
          if (economyCount < 2) score -= 8;
          if (threatened) score += 10;
          candidates.push({ kind: "build", provinceId, category: "military", score, gold: cost, emergency: false });
        }
      }

      // --- Special resource building (extra slot, high yield, lost when captured) --
      if (def.resource && !ps.resourceBuilt) {
        const info = RESOURCE_INFO[def.resource];
        if (nation.treasury >= info.goldCost) {
          let score: number;
          if (def.resource === "gold") {
            score = 60 + ctx.economy * 22 + (isCapital ? 4 : 0) - (atWar ? 6 : 0) - (threatened ? 16 : 0) - resourceBuiltCount * 7;
          } else {
            score =
              42 +
              (nation.manpower < 24 ? 24 : 0) +
              (atWar ? 12 : 0) +
              ctx.economy * 6 +
              (isCapital ? 3 : 0) -
              (threatened ? 8 : 0) -
              resourceBuiltCount * 5;
          }
          candidates.push({ kind: "build", provinceId, category: "resource", score, gold: info.goldCost, emergency: false });
        }
      }

      // --- Fort ----------------------------------------------------------------
      if (ps.fortLevel < MAX_FORT_LEVEL && slots < MAX_BUILDING_SLOTS && (border || isCapital)) {
        const cost = buildings.fort.goldCost;
        if (nation.treasury >= cost) {
          const score =
            24 +
            ctx.caution * 22 +
            (atWar ? 12 : 0) +
            (hasWarObjective ? 8 : 0) +
            (threatened ? 28 : 0) +
            (adjacentEnemyArmy ? 14 : 0) +
            (isCapital ? 10 : 0) -
            ps.fortLevel * 9;
          candidates.push({ kind: "build", provinceId, category: "fort", score, gold: cost, emergency: threatened });
        }
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    let picked = false;
    for (const candidate of candidates) {
      if (candidate.score < 28) continue;
      if (candidate.kind === "recruit" && nation.manpower < candidate.manpower) continue;
      if (nation.treasury < candidate.gold) continue;
      const reserve = candidate.emergency ? 0 : threatenedNow ? 0 : atWar ? 10 : 20;
      if (nation.treasury - candidate.gold < reserve) continue;

      const result =
        candidate.kind === "recruit"
          ? applyRecruit(state, me, candidate.provinceId, candidate.role)
          : applyBuild(state, me, candidate.provinceId, candidate.category);
      if (!result.ok) continue;
      picked = true;
      break;
    }
    if (!picked) break;
  }
}
