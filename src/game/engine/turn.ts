import { runAiTurn } from "../ai";
import { MAX_TURNS } from "../constants";
import { NATIONS, NATION_IDS } from "../data/nations";
import type {
  ActionResult,
  FinanceBreakdown,
  GameAction,
  GameEvent,
  GameState,
  TurnReport
} from "../types";
import {
  applyAttack,
  applyBuild,
  applyDiplomacyAction,
  applyMoveArmy,
  applyRecruit,
  applyRespondOffer,
  checkVictory,
  type ActionOutcome
} from "./actions";
import { expireOffers } from "./diplomacy";
import {
  applyEconomyTick,
  applyRelationDrift,
  reinforceAndResetArmies,
  resetProvinceOrders
} from "./economy";
import { addEvent } from "./events";
import { standings } from "./selectors";

const ok = (message?: string): ActionOutcome => ({ ok: true, message });
const fail = (error: string): ActionOutcome => ({ ok: false, error });

function resolveTutorialAfterRound(state: GameState): void {
  const tutorial = state.tutorial;
  if (tutorial.completed || !tutorial.active) return;
  if (tutorial.movedArmy && tutorial.recruited && tutorial.built && tutorial.endedTurn) {
    tutorial.completed = true;
    tutorial.active = false;
    addEvent(state, {
      kind: "system",
      tone: "good",
      text: "Field training complete. You know how to command — the rest is strategy.",
      nationId: state.playerNation,
      headline: false
    });
  }
}

function resolveArmistice(state: GameState): void {
  if (state.turn <= MAX_TURNS || state.status !== "playing") return;
  const rows = standings(state).filter((row) => row.alive);
  const top = rows[0];
  if (!top) return;
  const playerRow = rows.find((row) => row.isPlayer);
  const playerWon = playerRow?.nationId === top.nationId;
  state.status = playerWon ? "won" : "lost";
  state.winner = top.nationId;
  state.winReason = "armistice";
  addEvent(state, {
    kind: "system",
    tone: playerWon ? "good" : "bad",
    text: `After ${MAX_TURNS} turns the powers sign an armistice. ${NATIONS[top.nationId].name} leads with ${top.vp} Victory Points.`,
    nationId: top.nationId,
    headline: true
  });
}

/** Runs the AI phase and starts the next round. Mutates the draft in place. */
export function applyEndTurnDraft(state: GameState): ActionOutcome {
  if (state.status !== "playing") return fail("The campaign has already ended.");
  const playerId = state.playerNation;
  const completedTurn = state.turn;
  const eventMark = state.nextEventSeq;
  const existingOfferIds = new Set(state.pendingOffers.map((offer) => offer.id));

  if (state.tutorial.active) {
    state.tutorial.endedTurn = true;
  }

  // --- AI phase -------------------------------------------------------------
  for (const nationId of NATION_IDS) {
    if (state.status !== "playing") break;
    if (nationId === playerId) continue;
    runAiTurn(state, nationId);
  }

  // If the player's last province fell (or a rival already won), finish with a minimal report.
  if (state.status !== "playing") {
    const headlines = state.log.filter((event) => event.id >= eventMark && event.headline);
    state.lastReport = {
      completedTurn,
      finance: {
        baseTax: 0,
        trade: 0,
        income: 0,
        upkeep: 0,
        net: 0,
        treasuryBefore: state.nations[playerId].treasury,
        treasuryAfter: state.nations[playerId].treasury,
        manpowerGain: 0
      },
      headlines,
      newOffers: [],
      warsDeclared: 0,
      provincesCaptured: 0
    };
    return ok();
  }

  // --- Start of the next round ----------------------------------------------
  state.turn += 1;
  expireOffers(state);
  applyRelationDrift(state);

  let playerFinance: FinanceBreakdown = {
    baseTax: 0,
    trade: 0,
    income: 0,
    upkeep: 0,
    net: 0,
    treasuryBefore: state.nations[playerId].treasury,
    treasuryAfter: state.nations[playerId].treasury,
    manpowerGain: 0
  };

  for (const nationId of NATION_IDS) {
    if (!state.nations[nationId].alive) continue;
    const finance = applyEconomyTick(state, nationId);
    if (nationId === playerId) playerFinance = finance;
  }

  // Refresh orders, reinforcement and action points for the new round.
  for (const nationId of NATION_IDS) {
    if (!state.nations[nationId].alive) continue;
    resetProvinceOrders(state, nationId);
    reinforceAndResetArmies(state, nationId);
  }

  resolveTutorialAfterRound(state);
  resolveArmistice(state);
  if (state.status === "playing") checkVictory(state);

  const headlines: GameEvent[] = state.log.filter((event) => event.id >= eventMark && event.headline);
  const newOffers = state.pendingOffers.filter((offer) => !existingOfferIds.has(offer.id) && offer.to === playerId);
  const roundEvents = state.log.filter((event) => event.id >= eventMark);

  if (headlines.length === 0) {
    // Keep the world alive even in quiet turns.
    addEvent(state, {
      kind: "info",
      tone: "neutral",
      text: "A quiet month passes across Elyria. Rivals drill their armies and count their coins.",
      headline: false
    });
  }

  const report: TurnReport = {
    completedTurn,
    finance: playerFinance,
    headlines,
    newOffers,
    warsDeclared: roundEvents.filter((event) => event.kind === "diplomacy" && event.tone === "war").length,
    provincesCaptured: roundEvents.filter((event) => event.kind === "capture").length
  };
  state.lastReport = report;
  return ok();
}

/** Applies any player action (or ends the turn) to a copy of the state. */
export function dispatch(state: GameState, action: GameAction): ActionResult {
  if (action.type === "end-turn") {
    if (state.status !== "playing") return { ok: false, error: "The campaign has already ended.", state };
    const draft: GameState = structuredClone(state);
    const outcome = applyEndTurnDraft(draft);
    if (!outcome.ok) return { ok: false, error: outcome.error, state };
    return { ok: true, state: draft };
  }

  if (state.status !== "playing") {
    return { ok: false, error: "The campaign has already ended.", state };
  }

  const draft: GameState = structuredClone(state);
  const player = draft.playerNation;
  let outcome: ActionOutcome;

  switch (action.type) {
    case "move-army":
      outcome = applyMoveArmy(draft, player, action.armyId, action.toProvinceId);
      break;
    case "attack":
      outcome = applyAttack(draft, player, action.armyId, action.toProvinceId);
      break;
    case "recruit":
      outcome = applyRecruit(draft, player, action.provinceId, action.role);
      break;
    case "build":
      outcome = applyBuild(draft, player, action.provinceId, action.category);
      break;
    case "diplomacy":
      outcome = applyDiplomacyAction(draft, player, action.target, action.action);
      break;
    case "respond-offer":
      outcome = applyRespondOffer(draft, action.offerId, action.accept);
      break;
    default: {
      const exhaustive: never = action;
      return { ok: false, error: `Unknown action: ${JSON.stringify(exhaustive)}`, state };
    }
  }

  if (!outcome.ok) {
    return { ok: false, error: outcome.error ?? "That order could not be carried out.", state };
  }
  return { ok: true, state: draft, message: outcome.message };
}

// Re-exported for tests and tooling that want to step a whole round without going through React.
export function simulateAiRound(state: GameState): GameState {
  const draft: GameState = structuredClone(state);
  applyEndTurnDraft(draft);
  return draft;
}
