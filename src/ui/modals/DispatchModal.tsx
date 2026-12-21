import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  Coins,
  Flag,
  Handshake,
  Info,
  Newspaper,
  ScrollText,
  Swords,
  Trophy,
  Users,
  X
} from "lucide-react";
import { Modal } from "../components/Modal";
import { Crest } from "../components/Crest";
import { useGameStore } from "../../store/gameStore";
import {
  NATIONS,
  standings,
  VICTORY_VP_REQUIRED,
  type EventTone,
  type GameEvent,
  type OfferKind
} from "../../game";

const TONE_ICON: Record<EventTone, typeof Swords> = {
  neutral: Info,
  good: Flag,
  bad: AlertTriangle,
  war: Swords,
  diplomacy: Handshake,
  warning: AlertTriangle
};

const OFFER_LABEL: Record<OfferKind, { title: string; accept: string }> = {
  peace: { title: "offers peace", accept: "Accept peace" },
  trade: { title: "offers a trade pact", accept: "Accept trade pact" },
  nap: { title: "offers a non-aggression pact", accept: "Accept pact" }
};

export function DispatchModal() {
  const game = useGameStore((state) => state.game);
  const dismissDispatch = useGameStore((state) => state.dismissDispatch);
  const respondOffer = useGameStore((state) => state.respondOffer);
  const openHelp = useGameStore((state) => state.openHelp);
  if (!game) return null;

  const report = game.lastReport;
  if (!report) return null;
  const playerId = game.playerNation;
  const finance = report.finance;
  const rows = standings(game);
  const openOffers = report.newOffers.filter((offer) => game.pendingOffers.some((pending) => pending.id === offer.id));
  const headlineCount = report.headlines.length;

  return (
    <Modal
      className="dispatch-modal"
      onClose={dismissDispatch}
      labelledBy="dispatch-title"
      closeLabel="Close dispatch"
    >
      <div className="dispatch-head">
        <div className="dispatch-head-icon">
          <Newspaper size={24} />
        </div>
        <div>
          <span className="eyebrow">World Dispatch · Turn {report.completedTurn} ended</span>
          <h2 id="dispatch-title">Turn {game.turn} begins</h2>
          <p>While your orders were carried out, the rival courts were busy.</p>
        </div>
      </div>

      <div className="dispatch-grid">
        <div className="dispatch-main">
          {openOffers.length > 0 ? (
            <section className="dispatch-offers" aria-label="New diplomatic offers">
              <div className="dispatch-section-title">
                <Handshake size={15} /> Envoys await your answer
              </div>
              <ul className="dispatch-offer-list">
                {openOffers.map((offer) => {
                  const copy = OFFER_LABEL[offer.kind];
                  return (
                    <li key={offer.id} className={`dispatch-offer-card offer-${offer.kind}`}>
                      <div className="dispatch-offer-main">
                        <Crest owner={offer.from} size="sm" />
                        <p>
                          <strong>{NATIONS[offer.from].name}</strong> {copy.title}.
                        </p>
                      </div>
                      <div className="dispatch-offer-actions">
                        <button type="button" className="btn btn-ink btn-sm" onClick={() => respondOffer(offer.id, true)}>
                          <Check size={14} /> {copy.accept}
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

          <div className="dispatch-section-title">
            <ScrollText size={15} /> Headlines
            <span className="dispatch-count">{headlineCount === 0 ? "A quiet month" : `${headlineCount} ${headlineCount === 1 ? "story" : "stories"}`}</span>
          </div>

          {headlineCount === 0 ? (
            <div className="dispatch-quiet">
              <Info size={17} />
              <p>
                No armies marched and no treaties were signed. Rivals drilled their troops and counted their
                coins. A good turn to build or recruit in peace.
              </p>
            </div>
          ) : (
            <ul className="headline-list">
              {report.headlines.map((event) => (
                <HeadlineRow key={event.id} event={event} playerNation={playerId} />
              ))}
            </ul>
          )}
        </div>

        <aside className="dispatch-side">
          <div className="dispatch-section-title">
            <Coins size={15} /> Treasury report
          </div>
          <div className="finance-card">
            <div className="finance-row">
              <span>Taxes &amp; economy buildings</span>
              <strong className="is-positive">+{finance.baseTax}</strong>
            </div>
            <div className="finance-row">
              <span>Trade pacts</span>
              <strong className={finance.trade > 0 ? "is-positive" : ""}>+{finance.trade}</strong>
            </div>
            <div className="finance-row">
              <span>Army upkeep</span>
              <strong className="is-negative">−{finance.upkeep}</strong>
            </div>
            <div className="finance-row is-total">
              <span>Net this turn</span>
              <strong className={finance.net >= 0 ? "is-positive" : "is-negative"}>
                {finance.net >= 0 ? "+" : ""}
                {finance.net}
              </strong>
            </div>
            <div className="finance-treasury">
              <span>Treasury</span>
              <strong>
                {finance.treasuryBefore} <ArrowRight size={14} /> {finance.treasuryAfter}
              </strong>
            </div>
            <div className="finance-treasury">
              <span>Manpower growth</span>
              <strong className="is-positive">+{finance.manpowerGain}</strong>
            </div>
          </div>

          <div className="dispatch-section-title">
            <Trophy size={15} /> Standings
          </div>
          <ol className="standings-list">
            {rows.map((row, index) => (
              <li key={row.nationId} className={`${row.isPlayer ? "is-player" : ""} ${!row.alive ? "is-eliminated" : ""}`}>
                <span className="standing-rank">{index + 1}</span>
                <Crest owner={row.nationId} size="xs" dimmed={!row.alive} />
                <span className="standing-name">
                  <strong>{row.shortName}</strong>
                  <span>{row.alive ? `${row.provinces} provinces · ${row.armyStrength} army` : "Wiped off the map"}</span>
                </span>
                <span className="standing-vp">
                  <strong>{row.vp}</strong>
                  <span>/ {VICTORY_VP_REQUIRED}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="dispatch-side-note">
            <Users size={13} /> First to {VICTORY_VP_REQUIRED} Victory Points wins. The bar fills as nations
            close in.
          </p>
        </aside>
      </div>

      <div className="dispatch-footer">
        <button type="button" className="dispatch-manual-link" onClick={openHelp}>
          <BookOpen size={14} /> Field Manual
        </button>
        <button type="button" className="btn btn-ink btn-lg dispatch-begin-btn" onClick={dismissDispatch}>
          Begin Turn {game.turn} <ArrowRight size={18} />
        </button>
      </div>
    </Modal>
  );
}

function HeadlineRow({ event, playerNation }: { event: GameEvent; playerNation: string }) {
  const Icon = TONE_ICON[event.tone] ?? Info;
  const mentionsPlayer =
    event.nationId === playerNation ||
    (event.text.includes("you") && (event.text.includes("You") || event.text.includes("your")));
  return (
    <li className={`headline-row tone-${event.tone} ${mentionsPlayer ? "mentions-player" : ""}`}>
      <span className="headline-icon"><Icon size={15} /></span>
      <p>{event.text}</p>
      {event.nationId ? (
        <span className="headline-crest">
          <Crest owner={event.nationId} size="xs" />
        </span>
      ) : null}
    </li>
  );
}
