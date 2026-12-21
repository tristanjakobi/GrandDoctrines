import { useEffect } from "react";
import { ChevronRight, Megaphone } from "lucide-react";
import { TopBar } from "../game/TopBar";
import { WorldMap } from "../game/WorldMap";
import { CoachCard } from "../game/CoachCard";
import { SidePanel } from "../game/SidePanel";
import { IntroModal } from "../modals/IntroModal";
import { EndTurnModal } from "../modals/EndTurnModal";
import { DispatchModal } from "../modals/DispatchModal";
import { MenuModal } from "../modals/MenuModal";
import { ChronicleModal } from "../modals/ChronicleModal";
import { EndModal } from "../modals/EndModal";
import { useGameStore } from "../../store/gameStore";
import { NATIONS, provinceDef, WORLD } from "../../game";

export function GameScreen() {
  const game = useGameStore((state) => state.game);
  const modal = useGameStore((state) => state.modal);
  const openModal = useGameStore((state) => state.openModal);
  const openHelp = useGameStore((state) => state.openHelp);
  const setTab = useGameStore((state) => state.setTab);

  // Keyboard shortcuts. Modal components handle their own Escape key.
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable) return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const current = useGameStore.getState();
      if (current.modal) return;

      if (event.key === "Escape") {
        if (current.pendingTargetId) current.clearTarget();
        else current.clearSelection();
      } else if (event.key === "?" || event.key.toLowerCase() === "h") {
        event.preventDefault();
        openHelp();
      } else if (event.key === "1") {
        setTab("orders");
      } else if (event.key === "2") {
        setTab("build");
      } else if (event.key === "3") {
        setTab("army");
      } else if (event.key === "4") {
        setTab("diplomacy");
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [openHelp, setTab]);

  if (!game) return null;

  const latestEvent = game.log.length > 0 ? game.log[game.log.length - 1] : null;
  // Keep the Next Step card on the side of the map away from the player's home region.
  const capitalX = provinceDef(NATIONS[game.playerNation].capitalProvinceId).label[0];
  const coachOnRight = capitalX < WORLD.width / 2;

  return (
    <div className="game-screen">
      <TopBar />
      <div className="game-body">
        <div className="map-column">
          <WorldMap />
          <div className={`map-overlay-coach ${coachOnRight ? "is-right" : ""}`}>
            <CoachCard />
          </div>
          {latestEvent ? (
            <button
              type="button"
              className={`map-ticker tone-${latestEvent.tone}`}
              onClick={() => openModal("chronicle")}
              title="Open the chronicle"
            >
              <span className="ticker-icon"><Megaphone size={15} /></span>
              <span className="ticker-text">
                <strong>Turn {latestEvent.turn}</strong> {latestEvent.text}
              </span>
              <ChevronRight size={15} className="ticker-arrow" />
            </button>
          ) : null}
        </div>
        <SidePanel />
      </div>

      {modal === "intro" ? <IntroModal /> : null}
      {modal === "endTurn" ? <EndTurnModal /> : null}
      {modal === "dispatch" ? <DispatchModal /> : null}
      {modal === "menu" ? <MenuModal /> : null}
      {modal === "chronicle" ? <ChronicleModal /> : null}
      {modal === "end" ? <EndModal /> : null}
    </div>
  );
}
