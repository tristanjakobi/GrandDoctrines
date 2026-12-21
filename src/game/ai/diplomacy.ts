import { AI_PLAYER_GRACE_TURNS } from "../constants";
import { NATIONS, NATION_IDS } from "../data/nations";
import { VICTORY_VP_REQUIRED, provinceDef } from "../data/world";
import {
  createOffer,
  declareWar,
  evaluateNapOffer,
  evaluatePeaceOffer,
  evaluateTradeOffer,
  hasPendingOffer,
  isOfferOnCooldown,
  makePeace,
  signNonAggressionPact,
  signTradePact
} from "../engine/diplomacy";
import { addEvent } from "../engine/events";
import {
  getRelation,
  getVictoryPoints,
  hasActiveNap,
  hasActiveTruce,
  isAtWar,
  militaryPower,
  sharesBorder,
  targetBorderProvinces
} from "../engine/selectors";
import type { GameState, NationId } from "../types";
import {
  type AiContext,
  bestAttackForArmy,
  countWars,
  enemiesOf,
  provinceValue
} from "./evaluate";

export interface AiDiplomacyResult {
  declaredWarOn: NationId | null;
  /** Opponents against whom this AI will not attack this turn (it is seeking peace). */
  skipTargets: NationId[];
}

function isVpLeader(state: GameState, nationId: NationId): boolean {
  const vp = getVictoryPoints(state, nationId);
  return NATION_IDS.every((other) => {
    if (other === nationId || !state.nations[other].alive) return true;
    return getVictoryPoints(state, other) < vp;
  });
}

/** A nation close enough to victory that everyone else should treat it as the main threat. */
function isRunawayLeader(state: GameState, nationId: NationId): boolean {
  return (
    isVpLeader(state, nationId) &&
    getVictoryPoints(state, nationId) >= Math.ceil(VICTORY_VP_REQUIRED * 0.6)
  );
}

function armiesAdjacentTo(state: GameState, nationId: NationId, targetIds: Set<string>) {
  return Object.values(state.armies).filter(
    (army) =>
      army.nationId === nationId &&
      army.movesLeft > 0 &&
      provinceDef(army.provinceId).neighbors.some((neighbor) => targetIds.has(neighbor))
  );
}

/** True when at least one of our armies stands next to a neutral province worth expanding into. */
function hasNeutralFrontier(state: GameState, nationId: NationId): boolean {
  const neutralTargets = targetBorderProvinces(state, nationId, "neutral");
  if (neutralTargets.length === 0) return false;
  const targetSet = new Set(neutralTargets);
  return armiesAdjacentTo(state, nationId, targetSet).length > 0;
}

/** Why a nation is not a valid future target right now (null when valid). */
function futureTargetBlockedReason(state: GameState, ctx: AiContext, target: NationId): string | null {
  const me = ctx.nationId;
  if (target === me) return "self";
  if (!state.nations[target].alive) return "dead";
  if (isAtWar(state, me, target)) return "already at war";
  if (hasActiveNap(state, me, target)) return "non-aggression pact";
  if (hasActiveTruce(state, me, target)) return "truce";
  if (!sharesBorder(state, me, target)) return "no shared border";
  if (target === state.playerNation && state.turn < AI_PLAYER_GRACE_TURNS) return "opening grace period";
  return null;
}

function scoreFutureTarget(state: GameState, ctx: AiContext, target: NationId): number | null {
  if (futureTargetBlockedReason(state, ctx, target)) return null;
  const me = ctx.nationId;
  const targetBorder = targetBorderProvinces(state, me, target);
  if (targetBorder.length === 0) return null;
  const ourPower = Math.max(1, militaryPower(state, me));
  const theirPower = Math.max(1, militaryPower(state, target));
  if (ourPower < theirPower * 0.72) return null;

  const relation = getRelation(state, me, target);
  const borderValue = targetBorder
    .map((id) => provinceValue(state, id, me))
    .sort((a, b) => b - a)
    .slice(0, 3)
    .reduce((sum, value) => sum + value, 0);
  const weakness = (ourPower - theirPower) / Math.max(10, theirPower);
  const distracted = enemiesOf(state, target).length > 0;
  const runaway = isRunawayLeader(state, target);
  const targetVp = getVictoryPoints(state, target);
  const ourVp = getVictoryPoints(state, me);

  let score = 1.85;
  score += weakness * 1.2;
  score += Math.min(1.4, borderValue / 70);
  score += distracted ? 0.65 : 0;
  score += runaway ? 1.7 : isVpLeader(state, target) ? 0.35 : 0;
  score += relation.relations < -10 ? 0.3 : 0;
  score += relation.trade ? (runaway ? 0.15 : -0.35) : 0;
  score += (ctx.aggression - 0.5) * 0.8;
  if (targetVp > ourVp + 4) score += 0.3;
  return score;
}

