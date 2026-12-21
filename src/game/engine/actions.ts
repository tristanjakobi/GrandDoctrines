import {
  CAPITAL_PLUNDER_GOLD,
  MAX_ARMY_STRENGTH,
  MAX_BUILDING_SLOTS,
  RECRUIT_STRENGTH,
  SIGNATURE_RECRUIT_BONUS,
  ordinalName
} from "../constants";
import {
  BUILDING_CATEGORIES,
  MAX_FORT_LEVEL,
  RESOURCE_INFO,
  getBuildingDefinition,
  getNationBuildings
} from "../data/buildings";
import { NATIONS, NATION_IDS, nationShortName } from "../data/nations";
import {
  cloneUnits,
  combineArmyUnits,
  getUnitDefinition,
  splitUnitsProportionally,
  subtractUnits,
  totalUnits,
  unitCounts
} from "../data/units";
import { VICTORY_VP_REQUIRED, provinceDef } from "../data/world";
import type {
  Army,
  BuildChoice,
  DiplomacyAction,
  GameState,
  NationId,
  OfferKind,
  PendingOffer,
  UnitCounts,
  UnitRole
} from "../types";
import { resolveRealBattle } from "./combat";
import {
  cancelAllAgreementsForDeadNation,
  createOffer,
  declareWar,
  evaluateNapOffer,
  evaluatePeaceOffer,
  evaluateTradeOffer,
  makePeace,
  offerCooldownKey,
  signNonAggressionPact,
  signTradePact
} from "./diplomacy";
import { addEvent } from "./events";
import {
  areTradePartners,
  armyAt,
  armyMaxStrength,
  armyStrength,
  attackBlockReason,
  buildingSlotsUsed,
  getArmy,
  getVictoryPoints,
  isAtWar,
  provincesOwnedByState,
  standings
} from "./selectors";

export interface ActionOutcome {
  ok: boolean;
  error?: string;
  message?: string;
}

const ok = (message?: string): ActionOutcome => ({ ok: true, message });
const fail = (error: string): ActionOutcome => ({ ok: false, error });

function isPlaying(state: GameState): boolean {
  return state.status === "playing";
}

function requireAliveNation(state: GameState, nationId: NationId): ActionOutcome | null {
  if (!isPlaying(state)) return fail("The campaign has already ended.");
  if (!state.nations[nationId]?.alive) return fail("That nation no longer exists.");
  return null;
}

// --- Army helpers -------------------------------------------------------------

function removeArmy(state: GameState, armyId: string): void {
  delete state.armies[armyId];
}

function createArmy(
  state: GameState,
  nationId: NationId,
  provinceId: string,
  units: UnitCounts,
  maxUnits: UnitCounts = units
): Army {
  const nation = state.nations[nationId];
  const seq = nation.armySeq;
  nation.armySeq += 1;
  const army: Army = {
    id: `army-${nationId}-${seq}`,
    nationId,
    name: ordinalName(seq),
    provinceId,
    units: cloneUnits(units),
    maxUnits: cloneUnits(maxUnits),
    movesLeft: 1,
    attackedThisTurn: false
  };
  state.armies[army.id] = army;
  return army;
}

export function spawnArmyAt(
  state: GameState,
  nationId: NationId,
  provinceId: string,
  units: UnitCounts,
  name?: string
): Army {
  const army = createArmy(state, nationId, provinceId, units);
  if (name) army.name = name;
  return army;
}

// --- Movement -----------------------------------------------------------------

