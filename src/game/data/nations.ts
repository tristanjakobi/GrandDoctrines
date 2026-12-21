import type { NationDefinition, NationId, OwnerId } from "../types";

export const NATION_IDS: NationId[] = ["valoria", "aurelia", "krovia", "qaresh", "norlund"];

export const NEUTRAL_OWNER: OwnerId = "neutral";
export const NEUTRAL_NAME = "Free Provinces";
export const NEUTRAL_COLOR = "#b9aa8c";
export const NEUTRAL_COLOR_DARK = "#6e634f";
export const NEUTRAL_COLOR_LIGHT = "#e8dfcc";

export const NATIONS: Record<NationId, NationDefinition> = {
  valoria: {
    id: "valoria",
    name: "Valorian Crown",
    shortName: "Valoria",
    adjective: "Valorian",
    leader: "Queen Maelis IV",
    color: "#3f6ea8",
    colorDark: "#27476f",
    colorLight: "#a9c4e2",
    emblem: "crown",
    setupBlurb:
      "The old martial monarchy of the north-west. Valorian armies field the finest heavy cavalry in Elyria, trained in the stables of the Knight's Chapter.",
    playstyle: "Aggressive conquest. Knights hit hardest when they pick the right target.",
    difficulty: "Beginner",
    signatureRole: "cavalry",
    capitalProvinceId: "aldenmark",
    startingArmyProvinces: [
      { provinceId: "fairwood", strength: 6 },
      { provinceId: "highcliff", strength: 5 }
    ],
    personality: { aggression: 0.9, caution: 0.25, economy: 0.45, diplomacy: 0.35 }
  },
  aurelia: {
    id: "aurelia",
    name: "Aurelian Republic",
    shortName: "Aurelia",
    adjective: "Aurelian",
    leader: "Chancellor Renata Voss",
    color: "#c25b46",
    colorDark: "#7e362a",
    colorLight: "#edb6a7",
    emblem: "scale",
    setupBlurb:
      "A merchant republic grown rich on southern trade. Aurelian Pikemen hold the line while Bombards cast in the republic's foundries break the enemy.",
    playstyle: "Economic powerhouse. Build early, out-produce rivals, and blast them apart with Bombards.",
    difficulty: "Beginner",
    signatureRole: "ranged",
    capitalProvinceId: "solmere",
    startingArmyProvinces: [
      { provinceId: "rosella", strength: 6 },
      { provinceId: "goldvale", strength: 5 }
    ],
    personality: { aggression: 0.35, caution: 0.65, economy: 0.95, diplomacy: 0.8 }
  },
  krovia: {
    id: "krovia",
    name: "Krovian Directorate",
    shortName: "Krovia",
    adjective: "Krovian",
    leader: "Director Anton Varek",
    color: "#6f5ba1",
    colorDark: "#46386c",
    colorLight: "#c5b7e6",
    emblem: "shield",
    setupBlurb:
      "A soldier-state forged in mountain passes. Krovian Halberdiers and Cataphracts are drilled to outlast any invader behind their Mountain Keeps.",
    playstyle: "Defensive fortress. Bleed attackers on your walls, then counter-punch with veteran troops.",
    difficulty: "Intermediate",
    signatureRole: "infantry",
    capitalProvinceId: "dravik",
    startingArmyProvinces: [
      { provinceId: "karsk", strength: 6 },
      { provinceId: "volgrad", strength: 5 }
    ],
    personality: { aggression: 0.65, caution: 0.7, economy: 0.5, diplomacy: 0.45 }
  },
  qaresh: {
    id: "qaresh",
    name: "Qareshi League",
    shortName: "Qaresh",
    adjective: "Qareshi",
    leader: "Prince-Regent Idris",
    color: "#c58b33",
    colorDark: "#7f581c",
    colorLight: "#efd096",
    emblem: "sun",
    setupBlurb:
      "A league of desert cities bound by caravan roads. Qareshi Camel Riders and Horse Archers run rings around slower armies, while Caravanserais fill the league's treasury.",
    playstyle: "Mobile traders. Sign trade pacts, strike with swift cavalry, and out-maneuver rivals.",
    difficulty: "Advanced",
    signatureRole: "cavalry",
    capitalProvinceId: "azmar",
    startingArmyProvinces: [
      { provinceId: "qasr", strength: 6 },
      { provinceId: "samara", strength: 5 }
    ],
    personality: { aggression: 0.75, caution: 0.4, economy: 0.65, diplomacy: 0.75 }
  },
  norlund: {
    id: "norlund",
    name: "Norlund Concord",
    shortName: "Norlund",
    adjective: "Norlish",
    leader: "First Speaker Astrid Hale",
    color: "#2f8a82",
    colorDark: "#1c5853",
    colorLight: "#9dd8d2",
    emblem: "banner",
    setupBlurb:
      "A compact of free northern towns with a deep well of ordinary people ready to defend it. Norlish Shield Levies are cheap, stubborn, and numerous.",
    playstyle: "People's army. Swarm the map with inexpensive Shield Levies and Raiders.",
    difficulty: "Intermediate",
    signatureRole: "infantry",
    capitalProvinceId: "norhaven",
    startingArmyProvinces: [
      { provinceId: "ostmark", strength: 6 },
      { provinceId: "hildal", strength: 5 }
    ],
    personality: { aggression: 0.5, caution: 0.55, economy: 0.6, diplomacy: 0.65 }
  }
};

export const NATION_LIST: NationDefinition[] = NATION_IDS.map((id) => NATIONS[id]);

/** Initial diplomatic temperature between each pair of great powers. */
export const INITIAL_RELATIONS: Partial<Record<string, number>> = {
  "aurelia__valoria": -5,
  "krovia__valoria": -20,
  "krovia__norlund": -10,
  "aurelia__qaresh": 15,
  "krovia__qaresh": 5,
  "norlund__valoria": 10,
  "norlund__qaresh": -5
};

export function nationName(owner: OwnerId): string {
  return owner === "neutral" ? NEUTRAL_NAME : NATIONS[owner].name;
}

export function nationShortName(owner: OwnerId): string {
  return owner === "neutral" ? "Free Provinces" : NATIONS[owner].shortName;
}

export function nationColor(owner: OwnerId): string {
  return owner === "neutral" ? NEUTRAL_COLOR : NATIONS[owner].color;
}

export function nationColorDark(owner: OwnerId): string {
  return owner === "neutral" ? NEUTRAL_COLOR_DARK : NATIONS[owner].colorDark;
}

export function nationColorLight(owner: OwnerId): string {
  return owner === "neutral" ? NEUTRAL_COLOR_LIGHT : NATIONS[owner].colorLight;
}
