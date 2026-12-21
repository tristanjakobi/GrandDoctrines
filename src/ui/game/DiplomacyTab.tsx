import { useState } from "react";
import { Check, Clock, Coins, Handshake, Lock, ScrollText, Swords, X } from "lucide-react";
import { Crest } from "../components/Crest";
import { useGameStore } from "../../store/gameStore";
import {
  getRelation,
  getVictoryPoints,
  hasActiveNap,
  hasActiveTruce,
  isAtWar,
  NATIONS,
  NATION_IDS,
  relationMood,
  relationStatusLabel,
  type GameState,
  type NationId,
  type OfferKind
} from "../../game";

const OFFER_COPY: Record<OfferKind, { title: string; body: string }> = {
  peace: {
    title: "Offers peace",
    body: "Ends the war now. A two-turn truce follows, so neither side can immediately re-declare war."
  },
  trade: {
    title: "Offers a trade pact",
    body: "Both nations earn 4 gold every turn for as long as the pact holds."
  },
  nap: {
    title: "Offers a non-aggression pact",
    body: "Neither side may declare war for 6 turns. Existing wars and other treaties are unaffected."
  }
};

const MOOD_CLASS: Record<string, string> = {
  Hostile: "is-hostile",
  Wary: "is-wary",
  Neutral: "is-neutral",
  Cordial: "is-cordial",
  Friendly: "is-friendly"
};

