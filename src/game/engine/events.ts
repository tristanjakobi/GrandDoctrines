import { EVENT_TONE_BY_KIND } from "../constants";
import type { EventKind, EventTone, GameEvent, GameState, NationId } from "../types";

export interface EventInput {
  kind: EventKind;
  text: string;
  nationId?: NationId;
  tone?: EventTone;
  headline?: boolean;
}

const MAX_LOG_ENTRIES = 160;

/** Appends an event to the world log and returns it. */
export function addEvent(state: GameState, input: EventInput): GameEvent {
  const event: GameEvent = {
    id: state.nextEventSeq,
    turn: state.turn,
    kind: input.kind,
    tone: input.tone ?? EVENT_TONE_BY_KIND[input.kind],
    text: input.text,
    nationId: input.nationId,
    headline: input.headline ?? false
  };
  state.nextEventSeq += 1;
  state.log.push(event);
  if (state.log.length > MAX_LOG_ENTRIES) {
    state.log.splice(0, state.log.length - MAX_LOG_ENTRIES);
  }
  return event;
}
