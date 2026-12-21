import { ArrowRight, BookOpen, Factory, Hourglass, Sparkles, Swords } from "lucide-react";
import { Modal } from "../components/Modal";
import { Crest } from "../components/Crest";
import { useGameStore } from "../../store/gameStore";
import { NATIONS, VICTORY_VP_REQUIRED } from "../../game";

const QUICK_STEPS = [
  {
    icon: Swords,
    title: "Order your armies",
    body: "Click an army, then a dashed province. Attacks show the odds first."
  },
  {
    icon: Factory,
    title: "Recruit & build",
    body: "Recruit in the Orders tab. Build from the Build tab."
  },
  {
    icon: Hourglass,
    title: "End the turn",
    body: "Rivals move, then you collect gold and manpower."
  }
];

export function IntroModal() {
  const game = useGameStore((state) => state.game);
  const closeModal = useGameStore((state) => state.closeModal);
  const openHelp = useGameStore((state) => state.openHelp);
  if (!game) return null;

  const nation = NATIONS[game.playerNation];

  return (
    <Modal className="intro-modal" onClose={closeModal} labelledBy="intro-title" dismissOnBackdrop={false}>
      <div className="intro-header">
        <div className="intro-crest-wrap">
          <Crest owner={game.playerNation} size="xl" />
        </div>
        <div>
          <span className="eyebrow">Turn 1</span>
          <h2 id="intro-title">Your first command</h2>
          <p>
            You lead the <strong>{nation.name}</strong>. Reach{" "}
            <strong>{VICTORY_VP_REQUIRED} Victory Points</strong> to win.
          </p>
        </div>
      </div>

      <div className="intro-steps">
        {QUICK_STEPS.map((step, index) => {
          const Icon = step.icon;
          return (
            <div className="intro-step" key={step.title}>
              <span className="intro-step-num">{index + 1}</span>
              <span className="intro-step-icon"><Icon size={19} /></span>
              <div>
                <strong>{step.title}</strong>
                <p>{step.body}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="intro-tip">
        <Sparkles size={17} />
        <p>
          The <strong>Next Step</strong> card guides your first turn. Press <kbd>?</kbd> for the Field Manual.
        </p>
      </div>

      <div className="intro-actions">
        <button type="button" className="btn btn-gold btn-lg btn-block" onClick={closeModal}>
          Take command <ArrowRight size={18} />
        </button>
        <button type="button" className="intro-manual-link" onClick={openHelp}>
          <BookOpen size={14} /> Field Manual
        </button>
      </div>
    </Modal>
  );
}
