import { AlertTriangle, ArrowRight, CircleDot, Compass, Swords } from "lucide-react";
import { useGameStore } from "../../store/gameStore";
import { getNextStep, provinceDef } from "../../game";

const TONE_ICON = {
  orders: Compass,
  defense: AlertTriangle,
  end: Swords,
  info: CircleDot
} as const;

const CTA_LABEL: Record<NonNullable<ReturnType<typeof getNextStep>["cta"]>, string> = {
  "focus-army": "Select army",
  "open-orders": "Show me",
  "open-build": "Open Build",
  "end-turn": "End turn"
};

export function CoachCard() {
  const game = useGameStore((state) => state.game);
  const selectedArmyId = useGameStore((state) => state.selectedArmyId);
  const pendingTargetId = useGameStore((state) => state.pendingTargetId);
  const setTab = useGameStore((state) => state.setTab);
  const focusArmy = useGameStore((state) => state.focusArmy);
  const selectProvince = useGameStore((state) => state.selectProvince);
  const focusProvinceForBuild = useGameStore((state) => state.focusProvinceForBuild);
  const endTurnRequest = useGameStore((state) => state.endTurnRequest);
  if (!game || game.status !== "playing") return null;

  let advice = getNextStep(game);
  const selectedArmy = selectedArmyId ? game.armies[selectedArmyId] : null;

  // Selection and pending previews live in UI state, so refine the engine advice with them.
  if (selectedArmy && pendingTargetId) {
    const target = provinceDef(pendingTargetId);
    const isMarch = game.provinces[pendingTargetId].owner === game.playerNation;
    const merging =
      isMarch && Object.values(game.armies).some((candidate) => candidate.provinceId === pendingTargetId && candidate.id !== selectedArmy.id);
    advice = {
      id: "confirm-order",
      title: isMarch ? (merging ? `Merge at ${target.name}?` : `March to ${target.name}?`) : `Attack ${target.name}?`,
      body: isMarch ? "" : "Check the odds, then confirm.",
      tone: "orders",
      cta: undefined
    };
  } else if (selectedArmy && selectedArmy.movesLeft > 0 && (advice.id === "tutorial-army" || advice.id === "army-waiting")) {
    advice = {
      id: "choose-destination",
      title: "Click a dashed province",
      body: "",
      tone: "orders",
      cta: undefined
    };
  }

  const Icon = TONE_ICON[advice.tone];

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
      case "open-build":
        focusProvinceForBuild(advice.focusProvinceId);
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
          <Icon size={13} /> Next step
        </span>
        {advice.cta ? (
          <button type="button" className="coach-cta" onClick={handleCta}>
            {CTA_LABEL[advice.cta]} <ArrowRight size={13} />
          </button>
        ) : null}
      </div>
      <h2 className="coach-title">{advice.title}</h2>
      {advice.body ? <p className="coach-body">{advice.body}</p> : null}
    </section>
  );
}
