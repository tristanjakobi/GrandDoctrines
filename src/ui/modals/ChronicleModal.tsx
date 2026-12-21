import { AlertTriangle, Flag, Handshake, Info, ScrollText, Swords } from "lucide-react";
import { Modal } from "../components/Modal";
import { Crest } from "../components/Crest";
import { useGameStore } from "../../store/gameStore";
import type { EventTone } from "../../game";

const TONE_ICON: Record<EventTone, typeof Info> = {
  neutral: Info,
  good: Flag,
  bad: AlertTriangle,
  war: Swords,
  diplomacy: Handshake,
  warning: AlertTriangle
};

export function ChronicleModal() {
  const game = useGameStore((state) => state.game);
  const closeModal = useGameStore((state) => state.closeModal);
  if (!game) return null;

  const events = [...game.log].slice(-90).reverse();

  return (
    <Modal className="chronicle-modal" onClose={closeModal} labelledBy="chronicle-title">
      <div className="chronicle-head">
        <span className="help-book-icon"><ScrollText size={22} /></span>
        <div>
          <span className="eyebrow">Chronicle</span>
          <h2 id="chronicle-title">Dispatches from Elyria</h2>
          <p>Every event of your campaign, newest first.</p>
        </div>
      </div>

      <ul className="chronicle-list">
        {events.map((event) => {
          const Icon = TONE_ICON[event.tone] ?? Info;
          return (
            <li key={event.id} className={`chronicle-row tone-${event.tone}`}>
              <span className="chronicle-turn">T{event.turn}</span>
              <span className="chronicle-icon"><Icon size={14} /></span>
              <p>{event.text}</p>
              {event.nationId ? <Crest owner={event.nationId} size="xs" /> : null}
            </li>
          );
        })}
      </ul>

      <div className="help-footer">
        <span>{events.length} dispatches shown</span>
        <button type="button" className="btn btn-ink btn-sm" onClick={closeModal}>Close</button>
      </div>
    </Modal>
  );
}
