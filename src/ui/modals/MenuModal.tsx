import { ArrowRight, BookOpen, LogOut, Play, RotateCcw } from "lucide-react";
import { Modal } from "../components/Modal";
import { Crest } from "../components/Crest";
import { useGameStore } from "../../store/gameStore";
import { getVictoryPoints, NATIONS, VICTORY_VP_REQUIRED } from "../../game";

export function MenuModal() {
  const game = useGameStore((state) => state.game);
  const closeModal = useGameStore((state) => state.closeModal);
  const openHelp = useGameStore((state) => state.openHelp);
  const backToMenu = useGameStore((state) => state.backToMenu);
  const restartCampaign = useGameStore((state) => state.restartCampaign);
  if (!game) return null;

  const nation = NATIONS[game.playerNation];
  const vp = getVictoryPoints(game, game.playerNation);

  return (
    <Modal className="menu-modal" onClose={closeModal} labelledBy="menu-title">
      <span className="eyebrow">Campaign menu</span>
      <h2 id="menu-title">Paused</h2>

      <div className="menu-summary">
        <Crest owner={game.playerNation} size="lg" />
        <div>
          <strong>{nation.name}</strong>
          <span>Turn {game.turn} · {vp} / {VICTORY_VP_REQUIRED} Victory Points</span>
        </div>
      </div>

      <div className="menu-actions">
        <button type="button" className="btn btn-gold btn-lg btn-block" onClick={closeModal} autoFocus>
          <Play size={17} fill="currentColor" /> Resume campaign
        </button>
        <button type="button" className="btn btn-outline-ink btn-block" onClick={openHelp}>
          <BookOpen size={16} /> Field Manual
        </button>
        <button type="button" className="btn btn-ghost-ink btn-block" onClick={backToMenu}>
          <LogOut size={16} /> Save &amp; exit to main menu
        </button>
        <button type="button" className="btn btn-ghost-ink btn-block" onClick={restartCampaign}>
          <RotateCcw size={16} /> Start a new campaign <ArrowRight size={15} />
        </button>
      </div>

      <p className="menu-note">
        Your campaign is saved automatically after every order. Starting a new campaign keeps this save until
        you actually begin the new one.
      </p>
    </Modal>
  );
}