export function applyMoveArmy(
  state: GameState,
  nationId: NationId,
  armyId: string,
  toProvinceId: string
): ActionOutcome {
  const guard = requireAliveNation(state, nationId);
  if (guard) return guard;

  const army = getArmy(state, armyId);
  if (!army || army.nationId !== nationId) return fail("That army does not exist.");
  if (army.movesLeft <= 0) return fail(`${army.name} has already acted this turn.`);
  if (army.provinceId === toProvinceId) return fail("That army is already there.");
  const from = provinceDef(army.provinceId);
  const to = provinceDef(toProvinceId);
  if (!from.neighbors.includes(toProvinceId)) return fail(`${to.name} is not adjacent to ${from.name}.`);

  const toState = state.provinces[toProvinceId];
  if (toState.owner !== nationId) {
    return fail(`${to.name} is not yours. Use Attack to take it.`);
  }
  const occupant = armyAt(state, toProvinceId);
  if (occupant && occupant.nationId !== nationId) return fail("An enemy army blocks that province.");

  army.movesLeft -= 1;

  if (occupant && occupant.id !== army.id) {
    // Merge into the army already stationed at the destination, capping at the army limit.
    const truncated = armyStrength(occupant) + armyStrength(army) > MAX_ARMY_STRENGTH;
    const merged = combineArmyUnits(occupant.units, occupant.maxUnits, army.units, army.maxUnits, MAX_ARMY_STRENGTH);
    occupant.units = merged.units;
    occupant.maxUnits = merged.maxUnits;
    occupant.movesLeft = Math.min(occupant.movesLeft, army.movesLeft);
    occupant.attackedThisTurn = occupant.attackedThisTurn || army.attackedThisTurn;
    removeArmy(state, army.id);
    if (nationId === state.playerNation) state.tutorial.movedArmy = true;
    return ok(
      `${army.name} merged into ${occupant.name} at ${to.name} (strength ${armyStrength(occupant)}${truncated ? `, capped at ${MAX_ARMY_STRENGTH}` : ""}).`
    );
  }

  army.provinceId = toProvinceId;
  if (nationId === state.playerNation) state.tutorial.movedArmy = true;
  return ok(`${army.name} marches to ${to.name}.`);
}

// --- Conquest, elimination & victory ------------------------------------------

/**
 * A nation is knocked out only when it controls no provinces at all.
 * Losing a capital is a heavy blow (3 VP and a gold plunder for the capturer), not an instant defeat.
 */
function handleElimination(state: GameState, victim: NationId, conqueror: NationId | null): void {
  if (!state.nations[victim]?.alive) return;
  if (provincesOwnedByState(state, victim).length > 0) return;

  const victimDef = NATIONS[victim];
  const fallbackLeader = standings(state).find((row) => row.alive && row.nationId !== victim)?.nationId ?? null;

  for (const army of Object.values(state.armies)) {
    if (army.nationId === victim) removeArmy(state, army.id);
  }
  state.nations[victim].alive = false;
  state.nations[victim].treasury = 0;
  cancelAllAgreementsForDeadNation(state, victim);

  for (const other of NATION_IDS) {
    const memory = state.aiMemory[other];
    if (memory.warTarget === victim) memory.warTarget = null;
    if (memory.futureTarget === victim) memory.futureTarget = null;
  }
  state.aiMemory[victim].warTarget = null;
  state.aiMemory[victim].futureTarget = null;

  if (victim === state.playerNation) {
    state.status = "lost";
    state.winner = state.winner ?? conqueror ?? fallbackLeader;
    state.winReason = "eliminated";
    addEvent(state, {
      kind: "capture",
      tone: "bad",
      text: "Your last province has fallen. Your nation is no more.",
      nationId: conqueror ?? undefined,
      headline: true
    });
    return;
  }

  addEvent(state, {
    kind: "capture",
    tone: "war",
    text: `${victimDef.name} has been wiped off the map${conqueror ? ` by ${NATIONS[conqueror].shortName}` : ""}.`,
    nationId: conqueror ?? undefined,
    headline: true
  });
}

/** Checks every victory/defeat condition and updates state.status. */
export function checkVictory(state: GameState): void {
  if (state.status !== "playing") return;
  const playerId = state.playerNation;
  const player = state.nations[playerId];

  if (player.alive && getVictoryPoints(state, playerId) >= VICTORY_VP_REQUIRED) {
    state.status = "won";
    state.winner = playerId;
    state.winReason = "victory-points";
    addEvent(state, {
      kind: "system",
      tone: "good",
      text: `Victory! ${NATIONS[playerId].name} controls ${VICTORY_VP_REQUIRED} Victory Points.`,
      nationId: playerId,
      headline: true
    });
    return;
  }

  const livingRivals = NATION_IDS.filter((id) => id !== playerId && state.nations[id].alive);

  for (const rival of livingRivals) {
    if (getVictoryPoints(state, rival) >= VICTORY_VP_REQUIRED) {
      state.status = "lost";
      state.winner = rival;
      state.winReason = "rival-victory";
      addEvent(state, {
        kind: "system",
        tone: "bad",
        text: `${NATIONS[rival].name} has seized ${VICTORY_VP_REQUIRED} Victory Points and won the war for Elyria.`,
        nationId: rival,
        headline: true
      });
      return;
    }
  }

  if (!player.alive) {
    state.status = "lost";
    state.winner = state.winner ?? livingRivals[0] ?? null;
    state.winReason = "eliminated";
    return;
  }

  if (livingRivals.length === 0) {
    state.status = "won";
    state.winner = playerId;
    state.winReason = "victory-points";
    addEvent(state, {
      kind: "system",
      tone: "good",
      text: `Victory! Every rival has been wiped off the map. ${NATIONS[playerId].name} rules Elyria alone.`,
      nationId: playerId,
      headline: true
    });
  }
}

