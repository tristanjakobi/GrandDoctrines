import { useEffect, useRef } from "react";
import { ArrowRight, Hammer, Handshake, ScrollText, Swords } from "lucide-react";
import { useGameStore, type PanelTab } from "../../store/gameStore";
import { getEndTurnWarnings } from "../../game";
import { OrdersTab } from "./OrdersTab";
import { BuildTab } from "./BuildTab";
import { ArmyTab } from "./ArmyTab";
import { DiplomacyTab } from "./DiplomacyTab";
import { CoachCard } from "./CoachCard";

const TABS: Array<{ id: PanelTab; label: string; icon: typeof ScrollText }> = [
  { id: "orders", label: "Orders", icon: ScrollText },
  { id: "build", label: "Build", icon: Hammer },
  { id: "army", label: "Army", icon: Swords },
  { id: "diplomacy", label: "Diplomacy", icon: Handshake }
];

export function SidePanel() {
  const game = useGameStore((state) => state.game);
  const tab = useGameStore((state) => state.tab);
  const selectedArmyId = useGameStore((state) => state.selectedArmyId);
  const selectedProvinceId = useGameStore((state) => state.selectedProvinceId);
  const pendingTargetId = useGameStore((state) => state.pendingTargetId);
  const setTab = useGameStore((state) => state.setTab);
  const endTurnRequest = useGameStore((state) => state.endTurnRequest);
  const bodyRef = useRef<HTMLDivElement>(null);

  // Whenever the panel changes context (tab, selection, or preview), start reading from the top.
  useEffect(() => {
    const body = bodyRef.current;
    if (body) body.scrollTop = 0;
  }, [tab, selectedArmyId, selectedProvinceId, pendingTargetId]);

  if (!game) return null;

  const playerId = game.playerNation;
  const openOffers = game.pendingOffers.filter((offer) => offer.to === playerId && game.nations[offer.from].alive).length;
  const warnings = getEndTurnWarnings(game);
  const canEndTurn = game.status === "playing";

  return (
    <aside className="side-panel" aria-label="Command panel">
      <div className="side-tabs" role="tablist" aria-label="Command tabs">
        {TABS.map((item) => {
          const Icon = item.icon;
          const selected = tab === item.id;
          const badge = item.id === "diplomacy" && openOffers > 0 ? String(openOffers) : null;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={selected}
              aria-controls={`panel-${item.id}`}
              className={`side-tab ${selected ? "is-active" : ""}`}
              onClick={() => setTab(item.id)}
            >
              <Icon size={16} />
              <span>{item.label}</span>
              {badge ? <span className="tab-badge">{badge}</span> : null}
            </button>
          );
        })}
      </div>

      <div className="side-body" ref={bodyRef} role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        <div className="side-coach-mobile">
          <CoachCard />
        </div>
        {tab === "orders" ? <OrdersTab /> : null}
        {tab === "build" ? <BuildTab /> : null}
        {tab === "army" ? <ArmyTab /> : null}
        {tab === "diplomacy" ? <DiplomacyTab /> : null}
      </div>

      <div className="side-footer">
        <div className="end-turn-status">
          {warnings.length > 0 ? (
            <>
              <span className="end-turn-status-dot" />
              <span>
                {warnings[0].text}
                {warnings.length > 1 ? ` · +${warnings.length - 1} more` : ""}
              </span>
            </>
          ) : (
            <>
              <span className="end-turn-status-dot is-clear" />
              <span>All orders given.</span>
            </>
          )}
        </div>
        <button
          type="button"
          className="end-turn-btn"
          onClick={endTurnRequest}
          disabled={!canEndTurn}
          title="End your turn. Rival nations act, then you collect income and a new turn begins."
        >
          <span>
            End Turn <small>Turn {game.turn}</small>
          </span>
          <ArrowRight size={19} />
        </button>
      </div>
    </aside>
  );
}
