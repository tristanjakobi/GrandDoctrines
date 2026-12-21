import type { BuildingCategory, BuildingDefinition, NationId, OwnerId, SpecialResource } from "../types";
import { getUnitDefinition } from "./units";

export const BUILDING_CATEGORIES: BuildingCategory[] = ["economy", "military", "fort"];
export const MAX_FORT_LEVEL = 2;
export const DEFAULT_FORT_DEFENSE_PER_LEVEL = 0.15;

export interface ResourceInfo {
  resource: SpecialResource;
  /** Name of the resource itself, shown on the map and in province details. */
  name: string;
  /** Building that can be raised on top of the resource by whoever owns the province. */
  buildingName: string;
  /** One-line yield used on compact cards. */
  short: string;
  blurb: string;
  effectLabels: string[];
  goldCost: number;
  goldPerTurn?: number;
  manpowerPerTurn?: number;
}

/**
 * Special resources. A province with a resource gets one extra building slot that only works
 * for this building, yields far more than a normal building, and is destroyed if the province is captured.
 */
export const RESOURCE_INFO: Record<SpecialResource, ResourceInfo> = {
  gold: {
    resource: "gold",
    name: "Gold Lode",
    buildingName: "Gold Mine",
    short: "+12 gold/turn",
    blurb: "A rich vein of gold.",
    effectLabels: ["+12 gold per turn", "Destroyed if captured"],
    goldCost: 50,
    goldPerTurn: 12
  },
  manpower: {
    resource: "manpower",
    name: "Muster Grounds",
    buildingName: "War Camp",
    short: "+8 manpower/turn",
    blurb: "Recruits flock to the banners.",
    effectLabels: ["+8 manpower per turn", "Destroyed if captured"],
    goldCost: 45,
    manpowerPerTurn: 8
  }
};

export const BUILDING_CATEGORY_INFO: Record<BuildingCategory, { name: string; blurb: string }> = {
  economy: { name: "Economy", blurb: "Raises the gold this province sends to your treasury every turn." },
  military: { name: "Military", blurb: "Supplies manpower, speeds reinforcement, and trains this nation's signature unit." },
  fort: { name: "Fortification", blurb: "Multiplies the defense of every army and garrison in this province." }
};

interface BuildingInput {
  nationId: NationId;
  category: BuildingCategory;
  name: string;
  blurb: string;
  goldCost: number;
  goldPerTurn?: number;
  manpowerPerTurn?: number;
  reinforceBonus?: number;
  signatureRole?: BuildingDefinition["signatureRole"];
  recruitBonus?: number;
  defensePerLevel?: number;
}

function building(input: BuildingInput): BuildingDefinition {
  const labels: string[] = [];
  if (input.goldPerTurn) labels.push(`+${input.goldPerTurn} gold per turn`);
  if (input.manpowerPerTurn) labels.push(`+${input.manpowerPerTurn} manpower per turn`);
  if (input.reinforceBonus) labels.push(`+${input.reinforceBonus} reinforcement in this province`);
  if (input.signatureRole && input.recruitBonus) {
    const unitName = getUnitDefinition(input.nationId, input.signatureRole).name;
    labels.push(`${unitName} recruited here gain +${input.recruitBonus} strength`);
  }
  if (input.defensePerLevel) labels.push(`+${Math.round(input.defensePerLevel * 100)}% defense per level (max ${MAX_FORT_LEVEL})`);
  return {
    id: `${input.nationId}-${input.category}`,
    nationId: input.nationId,
    category: input.category,
    name: input.name,
    blurb: input.blurb,
    effectLabels: labels,
    goldCost: input.goldCost,
    goldPerTurn: input.goldPerTurn,
    manpowerPerTurn: input.manpowerPerTurn,
    reinforceBonus: input.reinforceBonus,
    signatureRole: input.signatureRole,
    recruitBonus: input.recruitBonus,
    defensePerLevel: input.defensePerLevel
  };
}

/**
 * Three unique buildings per nation, one in each category:
 *  - economy: +4 gold per turn (costs vary 42–46)
 *  - military: manpower, +1 reinforcement, and +1 strength for the nation's signature unit (costs 34–40)
 *  - fort: +15–17% defense per level, up to level 2 (costs 28–32)
 */