export function applyAttack(
  state: GameState,
  nationId: NationId,
  armyId: string,
  targetProvinceId: string
): ActionOutcome {
  const guard = requireAliveNation(state, nationId);
  if (guard) return guard;

  const army = getArmy(state, armyId);
  if (!army || army.nationId !== nationId) return fail("That army does not exist.");
  if (army.movesLeft <= 0) return fail(`${army.name} has already acted this turn.`);

  const from = provinceDef(army.provinceId);
  const targetDef = provinceDef(targetProvinceId);
  if (!from.neighbors.includes(targetProvinceId)) {
    return fail(`${targetDef.name} is not adjacent to ${from.name}.`);
  }
  const targetState = state.provinces[targetProvinceId];
  if (targetState.owner === nationId) return fail(`${targetDef.name} is already yours.`);
  if (army.attackedThisTurn) return fail(`${army.name} has already attacked this turn.`);

  const block = attackBlockReason(state, nationId, targetProvinceId);
  if (block) return fail(block);

  const oldOwner = targetState.owner;
  const isPlayer = nationId === state.playerNation;
  let declaredWarOn: NationId | null = null;
  if (oldOwner !== "neutral" && !isAtWar(state, nationId, oldOwner)) {
    const declaration = declareWar(state, nationId, oldOwner);
    if (!declaration.ok) return fail(declaration.error ?? "War could not be declared.");
    declaredWarOn = oldOwner;
  }

  army.movesLeft -= 1;
  army.attackedThisTurn = true;

  const oldOwnerLabel = oldOwner === "neutral" ? "the Free Provinces" : NATIONS[oldOwner].shortName;
  const fallenNation = targetDef.capitalOf;
  const wasCapital = fallenNation !== null && oldOwner === fallenNation;

  const battle = resolveRealBattle(state, army, targetProvinceId);
  const outcome = battle.outcome;
  const defenderArmy = armyAt(state, targetProvinceId);
  const attackerStrengthBefore = totalUnits(army.units);
  const attackerLoss = attackerStrengthBefore - outcome.attackerLeft;

  if (outcome.attackerWon) {
    // Distribute attacker casualties across roles, then occupy the province.
    army.units = subtractUnits(army.units, splitUnitsProportionally(army.units, attackerLoss));
    army.provinceId = targetProvinceId;
    if (defenderArmy) removeArmy(state, defenderArmy.id);

    // A special resource building never survives a change of hands.
    const destroyedBuilding =
      targetState.resourceBuilt && targetDef.resource ? RESOURCE_INFO[targetDef.resource].buildingName : null;

    targetState.owner = nationId;
    targetState.orderedThisTurn = true;
    targetState.capturedThisTurn = true;
    targetState.militia = 0;
    targetState.resourceBuilt = false;

    if (isPlayer) {
      state.stats.battlesWon += 1;
      state.stats.provincesCaptured += 1;
      state.tutorial.movedArmy = true;
    }

    // Taking an enemy capital from its owner yields a one-time gold plunder.
    const capitalCaptured = wasCapital && fallenNation !== null && state.nations[fallenNation].alive;
    if (capitalCaptured) {
      state.nations[nationId].treasury += CAPITAL_PLUNDER_GOLD;
    }
    const capitalText = capitalCaptured ? ` Enemy capital captured: +${CAPITAL_PLUNDER_GOLD} gold plunder.` : "";
    const destroyedText = destroyedBuilding ? ` ${destroyedBuilding} destroyed.` : "";
    const headlineText = isPlayer
      ? `You capture ${targetDef.name} from ${oldOwnerLabel}!${capitalText}${destroyedText}`
      : `${NATIONS[nationId].shortName} captures ${targetDef.name} from ${oldOwnerLabel}.${capitalText}${destroyedText}`;
    addEvent(state, {
      kind: "capture",
      tone: isPlayer ? "good" : "war",
      text: headlineText,
      nationId,
      headline: true
    });

    // Any nation that has just lost its final province is knocked out of the war.
    if (oldOwner !== "neutral") {
      handleElimination(state, oldOwner, nationId);
    }

    checkVictory(state);

    const capitalNote = capitalCaptured ? ` Enemy capital captured: +${CAPITAL_PLUNDER_GOLD} gold.` : "";
    const warNote = declaredWarOn ? ` War declared on ${NATIONS[declaredWarOn].shortName}.` : "";
    return ok(
      `Victory at ${targetDef.name}! ${army.name} lost ${attackerLoss} strength (now ${armyStrength(army)}).${capitalNote}${destroyedText}${warNote}`
    );
  }

  // Attack failed: survivors retreat to (stay in) the origin province, losing strength proportionally.
  army.units = subtractUnits(army.units, splitUnitsProportionally(army.units, attackerLoss));
  if (totalUnits(army.units) <= 0) removeArmy(state, army.id);

  const defenderTotalLoss =
    battle.defenderArmyStrength + battle.defenderGarrison - (outcome.defenderArmyLeft + outcome.defenderGarrisonLeft);
  if (defenderArmy) {
    const armyLoss = Math.min(totalUnits(defenderArmy.units), defenderTotalLoss);
    defenderArmy.units = subtractUnits(defenderArmy.units, splitUnitsProportionally(defenderArmy.units, armyLoss));
    if (totalUnits(defenderArmy.units) <= 0) removeArmy(state, defenderArmy.id);
  }
  if (oldOwner === "neutral") {
    targetState.militia = Math.max(1, outcome.defenderGarrisonLeft);
  }
  if (isPlayer) {
    state.stats.battlesLost += 1;
    state.tutorial.movedArmy = true;
  }

  const destroyed = armyStrength(army) <= 0 || !state.armies[army.id] ? ` ${army.name} was destroyed.` : "";
  if (isPlayer) {
    addEvent(state, {
      kind: "battle",
      tone: "bad",
      text: `Attack on ${targetDef.name} repulsed. You lost ${attackerLoss} strength.${destroyed}`,
      nationId,
      headline: false
    });
    return ok(`The attack on ${targetDef.name} failed. You lost ${attackerLoss} strength.${destroyed}`);
  }

  // AI attack failed.
  if (oldOwner === state.playerNation) {
    addEvent(state, {
      kind: "battle",
      tone: "good",
      text: `${NATIONS[nationId].shortName}'s attack on ${targetDef.name} was repulsed! They lost ${attackerLoss} strength.${destroyed}`,
      nationId,
      headline: true
    });
    return ok(`Repulsed ${NATIONS[nationId].shortName}'s attack on ${targetDef.name}.`);
  }

  addEvent(state, {
    kind: "battle",
    tone: "war",
    text: `${NATIONS[nationId].shortName}'s attack on ${targetDef.name} (${oldOwnerLabel}) failed.`,
    nationId,
    headline: true
  });
  return ok("Attack repulsed.");
}

