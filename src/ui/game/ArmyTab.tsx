import { ArrowRight, Check, Coins, Shield, Sparkles, Swords, Users } from "lucide-react";
import { RatingPips } from "./RatingPips";
import { RoleIcon } from "./RoleIcon";
import { useGameStore } from "../../store/gameStore";
import {
  BUILDING_CATEGORIES,
  BUILDING_CATEGORY_INFO,
  getBuildingDefinition,
  getUnitDefinition,
  NATIONS,
  nationUnitTotals,
  provincesOwnedByState,
  ROLE_INFO,
  UNIT_ROLES,
  type BuildingCategory
} from "../../game";

const CATEGORY_ICON: Record<BuildingCategory, typeof Coins> = {
  economy: Coins,
  military: Swords,
  fort: Shield
};

export function ArmyTab() {
  const game = useGameStore((state) => state.game);
  if (!game) return null;

  const playerId = game.playerNation;
  const nation = NATIONS[playerId];
  const totals = nationUnitTotals(game, playerId);
  const totalStrength = totals.infantry + totals.cavalry + totals.ranged;
  const ownedIds = provincesOwnedByState(game, playerId);
  const militaryBuilding = getBuildingDefinition(playerId, "military");

  return (
    <div className="army-tab">
      <div className="side-intro">
        <span className="side-kicker">Army</span>
        <h2>{nation.shortName} forces</h2>
        <p>Each role beats one other. Counter what your rivals field.</p>
      </div>

      {/* Counter cycle */}
      <section className="rps-card" aria-label="Unit counter cycle">
        <div className="rps-card-head">
          <span className="section-label">Counters</span>
          <span className="rps-legend">×1.35 / ×0.8</span>
        </div>
        <div className="rps-cycle">
          {UNIT_ROLES.map((role) => {
            const info = ROLE_INFO[role];
            const beaten = ROLE_INFO[info.beats];
            return (
              <div className="rps-row" key={role}>
                <span
                  className="rps-role-chip"
                  style={{ ["--role-color" as string]: info.color, ["--role-soft" as string]: info.soft }}
                >
                  <span className="rps-role-icon"><RoleIcon role={role} size={15} /></span>
                  <strong>{info.name}</strong>
                </span>
                <span className="rps-beats" aria-hidden="true">
                  <ArrowRight size={14} />
                </span>
                <span
                  className="rps-role-chip"
                  style={{ ["--role-color" as string]: beaten.color, ["--role-soft" as string]: beaten.soft }}
                >
                  <span className="rps-role-icon"><RoleIcon role={beaten.role} size={15} /></span>
                  <strong>{beaten.name}</strong>
                </span>
                <span className="rps-bonus">+35%</span>
              </div>
            );
          })}
        </div>
        <p className="rps-note">Garrisons and militia count as Infantry.</p>
      </section>

      {/* Your forces at a glance */}
      <div className="army-glance" aria-label="Your strength by role">
        {UNIT_ROLES.map((role) => {
          const info = ROLE_INFO[role];
          const share = totalStrength > 0 ? Math.round((totals[role] / totalStrength) * 100) : 0;
          return (
            <div
              key={role}
              className="glance-cell"
              style={{ ["--role-color" as string]: info.color, ["--role-soft" as string]: info.soft }}
            >
              <span className="glance-icon"><RoleIcon role={role} size={15} /></span>
              <strong>{totals[role]}</strong>
              <span>{info.name} · {share}%</span>
            </div>
          );
        })}
      </div>

      {/* Unit roster */}
      <div className="section-heading-row">
        <span className="section-label">Your units</span>
        <span className="section-count">{totalStrength} strength</span>
      </div>

      <div className="unit-list">
        {UNIT_ROLES.map((role) => {
          const info = ROLE_INFO[role];
          const unit = getUnitDefinition(playerId, role);
          const isSignature = nation.signatureRole === role;
          return (
            <article
              key={role}
              className={`unit-card role-${role} ${isSignature ? "is-signature" : ""}`}
              style={{ ["--role-color" as string]: info.color, ["--role-soft" as string]: info.soft }}
            >
              <div className="unit-card-head">
                <span className="unit-role-badge"><RoleIcon role={role} size={18} /></span>
                <div className="unit-title">
                  <span className="side-kicker is-role">
                    {info.name}
                    {isSignature ? " · Signature" : ""}
                  </span>
                  <h3>{unit.name}</h3>
                </div>
                <div className="unit-strength" title={`${totals[role]} strength of ${unit.name} across your armies`}>
                  <strong>{totals[role]}</strong>
                  <span>strength</span>
                </div>
              </div>
              <div className="unit-stats">
                <RatingPips kind="attack" value={unit.attackRating} />
                <RatingPips kind="defense" value={unit.defenseRating} />
                <span className="unit-cost"><Coins size={12} /> {unit.costGold}</span>
                <span className="unit-cost"><Users size={12} /> {unit.costManpower}</span>
              </div>
              <div className="unit-counter-line">
                <RoleIcon role={info.beats} size={12} /> Beats {ROLE_INFO[info.beats].name}
                <i>·</i>
                <RoleIcon role={info.losesTo} size={12} /> Weak to {ROLE_INFO[info.losesTo].name}
              </div>
              {isSignature ? (
                <div className="unit-signature-note">
                  <Sparkles size={12} /> Train in a province with {militaryBuilding.name} for +1 strength.
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
      <p className="side-footnote">
        Recruit adds +4 strength (+5 for your signature unit with {militaryBuilding.name}). Max 48 per army.
      </p>

      {/* Building roster */}
      <div className="section-heading-row">
        <span className="section-label">Your buildings</span>
        <span className="section-count">{nation.shortName}</span>
      </div>

      <div className="codex-building-list">
        {BUILDING_CATEGORIES.map((category) => {
          const b = getBuildingDefinition(playerId, category);
          const Icon = CATEGORY_ICON[category];
          let builtCount = 0;
          for (const id of ownedIds) {
            const ps = game.provinces[id];
            if (category === "economy" && ps.economy) builtCount += 1;
            if (category === "military" && ps.military) builtCount += 1;
            if (category === "fort" && ps.fortLevel > 0) builtCount += 1;
          }
          return (
            <article key={category} className={`codex-building cat-${category}`}>
              <div className="codex-building-head">
                <span className="codex-building-icon"><Icon size={17} /></span>
                <div className="codex-building-title">
                  <span className="side-kicker">{BUILDING_CATEGORY_INFO[category].name}</span>
                  <h3>{b.name}</h3>
                </div>
                <span className="codex-building-cost"><Coins size={12} /> {b.goldCost}</span>
              </div>
              <ul className="codex-building-effects">
                {b.effectLabels.map((label) => (
                  <li key={label}><Check size={12} strokeWidth={2.8} /> {label}</li>
                ))}
              </ul>
              <span className="codex-building-built">
                {category === "fort" ? `Fortified in ${builtCount}/${ownedIds.length}` : `Built in ${builtCount}/${ownedIds.length}`}
              </span>
            </article>
          );
        })}
      </div>

      <div className="side-tip">
        <Sparkles size={15} />
        <p>
          <strong>Gold Lode</strong> and <strong>Muster Grounds</strong> can host a Gold Mine or War Camp. Lost if
          the province is captured.
        </p>
      </div>
    </div>
  );
}
