import type { NationId, UnitCounts, UnitDefinition, UnitRole } from "../types";

export const UNIT_ROLES: UnitRole[] = ["infantry", "cavalry", "ranged"];

export interface RoleInfo {
  role: UnitRole;
  name: string;
  beats: UnitRole;
  losesTo: UnitRole;
  shortRule: string;
  blurb: string;
  color: string;
  soft: string;
}

/**
 * Universal rock-paper-scissors cycle:
 *   Infantry beats Cavalry · Cavalry beats Ranged · Ranged beats Infantry
 * Every nation's roster follows this cycle; national units differ in names, stats, and costs.
 */
export const ROLE_INFO: Record<UnitRole, RoleInfo> = {
  infantry: {
    role: "infantry",
    name: "Infantry",
    beats: "cavalry",
    losesTo: "ranged",
    shortRule: "Beats Cavalry · Weak to Ranged",
    blurb: "Holds ground and absorbs punishment. The backbone of any garrison.",
    color: "#3f6788",
    soft: "#dfeaf2"
  },
  cavalry: {
    role: "cavalry",
    name: "Cavalry",
    beats: "ranged",
    losesTo: "infantry",
    shortRule: "Beats Ranged · Weak to Infantry",
    blurb: "Hard-hitting mobile troops that run down bows, shot, and siege lines.",
    color: "#a05f26",
    soft: "#f6e5d3"
  },
  ranged: {
    role: "ranged",
    name: "Ranged",
    beats: "infantry",
    losesTo: "cavalry",
    shortRule: "Beats Infantry · Weak to Cavalry",
    blurb: "Bows, long guns, and siege engines that shred slow infantry formations.",
    color: "#8e4a45",
    soft: "#f4dfdb"
  }
};

export const COUNTER_ADVANTAGE = 1.35;
export const COUNTER_DISADVANTAGE = 0.8;

/** Row = acting unit role, column = enemy unit role. Values are power multipliers. */
export const COUNTER_MATRIX: Record<UnitRole, Record<UnitRole, number>> = {
  infantry: { infantry: 1, cavalry: COUNTER_ADVANTAGE, ranged: COUNTER_DISADVANTAGE },
  cavalry: { infantry: COUNTER_DISADVANTAGE, cavalry: 1, ranged: COUNTER_ADVANTAGE },
  ranged: { infantry: COUNTER_ADVANTAGE, cavalry: COUNTER_DISADVANTAGE, ranged: 1 }
};

/** A neutral, balanced enemy mix used when no concrete opponent composition is known. */
export const BASELINE_COMPOSITION: UnitCounts = { infantry: 4, cavalry: 3, ranged: 3 };

/** Neutral militia and owned garrisons fight as Infantry. */
export const MILITIA_DEFENSE = 1.0;

/** 1–5 rating shown as icons instead of raw numbers. */
export function attackRatingFor(attack: number): number {
  if (attack >= 1.27) return 5;
  if (attack >= 1.17) return 4;
  if (attack >= 1.08) return 3;
  if (attack >= 0.94) return 2;
  return 1;
}

export function defenseRatingFor(defense: number): number {
  if (defense >= 1.22) return 5;
  if (defense >= 1.1) return 4;
  if (defense >= 0.98) return 3;
  if (defense >= 0.82) return 2;
  return 1;
}

function unit(
  nationId: NationId,
  role: UnitRole,
  name: string,
  blurb: string,
  attack: number,
  defense: number,
  costGold: number,
  costManpower: number
): UnitDefinition {
  return {
    id: `${nationId}-${role}`,
    nationId,
    role,
    name,
    blurb,
    attack,
    defense,
    attackRating: attackRatingFor(attack),
    defenseRating: defenseRatingFor(defense),
    costGold,
    costManpower
  };
}

/**
 * National rosters. Each nation has one unique unit in every role, with modest stat/cost
 * differences so no roster breaks the counter cycle.
 */