// --- Province orders -----------------------------------------------------------

/**
 * Recruit one unit type in a province.
 * Adds RECRUIT_STRENGTH points of that role (+SIGNATURE_RECRUIT_BONUS for the nation's
 * signature unit if its military building stands here). If no army is present, a new
 * army is mustered with a fresh sequential id and can act immediately.
 */
export function applyRecruit(
  state: GameState,
  nationId: NationId,
  provinceId: string,
  role: UnitRole
): ActionOutcome {
  const guard = requireAliveNation(state, nationId);
  if (guard) return guard;
  const def = provinceDef(provinceId);
  const province = state.provinces[provinceId];
  const nation = state.nations[nationId];
  if (province.owner !== nationId) return fail(`You do not control ${def.name}.`);
  if (province.orderedThisTurn) return fail(`${def.name} has already received an order this turn.`);

  const unit = getUnitDefinition(nationId, role);
  if (!unit) return fail("Unknown unit type.");
  const militaryBuilding = getNationBuildings(nationId).military;
  const signatureBonus = province.military && militaryBuilding.signatureRole === role;
  const gained = RECRUIT_STRENGTH + (signatureBonus ? SIGNATURE_RECRUIT_BONUS : 0);

  const army = armyAt(state, provinceId);
  if (army && army.nationId === nationId) {
    if (armyStrength(army) + gained > MAX_ARMY_STRENGTH || armyMaxStrength(army) + gained > MAX_ARMY_STRENGTH) {
      return fail(`${army.name} is at maximum strength (${MAX_ARMY_STRENGTH}).`);
    }
  }

  if (nation.treasury < unit.costGold) return fail(`Not enough treasury (need ${unit.costGold}).`);
  if (nation.manpower < unit.costManpower) return fail(`Not enough manpower (need ${unit.costManpower}).`);

  nation.treasury -= unit.costGold;
  nation.manpower -= unit.costManpower;
  province.orderedThisTurn = true;

  let message: string;
  if (army && army.nationId === nationId) {
    army.units[role] += gained;
    army.maxUnits[role] += gained;
    message = `Recruited ${unit.name} in ${def.name}: +${gained} strength (${army.name} now ${armyStrength(army)}/${armyMaxStrength(army)}).`;
  } else {
    const created = createArmy(state, nationId, provinceId, unitCounts({ [role]: gained }));
    message = `${created.name} mustered in ${def.name}: ${gained} ${unit.name} strength.`;
  }

  if (nationId === state.playerNation) {
    state.stats.recruits += 1;
    state.stats.goldSpent += unit.costGold;
    state.tutorial.recruited = true;
  }
  return ok(`${message} Cost: ${unit.costGold} gold, ${unit.costManpower} manpower.`);
}