function chooseFutureTarget(state: GameState, ctx: AiContext, current: NationId | null): NationId | null {
  const scored: Array<{ target: NationId; score: number }> = [];
  for (const other of NATION_IDS) {
    if (other === ctx.nationId) continue;
    const score = scoreFutureTarget(state, ctx, other);
    if (score !== null) scored.push({ target: other, score });
  }
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (!best || best.score < 2.15) {
    return null;
  }
  if (current) {
    const currentScore = scored.find((entry) => entry.target === current);
    // Keep the current objective unless another target is clearly more attractive.
    if (currentScore && currentScore.score >= best.score - 0.9) return current;
  }
  return best.target;
}

/**
 * Decides whether the AI is ready to declare war: it needs a shared border, a favorable
 * immediate attack forecast, enough overall strength, and preferably no easy neutral land left.
 */
export function canDeclareWarNow(state: GameState, ctx: AiContext, target: NationId): boolean {
  const me = ctx.nationId;
  if (futureTargetBlockedReason(state, ctx, target)) return false;
  if (countWars(state, me) > 0) return false;

  const relation = getRelation(state, me, target);
  const targetIsRunawayLeader = isRunawayLeader(state, target);
  const ourPower = Math.max(1, militaryPower(state, me));
  const theirPower = Math.max(1, militaryPower(state, target));

  // No offensive wars in the opening two turns unless somebody is running away with the game.
  if (state.turn < 3 && !targetIsRunawayLeader) return false;

  // Breaking a trade pact is only worth it against a runaway leader, a hostile rival, or when clearly stronger.
  if (relation.trade) {
    const worthBetrayal =
      targetIsRunawayLeader || relation.relations < 0 || ourPower > theirPower * 1.2;
    if (!worthBetrayal) return false;
  }

  const targetBorder = targetBorderProvinces(state, me, target);
  if (targetBorder.length === 0) return false;
  const targetBorderSet = new Set(targetBorder);
  const ourArmies = armiesAdjacentTo(state, me, targetBorderSet);
  if (ourArmies.length === 0) return false;

  let acceptable = 0;
  let totalScore = 0;
  let bestScore = -Infinity;
  for (const army of ourArmies) {
    const evaluation = bestAttackForArmy(state, ctx, army, targetBorder, { allowWar: true });
    if (!evaluation) continue;
    acceptable += 1;
    totalScore += evaluation.valueScore;
    bestScore = Math.max(bestScore, evaluation.valueScore);
  }
  if (acceptable === 0 || bestScore < 4) return false;

  // Expand into neutral land before opening a major war, unless the advantage is overwhelming.
  const distracted = enemiesOf(state, target).length > 0;
  const overwhelming = ourPower > theirPower * 1.55 || distracted;
  if (hasNeutralFrontier(state, me) && !overwhelming && !targetIsRunawayLeader && state.turn <= 10) return false;

  const strengthRequirement = 0.9 + ctx.caution * 0.14 - (distracted ? 0.12 : 0) - (targetIsRunawayLeader ? 0.08 : 0);
  if (ourPower < theirPower * strengthRequirement) return false;

  // A second favorable attack (or a clear power advantage) is needed against peer rivals.
  if (acceptable < 2 && ourPower < theirPower * 1.12 && !targetIsRunawayLeader) return false;
  return true;
}

function pickPrimaryEnemy(state: GameState, ctx: AiContext, enemies: NationId[]): NationId | null {
  if (enemies.length === 0) return null;
  let best: NationId | null = null;
  let bestValue = -Infinity;
  for (const enemy of enemies) {
    const border = targetBorderProvinces(state, ctx.nationId, enemy);
    let value = border.reduce((sum, id) => sum + provinceValue(state, id, ctx.nationId), 0);
    value += getVictoryPoints(state, enemy) * 0.8;
    if (isRunawayLeader(state, enemy)) value += 45;
    else if (isVpLeader(state, enemy)) value += 8;
    if (value > bestValue) {
      bestValue = value;
      best = enemy;
    }
  }
  return best;
}

function cleanMemory(state: GameState, ctx: AiContext): void {
  const me = ctx.nationId;
  const memory = state.aiMemory[me];
  if (memory.warTarget && (!state.nations[memory.warTarget].alive || !isAtWar(state, me, memory.warTarget))) {
    memory.warTarget = null;
  }
  if (memory.futureTarget) {
    const blocked = futureTargetBlockedReason(state, ctx, memory.futureTarget);
    if (blocked) memory.futureTarget = null;
  }
  if (memory.warTarget === memory.futureTarget) memory.futureTarget = null;
}

