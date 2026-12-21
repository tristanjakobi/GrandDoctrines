import {
  NAP_DURATION_TURNS,
  OFFER_LIFETIME_TURNS,
  OFFER_RELATION_BONUS,
  TRADE_RELATION_BONUS,
  TRUCE_TURNS
} from "../constants";
import { NATIONS, NATION_IDS, nationShortName } from "../data/nations";
import { totalUnits } from "../data/units";
import { PROVINCES } from "../data/world";
import type { GameState, NationId, OfferKind, PendingOffer, RelationState } from "../types";
import { addEvent } from "./events";
import {
  areTradePartners,
  armyAt,
  getRelation,
  hasActiveNap,
  hasActiveTruce,
  isAtWar,
  neighborsOfProvince,
  totalArmyStrength
} from "./selectors";

function clampRelation(value: number): number {
  return Math.max(-100, Math.min(100, Math.round(value)));
}

export function changeRelations(state: GameState, a: NationId, b: NationId, delta: number): void {
  if (a === b) return;
  const relation = getRelation(state, a, b);
  relation.relations = clampRelation(relation.relations + delta);
}

// --- State-changing agreements ------------------------------------------------

export function declareWar(
  state: GameState,
  actor: NationId,
  target: NationId,
  options: { silent?: boolean } = {}
): { ok: boolean; error?: string } {
  if (actor === target) return { ok: false, error: "A nation cannot go to war with itself." };
  if (!state.nations[actor]?.alive) return { ok: false, error: "Your nation no longer exists." };
  if (!state.nations[target]?.alive) return { ok: false, error: `${nationShortName(target)} has already capitulated.` };
  if (isAtWar(state, actor, target)) return { ok: false, error: `You are already at war with ${nationShortName(target)}.` };
  const relation = getRelation(state, actor, target);
  if (hasActiveNap(state, actor, target)) {
    return {
      ok: false,
      error: `A non-aggression pact with ${nationShortName(target)} lasts until turn ${relation.nonAggressionUntilTurn}.`
    };
  }
  if (hasActiveTruce(state, actor, target)) {
    return { ok: false, error: `The truce with ${nationShortName(target)} holds until turn ${relation.truceUntilTurn}.` };
  }

  const hadTrade = relation.trade;
  relation.atWar = true;
  relation.trade = false;
  relation.warStartTurn = state.turn;
  relation.relations = clampRelation(relation.relations - 35);
  if (hadTrade) {
    // Breaking a trade pact sours the relationship a little further.
    relation.relations = clampRelation(relation.relations - 10);
  }

  // Remove any pending offers between the two nations.
  state.pendingOffers = state.pendingOffers.filter(
    (offer) => !(offer.from === actor && offer.to === target) && !(offer.from === target && offer.to === actor)
  );

  if (!options.silent) {
    let text: string;
    if (actor === state.playerNation) {
      text = `You declare war on ${NATIONS[target].name}.`;
    } else if (target === state.playerNation) {
      text = `${NATIONS[actor].name} declares war on you!`;
    } else {
      text = `${NATIONS[actor].name} declares war on ${NATIONS[target].name}.`;
    }
    addEvent(state, {
      kind: "diplomacy",
      tone: "war",
      text,
      nationId: actor,
      headline: true
    });
    if (hadTrade) {
      addEvent(state, {
        kind: "diplomacy",
        tone: "warning",
        text: `The trade pact between ${NATIONS[actor].shortName} and ${NATIONS[target].shortName} is cancelled.`,
        headline: false
      });
    }
  }
  return { ok: true };
}

export function makePeace(state: GameState, a: NationId, b: NationId): boolean {
  if (a === b) return false;
  const relation = getRelation(state, a, b);
  if (!relation.atWar) return false;
  relation.atWar = false;
  relation.trade = false;
  relation.warStartTurn = null;
  relation.truceUntilTurn = state.turn + TRUCE_TURNS;
  relation.nonAggressionUntilTurn = 0;
  relation.relations = Math.min(35, Math.max(-30, relation.relations + 30));
  state.pendingOffers = state.pendingOffers.filter(
    (offer) => !(offer.kind === "peace" && ((offer.from === a && offer.to === b) || (offer.from === b && offer.to === a)))
  );
  addEvent(state, {
    kind: "diplomacy",
    tone: "diplomacy",
    text: `${NATIONS[a].name} and ${NATIONS[b].name} sign a peace treaty.`,
    nationId: a,
    headline: false
  });
  return true;
}