export function applyBuild(
  state: GameState,
  nationId: NationId,
  provinceId: string,
  category: BuildChoice
): ActionOutcome {
  const guard = requireAliveNation(state, nationId);
  if (guard) return guard;
  if (category !== "resource" && !BUILDING_CATEGORIES.includes(category)) return fail("Unknown building type.");
  const def = provinceDef(provinceId);
  const province = state.provinces[provinceId];
  const nation = state.nations[nationId];
  if (province.owner !== nationId) return fail(`You do not control ${def.name}.`);
  if (province.orderedThisTurn) return fail(`${def.name} has already received an order this turn.`);

  // Special resource building: one per resource province, destroyed whenever the province is captured.
  if (category === "resource") {
    if (!def.resource) return fail(`${def.name} has no special resource.`);
    const info = RESOURCE_INFO[def.resource];
    if (province.resourceBuilt) return fail(`${def.name} already has a ${info.buildingName}.`);
    if (nation.treasury < info.goldCost) return fail(`Not enough treasury (need ${info.goldCost} gold).`);

    nation.treasury -= info.goldCost;
    province.orderedThisTurn = true;
    province.resourceBuilt = true;

    if (nationId === state.playerNation) {
      state.stats.buildingsBuilt += 1;
      state.stats.goldSpent += info.goldCost;
      state.tutorial.built = true;
    }
    return ok(`Built ${info.buildingName} in ${def.name} for ${info.goldCost} gold: ${info.short}. Destroyed if captured.`);
  }

  const building = getBuildingDefinition(nationId, category);
  if (category === "economy" && province.economy) return fail(`${def.name} already has a ${building.name}.`);
  if (category === "military" && province.military) return fail(`${def.name} already has a ${building.name}.`);
  if (category === "fort" && province.fortLevel >= MAX_FORT_LEVEL) {
    return fail(`${def.name} already has the strongest ${building.name} (level ${MAX_FORT_LEVEL}).`);
  }
  if (buildingSlotsUsed(province) >= MAX_BUILDING_SLOTS) {
    return fail(`${def.name} has no free building slots (${MAX_BUILDING_SLOTS}/${MAX_BUILDING_SLOTS} used).`);
  }
  if (nation.treasury < building.goldCost) return fail(`Not enough treasury (need ${building.goldCost} gold).`);

  nation.treasury -= building.goldCost;
  province.orderedThisTurn = true;
  if (category === "economy") province.economy = true;
  else if (category === "military") province.military = true;
  else province.fortLevel += 1;

  if (nationId === state.playerNation) {
    state.stats.buildingsBuilt += 1;
    state.stats.goldSpent += building.goldCost;
    state.tutorial.built = true;
  }
  return ok(`Built ${building.name} in ${def.name} for ${building.goldCost} gold: ${building.effectLabels.join(", ")}.`);
}

// --- Diplomacy ----------------------------------------------------------------

