import { AlertTriangle, ArrowRight, Factory, Swords } from "lucide-react";
import { Modal } from "../components/Modal";
import { useGameStore } from "../../store/gameStore";
import { getEndTurnWarnings } from "../../game";

const WARNING_ICON = {
  armies: Swords,
  provinces: Factory
} as const;

export function EndTurnModal() {
  const game = useGameStore((state) => state.game);
  const closeModal = useGameStore((state) => state.closeModal);
  const confirmEndTurn = useGameStore((state) => state.confirmEndTurn);
  if (!game) return null;

  const warnings = getEndTurnWarnings(game);

  return (
    <Modal className="end-turn-modal" onClose={closeModal} labelledBy="end-turn-title">
      <div className="confirm-modal-head">
        <span className="confirm-icon is-warm"><AlertTriangle size={21} /></span>
        <div>
          <span className="eyebrow">Turn {game.turn}</span>
          <h2 id="end-turn-title">End the turn with orders still available?</h2>
        </div>
      </div>
      <p className="confirm-lede">
        You can still give these orders before the rival nations move:
      </p>
      <ul className="warning-list">
        {warnings.map((warning) => {
          const Icon = WARNING_ICON[warning.id];
          return (
            <li key={warning.id}>
              <span className="warning-icon"><Icon size={15} /></span>
              {warning.text}
            </li>
          );
        })}
      </ul>
      <p className="confirm-note">
        Unused actions do not carry over. When you end the turn, rivals act, you collect income and manpower,
        and Turn {game.turn + 1} begins.
      </p>
      <div className="confirm-actions">
        <button type="button" className="btn btn-gold btn-lg" onClick={closeModal} autoFocus>
          Keep playing
        </button>
        <button type="button" className="btn btn-ghost-ink btn-lg" onClick={confirmEndTurn}>
          End turn anyway <ArrowRight size={17} />
        </button>
      </div>
    </Modal>
  );
}