export function signTradePact(state: GameState, a: NationId, b: NationId): boolean {
  const relation = getRelation(state, a, b);
  if (relation.atWar || relation.trade) return false;
  relation.trade = true;
  relation.relations = clampRelation(relation.relations + TRADE_RELATION_BONUS);
  state.pendingOffers = state.pendingOffers.filter(
    (offer) => !(offer.kind === "trade" && ((offer.from === a && offer.to === b) || (offer.from === b && offer.to === a)))
  );
  addEvent(state, {
    kind: "diplomacy",
    tone: "diplomacy",
    text: `${NATIONS[a].shortName} and ${NATIONS[b].shortName} sign a trade pact.`,
    nationId: a,
    headline: false
  });
  return true;
}

export function signNonAggressionPact(state: GameState, a: NationId, b: NationId): boolean {
  const relation = getRelation(state, a, b);
  if (relation.atWar || hasActiveNap(state, a, b)) return false;
  relation.nonAggressionUntilTurn = state.turn + NAP_DURATION_TURNS - 1;
  relation.relations = clampRelation(relation.relations + OFFER_RELATION_BONUS);
  state.pendingOffers = state.pendingOffers.filter(
    (offer) => !(offer.kind === "nap" && ((offer.from === a && offer.to === b) || (offer.from === b && offer.to === a)))
  );
  addEvent(state, {
    kind: "diplomacy",
    tone: "diplomacy",
    text: `${NATIONS[a].shortName} and ${NATIONS[b].shortName} sign a non-aggression pact.`,
    nationId: a,
    headline: false
  });
  return true;
}

export function cancelAllAgreementsForDeadNation(state: GameState, dead: NationId): void {
  for (const other of NATION_IDS) {
    if (other === dead) continue;
    const relation = getRelation(state, dead, other);
    relation.atWar = false;
    relation.trade = false;
    relation.warStartTurn = null;
    relation.nonAggressionUntilTurn = 0;
    relation.truceUntilTurn = 0;
  }
  state.pendingOffers = state.pendingOffers.filter((offer) => offer.from !== dead && offer.to !== dead);
}

// --- Offers to the player -----------------------------------------------------

export function offerCooldownKey(from: NationId, to: NationId, kind: OfferKind): string {
  return `${kind}:${from}:${to}`;
}

export function hasPendingOffer(state: GameState, from: NationId, to: NationId, kind: OfferKind): boolean {
  return state.pendingOffers.some((offer) => offer.from === from && offer.to === to && offer.kind === kind);
}

export function isOfferOnCooldown(state: GameState, from: NationId, to: NationId, kind: OfferKind): boolean {
  return (state.offerCooldowns[offerCooldownKey(from, to, kind)] ?? 0) > state.turn;
}

export function createOffer(state: GameState, from: NationId, to: NationId, kind: OfferKind): PendingOffer | null {
  if (hasPendingOffer(state, from, to, kind)) return null;
  if (isOfferOnCooldown(state, from, to, kind)) return null;
  const relation = getRelation(state, from, to);
  if (kind === "peace" && !relation.atWar) return null;
  if (kind === "trade" && (relation.atWar || relation.trade)) return null;
  if (kind === "nap" && (relation.atWar || hasActiveNap(state, from, to))) return null;

  const offer: PendingOffer = {
    id: `offer-${state.nextOfferSeq}`,
    from,
    to,
    kind,
    createdTurn: state.turn,
    expiresTurn: state.turn + OFFER_LIFETIME_TURNS
  };
  state.nextOfferSeq += 1;
  state.pendingOffers.push(offer);
  return offer;
}

export function expireOffers(state: GameState): void {
  state.pendingOffers = state.pendingOffers.filter((offer) => offer.expiresTurn >= state.turn);
}

// --- AI acceptance logic ------------------------------------------------------

/** Rough measure of a nation's diplomatic weight: field army + garrisons + a little treasury. */
export function diplomaticWeight(state: GameState, nationId: NationId): number {
  let weight = totalArmyStrength(state, nationId);
  for (const province of Object.values(state.provinces)) {
    if (province.owner === nationId) weight += 1 + province.fortLevel * 0.5;
  }
  weight += Math.max(0, state.nations[nationId].treasury) / 30;
  return weight;
}