export function DiplomacyTab() {
  const game = useGameStore((state) => state.game);
  const respondOffer = useGameStore((state) => state.respondOffer);
  const act = useGameStore((state) => state.act);
  const [confirmWar, setConfirmWar] = useState<NationId | null>(null);
  if (!game) return null;

  const playerId = game.playerNation;
  const offers = game.pendingOffers.filter((offer) => offer.to === playerId && game.nations[offer.from].alive);
  const others = NATION_IDS.filter((id) => id !== playerId).sort((a, b) => {
    if (game.nations[a].alive !== game.nations[b].alive) return game.nations[a].alive ? -1 : 1;
    return getVictoryPoints(game, b) - getVictoryPoints(game, a);
  });

  return (
    <div className="diplomacy-tab">
      <div className="side-intro">
        <span className="side-kicker">Diplomacy</span>
        <h2>Foreign courts</h2>
        <p>
          Trade pacts fill both treasuries. Non-aggression pacts buy time. Rivals judge every offer by their
          own interests — and they remember who drew a blade.
        </p>
      </div>

      {offers.length > 0 ? (
        <section className="offer-section" aria-label="Offers awaiting your answer">
          <div className="section-heading-row">
            <span className="section-label">Awaiting your answer</span>
            <span className="section-count">{offers.length} open</span>
          </div>
          <ul className="offer-list">
            {offers.map((offer) => {
              const copy = OFFER_COPY[offer.kind];
              return (
                <li key={offer.id} className={`offer-card offer-${offer.kind}`}>
                  <div className="offer-head">
                    <Crest owner={offer.from} size="sm" />
                    <div>
                      <strong>{NATIONS[offer.from].name}</strong>
                      <span>{copy.title}</span>
                    </div>
                    {offer.kind === "peace" ? <Handshake size={17} /> : offer.kind === "trade" ? <Coins size={17} /> : <ScrollText size={17} />}
                  </div>
                  <p>{copy.body}</p>
                  <div className="offer-actions">
                    <button type="button" className="btn btn-ink btn-sm" onClick={() => respondOffer(offer.id, true)}>
                      <Check size={14} /> Accept
                    </button>
                    <button type="button" className="btn btn-ghost-ink btn-sm" onClick={() => respondOffer(offer.id, false)}>
                      <X size={14} /> Decline
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <div className="section-heading-row">
        <span className="section-label">The great powers</span>
        <span className="section-count">Victory Points shown</span>
      </div>

      <ul className="diplo-list">
        {others.map((otherId) => (
          <DiploCourtCard
            key={otherId}
            game={game}
            playerId={playerId}
            otherId={otherId}
            confirmingWar={confirmWar === otherId}
            onAskWar={() => setConfirmWar(otherId)}
            onCancelWar={() => setConfirmWar(null)}
            onDeclareWar={() => {
              setConfirmWar(null);
              act({ type: "diplomacy", target: otherId, action: "war" });
            }}
            onAction={(action) => act({ type: "diplomacy", target: otherId, action })}
          />
        ))}
      </ul>

      <div className="side-tip">
        <ScrollText size={15} />
        <p>
          Rival nations trade, sign pacts, and make peace among themselves too. Big changes are always listed
          in the <strong>World Dispatch</strong> after you end your turn.
        </p>
      </div>

    </div>
  );
}

interface DiploCourtCardProps {
  game: GameState;
  playerId: NationId;
  otherId: NationId;
  confirmingWar: boolean;
  onAskWar: () => void;
  onCancelWar: () => void;
  onDeclareWar: () => void;
  onAction: (action: "trade" | "nap" | "peace") => void;
}

function DiploCourtCard({
  game,
  playerId,
  otherId,
  confirmingWar,
  onAskWar,
  onCancelWar,
  onDeclareWar,
  onAction
}: DiploCourtCardProps) {
  const other = game.nations[otherId];
  const def = NATIONS[otherId];
  const relation = getRelation(game, playerId, otherId);
  const mood = relationMood(relation.relations);
  const war = isAtWar(game, playerId, otherId);
  const trade = relation.trade && other.alive && !war;
  const nap = hasActiveNap(game, playerId, otherId);
  const truce = hasActiveTruce(game, playerId, otherId);
  const vp = getVictoryPoints(game, otherId);
  const warBlockedReason = nap
    ? `Non-aggression pact lasts until turn ${relation.nonAggressionUntilTurn}.`
    : truce
      ? `Truce holds until turn ${relation.truceUntilTurn}.`
      : null;

  return (
    <li className={`diplo-card ${war ? "is-at-war" : ""} ${!other.alive ? "is-eliminated" : ""}`}>
      <div className="diplo-head">
        <Crest owner={otherId} size="md" dimmed={!other.alive} />
        <div className="diplo-title">
          <strong>{def.name}</strong>
          <span>{other.alive ? `Led by ${def.leader}` : "Wiped off the map"}</span>
        </div>
        <div className="diplo-vp" title={`${vp} Victory Points`}>
          <strong>{vp}</strong>
          <span>VP</span>
        </div>
      </div>

      {other.alive ? (
        <>
          <div className="diplo-mood-row">
            <span className={`mood-chip ${MOOD_CLASS[mood]}`}>{mood}</span>
            <div className="relation-meter" aria-hidden="true">
              <span className="relation-meter-mid" />
              <span
                className={`relation-meter-fill ${relation.relations >= 0 ? "is-positive" : "is-negative"}`}
                style={{
                  left: relation.relations >= 0 ? "50%" : `${50 + (relation.relations / 100) * 50}%`,
                  width: `${Math.abs(relation.relations) / 2}%`
                }}
              />
            </div>
            <span className="relation-value" title="Relations range from −100 (hostile) to +100 (friendly).">
              {relation.relations > 0 ? `+${relation.relations}` : relation.relations}
            </span>
          </div>

          <div className="status-chips">
            {war ? <span className="status-chip is-war"><Swords size={12} /> At war</span> : null}
            {trade ? <span className="status-chip is-good"><Coins size={12} /> Trade pact</span> : null}
            {nap ? <span className="status-chip is-info"><ScrollText size={12} /> Non-aggression to turn {relation.nonAggressionUntilTurn}</span> : null}
            {truce ? <span className="status-chip is-muted"><Clock size={12} /> Truce until turn {relation.truceUntilTurn}</span> : null}
            {!war && !trade && !nap && !truce ? <span className="status-chip is-muted">At peace</span> : null}
          </div>

          {confirmingWar ? (
            <div className="war-confirm">
              <p>
                <strong>Declare war on {def.shortName}?</strong> Trade is cancelled immediately. Their armies
                and yours can attack each other from now on.
              </p>
              <div className="war-confirm-actions">
                <button type="button" className="btn btn-danger btn-sm" onClick={onDeclareWar}>
                  <Swords size={14} /> Declare war
                </button>
                <button type="button" className="btn btn-ghost-ink btn-sm" onClick={onCancelWar}>
                  Cancel
                </button>
              </div>
            </div>
          ) : war ? (
            <div className="diplo-actions">
              <button
                type="button"
                className="btn btn-outline-ink btn-sm"
                onClick={() => onAction("peace")}
                title="Ask for peace. They accept if they are losing, stalemated, or their capital is threatened."
              >
                <Handshake size={14} /> Offer peace
                <span className="action-hint">They may refuse</span>
              </button>
            </div>
          ) : (
            <div className="diplo-actions">
              {!trade ? (
                <button
                  type="button"
                  className="btn btn-outline-ink btn-sm"
                  onClick={() => onAction("trade")}
                  title="Both sides earn trade income each turn. Rivals usually accept unless relations are poor or they plan to attack you."
                >
                  <Coins size={14} /> Trade pact
                </button>
              ) : null}
              {!nap ? (
                <button
                  type="button"
                  className="btn btn-outline-ink btn-sm"
                  onClick={() => onAction("nap")}
                  title="Neither side may declare war for 6 turns. Easier to get when you are stronger or relations are warm."
                >
                  <ScrollText size={14} /> Non-aggression
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn-danger-outline btn-sm"
                onClick={onAskWar}
                disabled={Boolean(warBlockedReason)}
                title={warBlockedReason ?? `Declare war on ${def.shortName}.`}
              >
                <Swords size={14} /> Declare war
              </button>
            </div>
          )}

          {warBlockedReason && !war && !confirmingWar ? (
            <p className="diplo-blocked-note"><Lock size={12} /> {warBlockedReason}</p>
          ) : null}
          <span className="sr-only">Status: {relationStatusLabel(game, playerId, otherId)}</span>
        </>
      ) : (
        <div className="status-chips">
          <span className="status-chip is-muted">No court, no army, no threat</span>
        </div>
      )}
    </li>
  );
}