export const NATION_UNITS: Record<NationId, Record<UnitRole, UnitDefinition>> = {
  valoria: {
    infantry: unit("valoria", "infantry", "Men-at-Arms", "Professional crown infantry with good steel and steady nerves.", 1.0, 1.14, 21, 8),
    cavalry: unit("valoria", "cavalry", "Knights", "Heavy lances and barded warhorses. The finest shock cavalry in Elyria.", 1.3, 0.86, 26, 8),
    ranged: unit("valoria", "ranged", "Longbowmen", "Trained from boyhood to loose heavy war arrows in volleys.", 1.12, 0.82, 24, 6)
  },
  aurelia: {
    infantry: unit("aurelia", "infantry", "Pikemen", "Deep pike squares hired and drilled by the merchant republic.", 0.92, 1.24, 19, 8),
    cavalry: unit("aurelia", "cavalry", "Gendarmes", "Well-equipped lancers who charge home at a gallop.", 1.18, 0.9, 25, 8),
    ranged: unit("aurelia", "ranged", "Bombards", "Bronze siege guns that make short work of infantry and walls alike.", 1.2, 0.78, 27, 6)
  },
  krovia: {
    infantry: unit("krovia", "infantry", "Halberdiers", "Disciplined halberd formations that hold against horse and foot.", 0.94, 1.3, 22, 8),
    cavalry: unit("krovia", "cavalry", "Cataphracts", "Armoured riders built for a grinding charge rather than a swift pursuit.", 1.1, 1.0, 27, 8),
    ranged: unit("krovia", "ranged", "Mortars", "Heavy indirect-fire pieces served by the Directorate's engineer corps.", 1.12, 0.82, 25, 6)
  },
  qaresh: {
    infantry: unit("qaresh", "infantry", "Desert Spears", "Light spearmen who fight well in heat and broken ground.", 0.96, 1.12, 19, 8),
    cavalry: unit("qaresh", "cavalry", "Camel Riders", "Fast, hardy riders whose mounts unsettle horses and outrun infantry.", 1.24, 0.9, 23, 8),
    ranged: unit("qaresh", "ranged", "Horse Archers", "Mounted bowmen who harass columns and ride down slower troops.", 1.1, 0.9, 24, 6)
  },
  norlund: {
    infantry: unit("norlund", "infantry", "Shield Levies", "Free townsfolk with round shields, spears, and a stubborn streak.", 0.9, 1.18, 17, 8),
    cavalry: unit("norlund", "cavalry", "Raiders", "Light horsemen who strike fast and ask for little pay.", 1.16, 0.86, 22, 8),
    ranged: unit("norlund", "ranged", "Skirmishers", "Quick-footed javelin and bow men drawn from the northern levies.", 1.04, 0.86, 22, 6)
  }
};

export function emptyUnits(): UnitCounts {
  return { infantry: 0, cavalry: 0, ranged: 0 };
}

export function unitCounts(partial: Partial<UnitCounts> = {}): UnitCounts {
  return {
    infantry: partial.infantry ?? 0,
    cavalry: partial.cavalry ?? 0,
    ranged: partial.ranged ?? 0
  };
}

export function cloneUnits(units: UnitCounts): UnitCounts {
  return { infantry: units.infantry, cavalry: units.cavalry, ranged: units.ranged };
}

export function addUnits(a: UnitCounts, b: UnitCounts): UnitCounts {
  return {
    infantry: a.infantry + b.infantry,
    cavalry: a.cavalry + b.cavalry,
    ranged: a.ranged + b.ranged
  };
}

export function subtractUnits(a: UnitCounts, b: UnitCounts): UnitCounts {
  return {
    infantry: Math.max(0, a.infantry - b.infantry),
    cavalry: Math.max(0, a.cavalry - b.cavalry),
    ranged: Math.max(0, a.ranged - b.ranged)
  };
}

export function totalUnits(units: UnitCounts): number {
  return units.infantry + units.cavalry + units.ranged;
}

export function unitsAreEmpty(units: UnitCounts): boolean {
  return totalUnits(units) <= 0;
}

export function getNationUnits(nationId: NationId): Record<UnitRole, UnitDefinition> {
  return NATION_UNITS[nationId];
}

export function getUnitDefinition(nationId: NationId, role: UnitRole): UnitDefinition {
  return NATION_UNITS[nationId][role];
}

export function unitShare(units: UnitCounts, role: UnitRole): number {
  const total = totalUnits(units);
  return total > 0 ? units[role] / total : 0;
}

