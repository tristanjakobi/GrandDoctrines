import {
  CAPITAL_STARTING_FORT_LEVEL,
  SAVE_VERSION,
  STARTING_MANPOWER,
  STARTING_TREASURY
} from "../constants";
import { INITIAL_RELATIONS, NATIONS, NATION_IDS, NATION_LIST } from "../data/nations";
import { unitCounts } from "../data/units";
import { PROVINCE_IDS, provinceDef } from "../data/world";
import type {
  AiMemory,
  Army,
  DifficultyId,
  GameState,
  NationId,
  NationState,
  ProvinceState,
  RelationState
} from "../types";
import { addEvent } from "./events";
import { hashSeed } from "./rng";
import { relationKey } from "./selectors";

export interface CreateGameOptions {
  playerNation: NationId;
  difficulty: DifficultyId;
  tutorial: boolean;
  seed?: number;
}

/** Starting role mixes for a nation's three armies, all within the universal counter cycle. */
const STARTING_COMPOSITIONS = [
  { infantry: 4, cavalry: 2, ranged: 2 }, // 1st Army, capital guard (8)
  { infantry: 2, cavalry: 2, ranged: 2 }, // 2nd Army (6)
  { infantry: 3, cavalry: 1, ranged: 1 } // 3rd Army (5)
];

function createInitialNations(): Record<NationId, NationState> {
  const nations = {} as Record<NationId, NationState>;
  for (const nationId of NATION_IDS) {
    nations[nationId] = {
      id: nationId,
      alive: true,
      treasury: STARTING_TREASURY,
      manpower: STARTING_MANPOWER,
      // Armies 1–3 are created below, so the next newly mustered army is the 4th.
      armySeq: 4
    };
  }
  return nations;
}

function createInitialProvinces(): Record<string, ProvinceState> {
  const provinces: Record<string, ProvinceState> = {};
  for (const id of PROVINCE_IDS) {
    const def = provinceDef(id);
    provinces[id] = {
      owner: def.owner,
      economy: false,
      military: false,
      fortLevel: def.capitalOf ? CAPITAL_STARTING_FORT_LEVEL : 0,
      resourceBuilt: false,
      militia: def.owner === "neutral" ? def.militia : 0,
      orderedThisTurn: false,
      capturedThisTurn: false
    };
  }
  return provinces;
}

function createInitialRelations(): Record<string, RelationState> {
  const relations: Record<string, RelationState> = {};
  for (let i = 0; i < NATION_IDS.length; i += 1) {
    for (let j = i + 1; j < NATION_IDS.length; j += 1) {
      const [a, b] = [NATION_IDS[i], NATION_IDS[j]].sort() as [NationId, NationId];
      const key = relationKey(a, b);
      relations[key] = {
        a,
        b,
        atWar: false,
        relations: INITIAL_RELATIONS[key] ?? 0,
        trade: false,
        nonAggressionUntilTurn: 0,
        truceUntilTurn: 0,
        warStartTurn: null
      };
    }
  }
  return relations;
}

function createInitialArmies(): Record<string, Army> {
  const armies: Record<string, Army> = {};
  const names = ["1st", "2nd", "3rd"];
  for (const nation of NATION_LIST) {
    const entries: Array<{ provinceId: string; strength: number }> = [
      { provinceId: nation.capitalProvinceId, strength: 8 },
      ...nation.startingArmyProvinces
    ];
    entries.forEach((entry, index) => {
      const seq = index + 1;
      const id = `army-${nation.id}-${seq}`;
      let composition = STARTING_COMPOSITIONS[index] ?? STARTING_COMPOSITIONS[2];
      // Keep compositions consistent with the configured starting strengths.
      const sum = composition.infantry + composition.cavalry + composition.ranged;
      if (sum !== entry.strength) {
        composition = {
          infantry: entry.strength - 2,
          cavalry: 1,
          ranged: 1
        };
      }
      armies[id] = {
        id,
        nationId: nation.id,
        name: `${names[index] ?? `${seq}th`} Army`,
        provinceId: entry.provinceId,
        units: unitCounts(composition),
        maxUnits: unitCounts(composition),
        movesLeft: 1,
        attackedThisTurn: false
      };
    });
  }
  return armies;
}

function createInitialAiMemory(): Record<NationId, AiMemory> {
  const memory = {} as Record<NationId, AiMemory>;
  for (const nationId of NATION_IDS) {
    memory[nationId] = { warTarget: null, futureTarget: null };
  }
  return memory;
}

export function createGame(options: CreateGameOptions): GameState {
  const seed = (options.seed ?? hashSeed(Date.now(), Math.random())) >>> 0;
  const state: GameState = {
    version: SAVE_VERSION,
    seed,
    rngState: seed | 0,
    turn: 1,
    playerNation: options.playerNation,
    difficulty: options.difficulty,
    status: "playing",
    winner: null,
    winReason: null,
    nations: createInitialNations(),
    provinces: createInitialProvinces(),
    armies: createInitialArmies(),
    relations: createInitialRelations(),
    pendingOffers: [],
    offerCooldowns: {},
    nextOfferSeq: 1,
    nextEventSeq: 1,
    log: [],
    lastReport: null,
    aiMemory: createInitialAiMemory(),
    tutorial: {
      active: options.tutorial,
      movedArmy: false,
      recruited: false,
      built: false,
      endedTurn: false,
      completed: !options.tutorial
    },
    stats: {
      battlesWon: 0,
      battlesLost: 0,
      provincesCaptured: 0,
      goldSpent: 0,
      recruits: 0,
      buildingsBuilt: 0
    }
  };

  addEvent(state, {
    kind: "system",
    tone: "neutral",
    text: `The banners are raised. ${NATIONS[options.playerNation].name} takes command.`,
    nationId: options.playerNation,
    headline: false
  });

  return state;
}

export function isValidNationId(value: unknown): value is NationId {
  return typeof value === "string" && (NATION_IDS as string[]).includes(value);
}