/** Trade and non-aggression pacts between AI nations, plus offers sent to the player. */
function runPactNegotiations(state: GameState, ctx: AiContext): void {
  const me = ctx.nationId;
  const player = state.playerNation;
  const memory = state.aiMemory[me];
  const selfIsRunaway = isRunawayLeader(state, me);

  for (const other of NATION_IDS) {
    if (other === me || !state.nations[other].alive) continue;
    const relation = getRelation(state, me, other);
    if (relation.atWar) continue;

    // Economic containment: nobody keeps trading with a nation that is running away with the game.
    if (isRunawayLeader(state, other)) {
      if (relation.trade) {
        relation.trade = false;
        relation.relations = Math.max(-100, relation.relations - 10);
        addEvent(state, {
          kind: "diplomacy",
          tone: "diplomacy",
          text: `${NATIONS[me].shortName} cancels its trade pact with ${NATIONS[other].shortName}, fearing their growing power.`,
          nationId: me,
          headline: false
        });
      }
      continue;
    }

    const otherMemory = state.aiMemory[other];
    const peaceful = memory.warTarget !== other && memory.futureTarget !== other;

    if (!selfIsRunaway && other !== player && !relation.trade) {
      const bothAgree = evaluateTradeOffer(state, me, other) && evaluateTradeOffer(state, other, me);
      if (bothAgree) signTradePact(state, me, other);
    }

    if (
      !selfIsRunaway &&
      other !== player &&
      !hasActiveNap(state, me, other) &&
      relation.relations >= 28 &&
      ctx.diplomacy > 0.55 &&
      NATIONS[other].personality.diplomacy > 0.5 &&
      peaceful &&
      otherMemory.warTarget !== me &&
      otherMemory.futureTarget !== me
    ) {
      signNonAggressionPact(state, me, other);
    }
  }

  // Send at most one offer to the player per turn. A runaway leader has nothing to offer.
  if (selfIsRunaway || me === player || !state.nations[player].alive) return;
  const relation = getRelation(state, me, player);
  if (relation.atWar) return;
  const peaceful = memory.warTarget !== player && memory.futureTarget !== player;

  if (
    peaceful &&
    !relation.trade &&
    ctx.diplomacy >= 0.45 &&
    relation.relations >= 5 &&
    evaluateTradeOffer(state, me, player) &&
    !hasPendingOffer(state, me, player, "trade") &&
    !isOfferOnCooldown(state, me, player, "trade")
  ) {
    const offer = createOffer(state, me, player, "trade");
    if (offer) {
      addEvent(state, {
        kind: "diplomacy",
        tone: "diplomacy",
        text: `${NATIONS[me].name} offers a trade pact.`,
        nationId: me,
        headline: false
      });
    }
    return;
  }

  if (
    peaceful &&
    !hasActiveNap(state, me, player) &&
    ctx.diplomacy >= 0.55 &&
    relation.relations >= 14 &&
    evaluateNapOffer(state, me, player) &&
    !hasPendingOffer(state, me, player, "nap") &&
    !isOfferOnCooldown(state, me, player, "nap")
  ) {
    const offer = createOffer(state, me, player, "nap");
    if (offer) {
      addEvent(state, {
        kind: "diplomacy",
        tone: "diplomacy",
        text: `${NATIONS[me].name} offers a non-aggression pact.`,
        nationId: me,
        headline: false
      });
    }
  }
}

export function runAiDiplomacy(state: GameState, ctx: AiContext): AiDiplomacyResult {
  const me = ctx.nationId;
  const memory = state.aiMemory[me];
  const skipTargets: NationId[] = [];
  let declaredWarOn: NationId | null = null;

  cleanMemory(state, ctx);
  const enemies = enemiesOf(state, me);
  if (enemies.length > 0) {
    // Re-evaluate the primary enemy every turn so a runaway leader becomes the focus.
    memory.warTarget = pickPrimaryEnemy(state, ctx, enemies);
  }

  // 1. Seek peace where the war is going badly or has stalled.
  for (const enemy of enemies) {
    if (!isAtWar(state, me, enemy)) continue;
    if (!evaluatePeaceOffer(state, me, enemy)) continue;
    if (enemy === state.playerNation) {
      const pending = hasPendingOffer(state, me, enemy, "peace");
      if (!pending) {
        const offer = createOffer(state, me, enemy, "peace");
        if (offer) {
          addEvent(state, {
            kind: "diplomacy",
            tone: "diplomacy",
            text: `${NATIONS[me].name} sends a peace envoy.`,
            nationId: me,
            headline: false
          });
        }
      }
      skipTargets.push(enemy);
    } else if (evaluatePeaceOffer(state, enemy, me)) {
      makePeace(state, me, enemy);
    }
  }

  cleanMemory(state, ctx);
  const remainingEnemies = enemiesOf(state, me);
  if (remainingEnemies.length > 0) {
    memory.warTarget = pickPrimaryEnemy(state, ctx, remainingEnemies);
  }

  // 2. Pacts and offers (before target selection so trade partners are treated as friends).
  runPactNegotiations(state, ctx);

  // 3. Choose (or keep) a future target when not already at war.
  if (!memory.warTarget) {
    memory.futureTarget = chooseFutureTarget(state, ctx, memory.futureTarget);
    const target = memory.futureTarget;
    if (target && canDeclareWarNow(state, ctx, target)) {
      const result = declareWar(state, me, target);
      if (result.ok) {
        memory.warTarget = target;
        memory.futureTarget = null;
        declaredWarOn = target;
      }
    }
  }

  // 4. If we just offered peace to someone, do not attack them in the same turn.
  for (const offer of state.pendingOffers) {
    if (offer.from === me && offer.to !== me) skipTargets.push(offer.to);
  }

  return { declaredWarOn, skipTargets };
}
