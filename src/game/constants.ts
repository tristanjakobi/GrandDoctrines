import type { BuildingCategory, DifficultyId, EventKind, EventTone, TerrainId, UnitRole } from "./types";

export const SAVE_VERSION = 4;

// --- Economy -----------------------------------------------------------------
export const STARTING_TREASURY = 140;
export const STARTING_MANPOWER = 36;
export const TRADE_INCOME_BASE = 4;
export const UPKEEP_PER_STRENGTH = 4;
export const BASE_GARRISON = 1;
/** Capitals keep a permanent home guard on top of the normal garrison. */
export const CAPITAL_GUARD_BONUS = 2;
/** Capitals begin with a level-1 fort. */
export const CAPITAL_STARTING_FORT_LEVEL = 1;
/** Gold plundered when a capital is captured from its owner. */
export const CAPITAL_PLUNDER_GOLD = 15;

// --- Army rules --------------------------------------------------------------
export const MAX_BUILDING_SLOTS = 3;
export const MAX_ARMY_STRENGTH = 48;
/** Strength points added to one unit role per recruitment order. */
export const RECRUIT_STRENGTH = 4;
/** Extra strength when recruiting the signature unit in a province with a military building. */
export const SIGNATURE_RECRUIT_BONUS = 1;

// --- Diplomacy ---------------------------------------------------------------
export const NAP_DURATION_TURNS = 6;
export const TRUCE_TURNS = 2;
export const OFFER_LIFETIME_TURNS = 2;
export const AI_PLAYER_GRACE_TURNS = 3;
export const TRADE_RELATION_BONUS = 5;
export const OFFER_RELATION_BONUS = 8;

// --- Game length / victory ---------------------------------------------------
export const MAX_TURNS = 45;
export const VICTORY_VP_SHARE = 0.5;

// --- Combat ------------------------------------------------------------------
export const FORECAST_SAMPLES = 2000;

export const TERRAIN_INFO: Record<TerrainId, { name: string; defenseBonus: number; blurb: string }> = {
  plains: { name: "Plains", defenseBonus: 0, blurb: "Open farmland. No defensive bonus." },
  forest: { name: "Forest", defenseBonus: 0.15, blurb: "Dense woodland. +15% defense." },
  hills: { name: "Hills", defenseBonus: 0.25, blurb: "High ground. +25% defense." },
  mountain: { name: "Mountains", defenseBonus: 0.4, blurb: "A natural fortress. +40% defense." },
  desert: { name: "Desert", defenseBonus: 0.1, blurb: "Hard marching. +10% defense." }
};

export const UNIT_ROLE_ORDER: UnitRole[] = ["infantry", "cavalry", "ranged"];
export const BUILDING_CATEGORY_ORDER: BuildingCategory[] = ["economy", "military", "fort"];

export const DIFFICULTY_INFO: Record<
  DifficultyId,
  { name: string; label: string; blurb: string; aiIncomeMultiplier: number; aiAggressionShift: number }
> = {
  cadet: {
    name: "Cadet",
    label: "Forgiving",
    blurb: "Rival nations earn 15% less and take fewer risks. Recommended for a first campaign.",
    aiIncomeMultiplier: 0.85,
    aiAggressionShift: -0.08
  },
  "field-marshal": {
    name: "Field Marshal",
    label: "Fair fight",
    blurb: "No bonuses for anyone. Every rival plays to win with the same rules you do.",
    aiIncomeMultiplier: 1,
    aiAggressionShift: 0
  },
  grandmaster: {
    name: "Grandmaster",
    label: "Brutal",
    blurb: "Rival nations earn 15% more and press every advantage. For seasoned commanders.",
    aiIncomeMultiplier: 1.15,
    aiAggressionShift: 0.08
  }
};

export const EVENT_TONE_BY_KIND: Record<EventKind, EventTone> = {
  info: "neutral",
  battle: "war",
  capture: "good",
  diplomacy: "diplomacy",
  economy: "neutral",
  warning: "bad",
  system: "neutral"
};

export const ORDINALS = [
  "1st",
  "2nd",
  "3rd",
  "4th",
  "5th",
  "6th",
  "7th",
  "8th",
  "9th",
  "10th",
  "11th",
  "12th",
  "13th",
  "14th",
  "15th",
  "16th",
  "17th",
  "18th",
  "19th",
  "20th"
];

export function ordinalName(seq: number): string {
  return `${ORDINALS[seq - 1] ?? `${seq}th`} Army`;
}
