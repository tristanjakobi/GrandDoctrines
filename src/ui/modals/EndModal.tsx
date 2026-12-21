import { ArrowRight, Coins, Crown, Flag, RotateCcw, Shield, Star, Swords, Trophy, Users } from "lucide-react";
import { Modal } from "../components/Modal";
import { Crest } from "../components/Crest";
import { useGameStore } from "../../store/gameStore";
import {
  getVictoryPoints,
  NATIONS,
  ownedProvinceCount,
  standings,
  VICTORY_VP_REQUIRED,
  type GameState
} from "../../game";

function outcomeCopy(game: GameState): { title: string; lede: string; reason: string } {
  const playerId = game.playerNation;
  const winnerName = game.winner ? NATIONS[game.winner].name : "No one";
  const vp = getVictoryPoints(game, playerId);

  if (game.status === "won") {
    if (game.winReason === "armistice") {
      return {
        title: "Victory by armistice",
        lede: `${NATIONS[playerId].name} stands first among the powers.`,
        reason: `You held ${vp} Victory Points after 45 turns.`
      };
    }
    return {
      title: "The war is won",
      lede: `Elyria bows to ${NATIONS[playerId].name}.`,
      reason: `You control ${vp} of 56 Victory Points.`
    };
  }

  if (game.winReason === "eliminated") {
    return {
      title: "Your nation is no more",
      lede: "Your last province has fallen.",
      reason: "Lose every province and you are out."
    };
  }

  if (game.winReason === "armistice") {
    return {
      title: "Defeat by armistice",
      lede: `${winnerName} won the armistice.`,
      reason: `You held ${vp} Victory Points after 45 turns.`
    };
  }

  if (game.winReason === "rival-victory") {
    return {
      title: "A rival wins the war",
      lede: `${winnerName} reached ${VICTORY_VP_REQUIRED} Victory Points.`,
      reason: `You held ${vp} Victory Points. Watch the leader's bar next time.`
    };
  }

  return {
    title: "Defeat",
    lede: `${winnerName} has won the war.`,
    reason: "Pick a new nation and try again."
  };
}

export function EndModal() {
  const game = useGameStore((state) => state.game);
  const playAgain = useGameStore((state) => state.playAgain);
  const restartCampaign = useGameStore((state) => state.restartCampaign);
  const backToMenu = useGameStore((state) => state.backToMenu);
  if (!game || game.status === "playing") return null;

  const won = game.status === "won";
  const playerId = game.playerNation;
  const nation = NATIONS[playerId];
  const copy = outcomeCopy(game);
  const vp = getVictoryPoints(game, playerId);
  const provinces = ownedProvinceCount(game, playerId);
  const rows = standings(game);

  return (
    <Modal
      className={`end-modal ${won ? "is-victory" : "is-defeat"}`}
      labelledBy="end-title"
      hideClose
      dismissOnBackdrop={false}
    >
      <div className="end-hero">
        <div className="end-rays" aria-hidden="true" />
        <div className="end-seal">
          {won ? <Crown size={34} /> : <Shield size={32} />}
        </div>
        <span className="eyebrow">{won ? "Victory" : "Defeat"} · {nation.name}</span>
        <h2 id="end-title">{copy.title}</h2>
        <p className="end-lede">{copy.lede}</p>
        <p className="end-reason">{copy.reason}</p>
      </div>

      <div className="end-stats">
        <div className="end-stat">
          <span className="end-stat-icon"><Trophy size={17} /></span>
          <span className="end-stat-label">Victory Points</span>
          <strong>{vp} <small>/ {VICTORY_VP_REQUIRED}</small></strong>
        </div>
        <div className="end-stat">
          <span className="end-stat-icon"><Flag size={17} /></span>
          <span className="end-stat-label">Provinces held</span>
          <strong>{provinces}</strong>
        </div>
        <div className="end-stat">
          <span className="end-stat-icon"><Swords size={17} /></span>
          <span className="end-stat-label">Battles won / lost</span>
          <strong>{game.stats.battlesWon} <small>/ {game.stats.battlesLost}</small></strong>
        </div>
        <div className="end-stat">
          <span className="end-stat-icon"><Star size={17} /></span>
          <span className="end-stat-label">Provinces captured</span>
          <strong>{game.stats.provincesCaptured}</strong>
        </div>
        <div className="end-stat">
          <span className="end-stat-icon"><Users size={17} /></span>
          <span className="end-stat-label">Recruitment orders</span>
          <strong>{game.stats.recruits}</strong>
        </div>
        <div className="end-stat">
          <span className="end-stat-icon"><Coins size={17} /></span>
          <span className="end-stat-label">Gold spent</span>
          <strong>{game.stats.goldSpent}</strong>
        </div>
      </div>

      <div className="end-standings">
        <span className="section-label">Final standings · Turn {game.turn}</span>
        <ol className="standings-list">
          {rows.map((row, index) => (
            <li key={row.nationId} className={`${row.isPlayer ? "is-player" : ""} ${!row.alive ? "is-eliminated" : ""}`}>
              <span className="standing-rank">{index + 1}</span>
              <Crest owner={row.nationId} size="xs" dimmed={!row.alive} />
              <span className="standing-name">
                <strong>{row.name}</strong>
                <span>{row.alive ? `${row.provinces} provinces · ${row.armyStrength} army strength` : "Wiped off the map"}</span>
              </span>
              <span className="standing-vp">
                <strong>{row.vp}</strong>
                <span>VP</span>
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div className="end-actions">
        <button type="button" className="btn btn-gold btn-lg" onClick={playAgain}>
          Play again as {nation.shortName} <ArrowRight size={18} />
        </button>
        <button type="button" className="btn btn-outline-ink btn-lg" onClick={restartCampaign}>
          <RotateCcw size={17} /> Change nation
        </button>
        <button type="button" className="btn btn-ghost-ink btn-lg" onClick={backToMenu}>
          Main menu
        </button>
      </div>
    </Modal>
  );
}
