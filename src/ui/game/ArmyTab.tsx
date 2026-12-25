import { Coins, Users } from "lucide-react";
import { RatingPips } from "./RatingPips";
import { RoleIcon } from "./RoleIcon";
import { useGameStore } from "../../store/gameStore";
import {
  getBuildingDefinition,
  getUnitDefinition,
  NATIONS,
  nationUnitTotals,
  ROLE_INFO,
  UNIT_ROLES
} from "../../game";

export function ArmyTab() {
  const game = useGameStore((state) => state.game);
  if (!game) return null;

  const playerId = game.playerNation;
  const nation = NATIONS[playerId];
  const totals = nationUnitTotals(game, playerId);
  const militaryBuilding = getBuildingDefinition(playerId, "military");

  return (
    <div className="army-tab">
      <div className="side-intro">
        <h2>Army</h2>
      </div>

      {/* Counter cycle */}
      <section className="counter-lines" aria-label="Unit counter cycle">
        {UNIT_ROLES.map((role) => {
          const info = ROLE_INFO[role];
          const beaten = ROLE_INFO[info.beats];
          return (
            <div className="counter-line" key={role}>
              <span className="counter-role" style={{ color: info.color }}>
                <RoleIcon role={role} size={14} /> {info.name}
              </span>
              <span className="counter-arrow">beats</span>
              <span className="counter-role" style={{ color: beaten.color }}>
                <RoleIcon role={beaten.role} size={14} /> {beaten.name}
              </span>
              <span className="counter-bonus">+35%</span>
            </div>
          );
        })}
      </section>

      {/* Unit roster */}
      <div className="section-heading-row">
        <span className="section-label">Units</span>
      </div>

      <div className="unit-list">
        {UNIT_ROLES.map((role) => {
          const info = ROLE_INFO[role];
          const unit = getUnitDefinition(playerId, role);
          const isSignature = nation.signatureRole === role;
          return (
            <article
              key={role}
              className={`unit-row role-${role} ${isSignature ? "is-signature" : ""}`}
              style={{ ["--role-color" as string]: info.color }}
            >
              <div className="unit-row-head">
                <span className="unit-row-icon"><RoleIcon role={role} size={18} /></span>
                <div className="unit-title">
                  <span className="unit-role-label">
                    {info.name}
                    {isSignature ? " · Signature" : ""}
                  </span>
                  <h3>{unit.name}</h3>
                </div>
                <div className="unit-strength" title={`${totals[role]} of ${info.name} across your armies`}>
                  <strong>{totals[role]}</strong>
                </div>
              </div>
              <div className="unit-stats">
                <RatingPips kind="attack" value={unit.attackRating} />
                <RatingPips kind="defense" value={unit.defenseRating} />
                <span className="unit-cost"><Coins size={12} /> {unit.costGold}</span>
                <span className="unit-cost"><Users size={12} /> {unit.costManpower}</span>
              </div>
              <div className="unit-counter-line">
                Beats {ROLE_INFO[info.beats].name} · weak to {ROLE_INFO[info.losesTo].name}
              </div>
              {isSignature ? (
                <div className="unit-signature-note">
                  +1 strength when recruited with {militaryBuilding.name}.
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </div>
  );
}
