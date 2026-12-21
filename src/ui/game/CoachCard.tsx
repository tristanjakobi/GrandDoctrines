import { AlertTriangle, ArrowRight, Check, CircleDot, Compass, Swords } from "lucide-react";
import { useGameStore } from "../../store/gameStore";
import { getNextStep, provinceDef } from "../../game";

const TONE_ICON = {
  orders: Compass,
  defense: AlertTriangle,
  end: Swords,
  info: CircleDot
} as const;

const CTA_LABEL: Record<NonNullable<ReturnType<typeof getNextStep>["cta"]>, string> = {
  "focus-army": "Select this army",
  "open-orders": "Show me",
  "end-turn": "End Turn"
};

export function CoachCard() {
  const game = useGameStore((state) => state.game);
  const selectedArmyId = useGameStore((state) => state.selectedArmyId);
  const pendingTargetId = useGameStore((state) => state.pendingTargetId);
  const setTab = useGameStore((state) => state.setTab);
  const focusArmy = useGameStore((state) => state.focusArmy);
  const selectProvince = useGameStore((state) => state.selectProvince);
  const endTurnRequest = useGameStore((state) => state.endTurnRequest);
  if (!game || game.status !== "playing") return null;

  let advice = getNextStep(game);
  const selectedArmy = selectedArmyId ? game.armies[selectedArmyId] : null;

  // Selection and pending previews live in UI state, so refine the engine advice with them.
  if (selectedArmy && pendingTargetId) {
    const target = provinceDef(pendingTargetId);
    const isMarch = game.provinces[pendingTargetId].owner === game.playerNation;
    const merging = isMarch && Object.values(game.armies).some((candidate) => candidate.provinceId === pendingTargetId && candidate.id !== selectedArmy.id);
    advice = {
      id: "confirm-order",
      title: isMarch ? (merging ? `Confirm the merge at ${target.name}` : `Confirm the march to ${target.name}`) : `Confirm the attack on ${target.name}`,
      body: isMarch
        ? "Check the details in the Orders tab, then confirm. Nothing moves until you press the confirm button."
        : "Review the odds, expected losses, and any war declaration in the Orders tab. Nothing happens until you confirm.",
      tone: "orders",
      cta: undefined
    };
  } else if (
    selectedArmy &&
    selectedArmy.movesLeft > 0 &&
    (advice.id === "tutorial-army" || advice.id === "army-waiting")
  ) {
    advice = {
      id: "choose-destination",
      title: "Choose a destination",
      body: `${selectedArmy.name} is selected. Dashed provinces show every march and attack — hover one for the odds, then click it to open a preview. You can also choose from the list in the Orders tab.`,
      tone: "orders",
      cta: undefined
    };
  }

  const Icon = TONE_ICON[advice.tone];
  const tutorial = game.tutorial;
  const showChecklist = tutorial.active && !tutorial.completed;
  const items = [
    { label: "Order an army", done: tutorial.movedArmy },
    { label: "Recruit a unit", done: tutorial.recruited },
    { label: "Build", done: tutorial.built },
    { label: "End turn", done: tutorial.endedTurn }
  ];
  const doneCount = items.filter((item) => item.done).length;

  const handleCta = () => {
    switch (advice.cta) {
      case "focus-army":
        if (advice.focusArmyId) focusArmy(advice.focusArmyId);
        else setTab("orders");
        break;
      case "open-orders":
        if (advice.focusProvinceId) selectProvince(advice.focusProvinceId);
        else setTab("orders");
        break;
      case "end-turn":
        endTurnRequest();
        break;
      default:
        break;
    }
  };

  return (
    <section className={`coach-card tone-${advice.tone}`} aria-label="Next step advice">
      <div className="coach-head">
        <span className="coach-kicker">
          <Icon size={14} /> Next step
        </span>
        {showChecklist ? (
          <span className="coach-progress">
            First campaign · {doneCount}/4
          </span>
        ) : (
          <span className="coach-turn">Turn {game.turn}</span>
        )}
      </div>
      <h2 className="coach-title">{advice.title}</h2>
      <p className="coach-body">{advice.body}</p>

      {showChecklist ? (
        <ul className="coach-checklist" aria-label="Guided campaign checklist">
          {items.map((item) => (
            <li key={item.label} className={item.done ? "is-done" : ""}>
              <span className="coach-check">{item.done ? <Check size={11} strokeWidth={3.2} /> : null}</span>
              {item.label}
            </li>
          ))}
        </ul>
      ) : null}

      {advice.cta ? (
        <button type="button" className="btn btn-gold btn-sm coach-cta" onClick={handleCta}>
          {CTA_LABEL[advice.cta]}
          <ArrowRight size={15} />
        </button>
      ) : null}
    </section>
  );
}