export const NATION_BUILDINGS: Record<NationId, Record<BuildingCategory, BuildingDefinition>> = {
  valoria: {
    economy: building({
      nationId: "valoria",
      category: "economy",
      name: "Crown Treasury",
      blurb: "A royal exchequer that never misses a levy.",
      goldCost: 45,
      goldPerTurn: 4
    }),
    military: building({
      nationId: "valoria",
      category: "military",
      name: "Knight's Chapter",
      blurb: "Stables, armourers, and squires for the crown's heavy horse.",
      goldCost: 38,
      manpowerPerTurn: 3,
      reinforceBonus: 1,
      signatureRole: "cavalry",
      recruitBonus: 1
    }),
    fort: building({
      nationId: "valoria",
      category: "fort",
      name: "Royal Bastion",
      blurb: "Thick curtain walls and royal gun platforms.",
      goldCost: 30,
      defensePerLevel: 0.15
    })
  },
  aurelia: {
    economy: building({
      nationId: "aurelia",
      category: "economy",
      name: "Golden Bourse",
      blurb: "Merchants, moneylenders, and a very efficient tax farm.",
      goldCost: 42,
      goldPerTurn: 4
    }),
    military: building({
      nationId: "aurelia",
      category: "military",
      name: "Bombard Foundry",
      blurb: "Bronze guns cast to order for the republic's siege trains.",
      goldCost: 40,
      manpowerPerTurn: 2,
      reinforceBonus: 1,
      signatureRole: "ranged",
      recruitBonus: 1
    }),
    fort: building({
      nationId: "aurelia",
      category: "fort",
      name: "Star Fort",
      blurb: "Angled bastions designed to sweep every approach with shot.",
      goldCost: 32,
      defensePerLevel: 0.16
    })
  },
  krovia: {
    economy: building({
      nationId: "krovia",
      category: "economy",
      name: "Iron Works",
      blurb: "State-owned furnaces that arm the Directorate and fill its coffers.",
      goldCost: 46,
      goldPerTurn: 4
    }),
    military: building({
      nationId: "krovia",
      category: "military",
      name: "Halberd School",
      blurb: "Drill yards where recruits learn to hold a line with the halberd.",
      goldCost: 36,
      manpowerPerTurn: 3,
      reinforceBonus: 1,
      signatureRole: "infantry",
      recruitBonus: 1
    }),
    fort: building({
      nationId: "krovia",
      category: "fort",
      name: "Mountain Keep",
      blurb: "Engineered stonework that turns any ridge into a fortress.",
      goldCost: 28,
      defensePerLevel: 0.17
    })
  },
  qaresh: {
    economy: building({
      nationId: "qaresh",
      category: "economy",
      name: "Caravanserai",
      blurb: "Walled trading courts where caravans rest, water, and pay tolls.",
      goldCost: 43,
      goldPerTurn: 4
    }),
    military: building({
      nationId: "qaresh",
      category: "military",
      name: "Camel Lines",
      blurb: "Breeding corrals and remount posts for the League's swift columns.",
      goldCost: 36,
      manpowerPerTurn: 3,
      reinforceBonus: 1,
      signatureRole: "cavalry",
      recruitBonus: 1
    }),
    fort: building({
      nationId: "qaresh",
      category: "fort",
      name: "Sand Citadel",
      blurb: "Mud-brick walls and shaded cisterns that defy a desert siege.",
      goldCost: 30,
      defensePerLevel: 0.15
    })
  },
  norlund: {
    economy: building({
      nationId: "norlund",
      category: "economy",
      name: "Fishery Guild",
      blurb: "Salt fish, timber, and sound bookkeeping keep the Concord solvent.",
      goldCost: 42,
      goldPerTurn: 4
    }),
    military: building({
      nationId: "norlund",
      category: "military",
      name: "Muster Field",
      blurb: "A village green with a drill sergeant and a very long roll.",
      goldCost: 34,
      manpowerPerTurn: 4,
      reinforceBonus: 1,
      signatureRole: "infantry",
      recruitBonus: 1
    }),
    fort: building({
      nationId: "norlund",
      category: "fort",
      name: "Watchtower",
      blurb: "Stout timber-and-stone towers guarding the northern passes.",
      goldCost: 28,
      defensePerLevel: 0.15
    })
  }
};

export function getNationBuildings(nationId: NationId): Record<BuildingCategory, BuildingDefinition> {
  return NATION_BUILDINGS[nationId];
}

export function getBuildingDefinition(nationId: NationId, category: BuildingCategory): BuildingDefinition {
  return NATION_BUILDINGS[nationId][category];
}

export function getFortDefensePerLevel(owner: OwnerId): number {
  if (owner === "neutral") return DEFAULT_FORT_DEFENSE_PER_LEVEL;
  return getBuildingDefinition(owner, "fort").defensePerLevel ?? DEFAULT_FORT_DEFENSE_PER_LEVEL;
}
