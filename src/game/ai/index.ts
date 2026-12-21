import type { GameState, NationId } from "../types";
import { runAiDiplomacy } from "./diplomacy";
import { runAiProvinceOrders } from "./economy";
import { makeAiContext } from "./evaluate";
import { runAiMilitary } from "./military";

/**
 * One complete AI turn:
 *  1. Diplomacy (peace, pacts, war declaration) — decides whether the nation is ready for war.
 *  2. Province orders — recruits and buildings that fit the current objectives and budget.
 *  3. Military — attacks when forecasts are favourable, reinforces threatened provinces, marches to the front.
 */
export function runAiTurn(state: GameState, nationId: NationId): void {
  if (state.status !== "playing") return;
  if (nationId === state.playerNation) return;
  if (!state.nations[nationId].alive) return;

  const ctx = makeAiContext(state, nationId);
  const diplomacy = runAiDiplomacy(state, ctx);
  if (state.status !== "playing") return;

  runAiProvinceOrders(state, ctx);
  if (state.status !== "playing") return;

  runAiMilitary(state, ctx, { skipTargets: diplomacy.skipTargets });
}
