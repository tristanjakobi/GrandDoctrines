import { CircleHelp, Coins, Menu, Swords, Trophy, Users } from "lucide-react";
import { Crest } from "../components/Crest";
import { useGameStore } from "../../store/gameStore";
import {
  armiesOf,
  computeFinance,
  getVictoryPoints,
  NATIONS,
  standings,
  totalArmyStrength,
  VICTORY_VP_REQUIRED
} from "../../game";

const SEASONS = ["Spring", "Summer", "Autumn", "Winter"];

export function TopBar() {
  const game = useGameStore((state) => state.game);
  const setTab = useGameStore((state) => state.setTab);
  const openHelp = useGameStore((state) => state.openHelp);
  const openModal = useGameStore((state) => state.openModal);
  if (!game) return null;

  const playerId = game.playerNation;
  const nation = NATIONS[playerId];
  const player = game.nations[playerId];
  const finance = computeFinance(game, playerId);
  const vp = getVictoryPoints(game, playerId);
  const rows = standings(game).filter((row) => row.alive);
  // Rank by Victory Points only; ties share the better rank.
  const rank = 1 + rows.filter((row) => row.vp > vp).length;
  const tiedAtTop = rank === 1 && rows.some((row) => row.nationId !== playerId && row.vp === vp);
  const rankLabel = rank === 1 ? (tiedAtTop ? "Tied for the lead" : "Leading the world") : `${ordinal(rank)} place`;
  const topRival = rows.find((row) => row.nationId !== playerId && row.vp > vp) ?? null;
  const season = SEASONS[(game.turn - 1) % 4];
  const year = 87 + Math.floor((game.turn - 1) / 4);
  const progress = Math.min(100, Math.round((vp / VICTORY_VP_REQUIRED) * 100));
  const armyStrength = totalArmyStrength(game, playerId);
  const armyCount = armiesOf(game, playerId).length;
  const roleTotals = { infantry: 0, cavalry: 0, ranged: 0 };
  for (const army of armiesOf(game, playerId)) {
    roleTotals.infantry += army.units.infantry;
    roleTotals.cavalry += army.units.cavalry;
    roleTotals.ranged += army.units.ranged;
  }

  const treasuryTitle = [
    `${finance.baseTax} from province taxes and economy buildings`,
    finance.trade > 0 ? `+${finance.trade} from trade pacts` : null,
    `−${finance.upkeep} army upkeep (1 gold per 4 strength)`,
    `= ${finance.net >= 0 ? "+" : ""}${finance.net} per turn`,
    `You field ${armyStrength} strength.`
  ]
    .filter(Boolean)
    .join("\n");

  const armyTitle = [
    `${armyStrength} field strength across ${armyCount} armies`,
    `Infantry ${roleTotals.infantry} · Cavalry ${roleTotals.cavalry} · Ranged ${roleTotals.ranged}`,
    "Click to open your army roster and counter guide."
  ].join("\n");

  const standingsTitle = rows
    .map((row, index) => `${index + 1}. ${row.name} — ${row.vp} VP${row.isPlayer ? " (you)" : ""}`)
    .join("\n");

  return (
    <header className="topbar">
      <div className="topbar-identity">
        <Crest owner={playerId} size="md" />
        <div className="topbar-nation">
          <strong>{nation.shortName}</strong>
          <span>
            {season}, Year {year}
          </span>
        </div>
        <span className="topbar-divider" aria-hidden="true" />
        <div className="topbar-turn" aria-label={`Turn ${game.turn}`}>
          <span className="topbar-turn-label">Turn</span>
          <span className="topbar-turn-number">{game.turn}</span>
        </div>
      </div>

      <div className="topbar-stats" role="group" aria-label="Nation resources">
        <div className="stat-chip" title={treasuryTitle}>
          <span className="stat-icon is-gold">
            <Coins size={17} />
          </span>
          <span className="stat-body">
            <span className="stat-value">{player.treasury}</span>
            <span className="stat-label">Treasury</span>
          </span>
          <span className={`stat-delta ${finance.net >= 0 ? "is-positive" : "is-negative"}`}>
            {finance.net >= 0 ? "+" : ""}
            {finance.net}/turn
          </span>
        </div>

        <div
          className="stat-chip"
          title={`${finance.manpowerGain} manpower per turn from your provinces. Recruiting costs manpower as well as gold — each unit type has its own price.`}
        >
          <span className="stat-icon is-blue">
            <Users size={17} />
          </span>
          <span className="stat-body">
            <span className="stat-value">{player.manpower}</span>
            <span className="stat-label">Manpower</span>
          </span>
          <span className="stat-delta is-positive">+{finance.manpowerGain}/turn</span>
        </div>

        <button type="button" className="stat-chip stat-button" onClick={() => setTab("army")} title={armyTitle}>
          <span className="stat-icon is-green">
            <Swords size={17} />
          </span>
          <span className="stat-body">
            <span className="stat-value">{armyStrength}</span>
            <span className="stat-label">Army</span>
          </span>
          <span className="stat-delta">{armyCount} armies</span>
        </button>

        <div className="stat-chip stat-victory" title={`Control ${VICTORY_VP_REQUIRED} of 56 Victory Points to win.\n\n${standingsTitle}`}>
          <span className="stat-icon is-crimson">
            <Trophy size={17} />
          </span>
          <span className="stat-body">
            <span className="stat-value">
              {vp}
              <small> / {VICTORY_VP_REQUIRED} VP</small>
            </span>
            <span className="stat-label">{rankLabel}</span>
          </span>
          <span className="stat-progress" aria-hidden="true">
            <span className={`stat-progress-fill ${progress >= 100 ? "is-full" : ""}`} style={{ width: `${progress}%` }} />
            {topRival ? (
              <span
                className="stat-progress-rival"
                style={{ left: `${Math.min(100, Math.round((topRival.vp / VICTORY_VP_REQUIRED) * 100))}%` }}
              />
            ) : null}
          </span>
        </div>
      </div>

      <div className="topbar-actions">
        <button type="button" className="topbar-action" onClick={openHelp} title="Open the Field Manual (?)" aria-label="Open the Field Manual">
          <CircleHelp size={18} />
          <span>Manual</span>
        </button>
        <button
          type="button"
          className="topbar-action topbar-menu-btn"
          onClick={() => openModal("menu")}
          title="Campaign menu"
          aria-label="Campaign menu"
        >
          <Menu size={19} />
        </button>
      </div>
    </header>
  );
}

function ordinal(n: number): string {
  if (n === 1) return "1st";
  if (n === 2) return "2nd";
  if (n === 3) return "3rd";
  return `${n}th`;
}