/**
 * Expected counter multiplier for one role against a (possibly mixed) enemy.
 * A pure counter matchup is 1.35; a pure bad matchup is 0.8; mixed enemies average out.
 */
export function weightedCounter(role: UnitRole, enemyUnits: UnitCounts): number {
  const total = totalUnits(enemyUnits);
  if (total <= 0) return 1;
  let score = 0;
  for (const enemyRole of UNIT_ROLES) {
    score += (enemyUnits[enemyRole] / total) * COUNTER_MATRIX[role][enemyRole];
  }
  return score;
}

/** Total attack power of a nation's units against a specific enemy composition (counters included). */
export function effectiveAttackPower(nationId: NationId, attackerUnits: UnitCounts, defenderUnits: UnitCounts): number {
  let power = 0;
  for (const role of UNIT_ROLES) {
    const count = attackerUnits[role];
    if (count <= 0) continue;
    const def = NATION_UNITS[nationId][role];
    power += count * def.attack * weightedCounter(role, defenderUnits);
  }
  return power;
}

/**
 * Total defense power of a nation's units against a specific attacker composition.
 * Pass `null` for neutral militia (all Infantry, defense 1.0).
 */
export function effectiveDefensePower(
  nationId: NationId | null,
  defenderUnits: UnitCounts,
  attackerUnits: UnitCounts
): number {
  let power = 0;
  for (const role of UNIT_ROLES) {
    const count = defenderUnits[role];
    if (count <= 0) continue;
    const defenseStat = nationId === null ? MILITIA_DEFENSE : NATION_UNITS[nationId][role].defense;
    power += count * defenseStat * weightedCounter(role, attackerUnits);
  }
  return power;
}

/**
 * Splits `amount` whole strength points across roles in proportion to `units`, using
 * largest-remainder rounding. `amount` is clamped to [0, totalUnits(units)].
 */
export function splitUnitsProportionally(units: UnitCounts, amount: number): UnitCounts {
  const total = totalUnits(units);
  const clamped = Math.max(0, Math.min(total, Math.round(amount)));
  const result = emptyUnits();
  if (clamped <= 0 || total <= 0) return result;
  if (clamped >= total) return cloneUnits(units);

  const raw = UNIT_ROLES.map((role) => ({ role, exact: (units[role] * clamped) / total }));
  let assigned = 0;
  for (const entry of raw) {
    const floor = Math.min(units[entry.role], Math.floor(entry.exact));
    result[entry.role] = floor;
    assigned += floor;
  }
  const remainders = raw
    .map((entry) => ({ role: entry.role, remainder: entry.exact - Math.floor(entry.exact) }))
    .sort((a, b) => b.remainder - a.remainder);
  let index = 0;
  while (assigned < clamped && index < remainders.length * 3) {
    const role = remainders[index % remainders.length].role;
    if (result[role] < units[role]) {
      result[role] += 1;
      assigned += 1;
    }
    index += 1;
  }
  return result;
}

/** Keeps at most `cap` strength points, proportionally across roles. */
export function capUnits(units: UnitCounts, cap: number): UnitCounts {
  const total = totalUnits(units);
  if (total <= cap) return cloneUnits(units);
  return splitUnitsProportionally(units, cap);
}

/** Combines two armies' units and caps while keeping maxUnits >= units for every role. */
export function combineArmyUnits(
  unitsA: UnitCounts,
  maxA: UnitCounts,
  unitsB: UnitCounts,
  maxB: UnitCounts,
  cap: number
): { units: UnitCounts; maxUnits: UnitCounts } {
  const rawUnits = addUnits(unitsA, unitsB);
  const rawMax = addUnits(maxA, maxB);
  if (totalUnits(rawUnits) <= cap && totalUnits(rawMax) <= cap) {
    return { units: rawUnits, maxUnits: rawMax };
  }
  // The role capacity is the combined maximum trimmed proportionally to the cap.
  const maxUnits = capUnits(rawMax, cap);
  const units = unitCounts({
    infantry: Math.min(rawUnits.infantry, maxUnits.infantry),
    cavalry: Math.min(rawUnits.cavalry, maxUnits.cavalry),
    ranged: Math.min(rawUnits.ranged, maxUnits.ranged)
  });
  return { units, maxUnits };
}