export function applyDiplomacyAction(
  state: GameState,
  actor: NationId,
  target: NationId,
  action: DiplomacyAction
): ActionOutcome {
  const guard = requireAliveNation(state, actor);
  if (guard) return guard;
  if (actor === target) return fail("A nation cannot negotiate with itself.");
  if (!state.nations[target]?.alive) return fail(`${nationShortName(target)} no longer exists.`);

  const targetName = nationShortName(target);

  if (action === "war") {
    const result = declareWar(state, actor, target);
    if (!result.ok) return fail(result.error ?? "War could not be declared.");
    checkVictory(state);
    return ok(`You declare war on ${NATIONS[target].name}.`);
  }

  if (isAtWar(state, actor, target) && action !== "peace") {
    return fail(`You are at war with ${targetName}. Make peace first.`);
  }

  if (action === "trade") {
    if (areTradePartners(state, actor, target)) return fail(`You already have a trade pact with ${targetName}.`);
    if (evaluateTradeOffer(state, target, actor)) {
      signTradePact(state, actor, target);
      return ok(`${NATIONS[target].name} accepts a trade pact. Each side now earns trade income.`);
    }
    return ok(`${NATIONS[target].name} declines a trade pact for now. Improve relations or choose another partner.`);
  }

  if (action === "nap") {
    if (evaluateNapOffer(state, target, actor)) {
      signNonAggressionPact(state, actor, target);
      return ok(`${NATIONS[target].name} signs a non-aggression pact. Neither side may attack for 6 turns.`);
    }
    return ok(`${NATIONS[target].name} declines a non-aggression pact.`);
  }

  // action === "peace"
  if (!isAtWar(state, actor, target)) return fail(`You are not at war with ${targetName}.`);
  if (evaluatePeaceOffer(state, target, actor)) {
    makePeace(state, actor, target);
    return ok(`Peace with ${NATIONS[target].name}. A two-turn truce begins now.`);
  }
  return ok(`${NATIONS[target].name} rejects your peace offer. They believe they can still win.`);
}

const OFFER_KIND_LABEL: Record<OfferKind, string> = {
  peace: "peace",
  trade: "a trade pact",
  nap: "a non-aggression pact"
};

export function applyRespondOffer(state: GameState, offerId: string, accept: boolean): ActionOutcome {
  const guard = requireAliveNation(state, state.playerNation);
  if (guard) return guard;
  const index = state.pendingOffers.findIndex((offer) => offer.id === offerId);
  if (index < 0) return fail("That offer is no longer on the table.");
  const offer: PendingOffer = state.pendingOffers[index];
  if (offer.to !== state.playerNation) return fail("That offer is not addressed to you.");
  state.pendingOffers.splice(index, 1);

  const fromName = NATIONS[offer.from].name;
  if (!accept) {
    state.offerCooldowns[offerCooldownKey(offer.from, state.playerNation, offer.kind)] = state.turn + 4;
    return ok(`You decline ${fromName}'s offer of ${OFFER_KIND_LABEL[offer.kind]}.`);
  }

  if (!state.nations[offer.from].alive) return fail(`${fromName} no longer exists.`);

  if (offer.kind === "peace") {
    if (!isAtWar(state, offer.from, state.playerNation)) return fail("You are no longer at war.");
    makePeace(state, offer.from, state.playerNation);
    return ok(`Peace signed with ${fromName}. A two-turn truce begins now.`);
  }
  if (offer.kind === "trade") {
    if (areTradePartners(state, offer.from, state.playerNation)) return fail("You already trade with them.");
    if (isAtWar(state, offer.from, state.playerNation)) return fail("You are at war with them.");
    signTradePact(state, offer.from, state.playerNation);
    return ok(`Trade pact signed with ${fromName}.`);
  }
  if (isAtWar(state, offer.from, state.playerNation)) return fail("You are at war with them.");
  if (offer.kind === "nap") {
    signNonAggressionPact(state, offer.from, state.playerNation);
    return ok(`Non-aggression pact signed with ${fromName} for 6 turns.`);
  }
  return fail("Unknown offer.");
}

// --- Small helpers used by the AI / turn engine -------------------------------

export function queueAiOffer(state: GameState, from: NationId, kind: OfferKind): PendingOffer | null {
  if (!state.nations[from].alive) return null;
  return createOffer(state, from, state.playerNation, kind);
}

export function remainingPlayerArmies(state: GameState): number {
  return Object.values(state.armies).filter((army) => army.nationId === state.playerNation && army.movesLeft > 0).length;
}

export function ownedProvincesOf(state: GameState, nationId: NationId): string[] {
  return provincesOwnedByState(state, nationId);
}