export function evaluateTradeOffer(state: GameState, ai: NationId, proposer: NationId): boolean {
  if (areTradePartners(state, ai, proposer)) return false;
  const relation = getRelation(state, ai, proposer);
  if (relation.atWar) return false;
  const memory = state.aiMemory[ai];
  if (memory.warTarget === proposer || memory.futureTarget === proposer) return false;
  return relation.relations >= -20;
}

export function evaluateNapOffer(state: GameState, ai: NationId, proposer: NationId): boolean {
  const relation = getRelation(state, ai, proposer);
  if (relation.atWar || hasActiveNap(state, ai, proposer)) return false;
  const memory = state.aiMemory[ai];
  const aiAggression = NATIONS[ai].personality.aggression;
  if ((memory.warTarget === proposer || memory.futureTarget === proposer) && aiAggression > 0.45) {
    return false;
  }
  const proposerWeight = diplomaticWeight(state, proposer);
  const ownWeight = diplomaticWeight(state, ai);
  // A weaker nation is glad to buy time; a stronger one only signs with friends.
  if (proposerWeight > ownWeight * 1.15) return relation.relations > -45;
  if (relation.relations >= 15) return true;
  return relation.relations >= -5 && NATIONS[ai].personality.diplomacy >= 0.55;
}

/** Positive means AI is winning the war (it holds more of the opponent's core than it has lost). */
export function warProgressFor(state: GameState, nationId: NationId, opponent: NationId): number {
  let captured = 0;
  let lost = 0;
  for (const [id, province] of Object.entries(state.provinces)) {
    const origin = PROVINCES[id].owner;
    if (origin === opponent && province.owner === nationId) captured += 1;
    if (origin === nationId && province.owner === opponent) lost += 1;
  }
  // (Keys are needed here to look up each province's original owner.)
  return captured - lost;
}

export function capitalUnderThreat(state: GameState, nationId: NationId, by: NationId): boolean {
  const capitalId = NATIONS[nationId].capitalProvinceId;
  if (state.provinces[capitalId].owner !== nationId) return true;
  const capitalArmy = armyAt(state, capitalId);
  for (const neighbor of neighborsOfProvince(capitalId)) {
    if (state.provinces[neighbor.id].owner !== by) continue;
    const enemyArmy = armyAt(state, neighbor.id);
    if (enemyArmy) {
      const defense = (capitalArmy ? totalUnits(capitalArmy.units) : 0) + 1 + state.provinces[capitalId].fortLevel;
      if (totalUnits(enemyArmy.units) >= defense * 1.4) return true;
    }
  }
  return false;
}

/**
 * Would `ai` accept a peace offer from `proposer` right now?
 * Used both to answer the player's peace offers and to decide when the AI offers peace itself.
 */
export function evaluatePeaceOffer(state: GameState, ai: NationId, proposer: NationId): boolean {
  const relation = getRelation(state, ai, proposer);
  if (!relation.atWar) return false;
  const delta = warProgressFor(state, ai, proposer);
  const duration = state.turn - (relation.warStartTurn ?? state.turn);
  const aiArmy = Math.max(1, totalArmyStrength(state, ai));
  const otherArmy = Math.max(1, totalArmyStrength(state, proposer));
  const ratio = aiArmy / otherArmy;
  const threatened = capitalUnderThreat(state, ai, proposer);
  const personality = NATIONS[ai].personality;
  const stubborn = 0.5 + personality.aggression * 0.6;

  if (threatened && delta <= 0) return true;
  if (delta < 0) return ratio < 1.2 + (stubborn - 0.5) * 0.3;
  if (delta === 0) {
    if (threatened) return true;
    if (ratio < 0.65) return true;
    if (duration >= 4 + Math.round(personality.aggression * 2)) return true;
    return false;
  }
  // AI is ahead: only accept if its army is shattered or the war has dragged on with no gain.
  if (delta === 1 && ratio < 0.55) return true;
  if (delta === 1 && duration >= 9 && ratio < 0.8) return true;
  return false;
}

export function relationHostilityLabel(relation: RelationState): string {
  if (relation.atWar) return "War";
  if (relation.relations <= -35) return "Hostile";
  if (relation.relations < -10) return "Wary";
  if (relation.relations < 20) return "Neutral";
  if (relation.relations < 50) return "Cordial";
  return "Friendly";
}
