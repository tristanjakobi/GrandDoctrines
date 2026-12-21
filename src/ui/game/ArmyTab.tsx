import { ArrowRight, Check, Coins, Shield, Sparkles, Swords, Users } from "lucide-react";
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

const COUNTER_BONUS_LABEL = "+35%";

export function ArmyTab() {
  const game = useGameStore((state) => state.game);
  if (!game) return null;

  const playerId = game.playerNation;
  const nation = NATIONS[playerId];
  const totals = nationUnitTotals(game, playerId);
  const totalStrength = totals.infantry + totals.cavalry + totals.ranged;
  const ownedIds = provincesOwnedByState(game, playerId);

  return (
    <div className="army-tab">
      <div className="side-intro">
        <span className="side-kicker">Army &amp; counters</span>
        <h2>{nation.shortName} war machine</h2>
        <p>
          Every army mixes three roles. Each role beats one other and struggles against the third — recruit the
          counter to what your rivals actually field.
        </p>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Counter cycle                                                     */}
      {/* ---------------------------------------------------------------- */}
      <section className="rps-card" aria-label="Unit counter cycle">
        <div className="rps-card-head">
          <span className="section-label">The counter cycle</span>
          <span className="rps-legend">×1.35 advantage · ×0.8 disadvantage</span>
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
                  <span>beats</span>
                  <ArrowRight size={14} />
                </span>
                <span
                  className="rps-role-chip"
                  style={{ ["--role-color" as string]: beaten.color, ["--role-soft" as string]: beaten.soft }}
                >
                  <span className="rps-role-icon"><RoleIcon role={beaten.role} size={15} /></span>
                  <strong>{beaten.name}</strong>
                </span>
                <span className="rps-bonus">{COUNTER_BONUS_LABEL}</span>
              </div>
            );
          })}
        </div>
        <p className="rps-note">
          Garrisons and neutral militia count as <strong>Infantry</strong>. A mixed enemy averages the bonuses
          out, so balanced armies are safe — and mono-unit armies are easy prey.
        </p>
      </section>

      {/* ---------------------------------------------------------------- */}
      {/* Your forces at a glance                                           */}
      {/* ---------------------------------------------------------------- */}
      <div className="army-glance" aria-label="Your fielded strength by role">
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

      {/* ---------------------------------------------------------------- */}
      {/* Unit roster                                                       */}
      {/* ---------------------------------------------------------------- */}
      <div className="section-heading-row">
        <span className="section-label">Your units</span>
        <span className="section-count">{totalStrength} field strength</span>
      </div>

      <div className="unit-list">
        {UNIT_ROLES.map((role) => {
          const info = ROLE_INFO[role];
          const unit = getUnitDefinition(playerId, role);
          const isSignature = nation.signatureRole === role;
          const militaryBuilding = getBuildingDefinition(playerId, "military");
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
                    {isSignature ? " · Signature unit" : ""}
                  </span>
                  <h3>{unit.name}</h3>
                </div>
                <div className="unit-strength" title={`${totals[role]} strength points of ${unit.name} across your armies`}>
                  <strong>{totals[role]}</strong>
                  <span>strength</span>
                </div>
              </div>
              <p className="unit-blurb">{unit.blurb}</p>
              <div className="unit-stats">
                <span className="unit-stat"><em>ATK</em><strong>{unit.attack.toFixed(2)}</strong></span>
                <span className="unit-stat"><em>DEF</em><strong>{unit.defense.toFixed(2)}</strong></span>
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
                  <Sparkles size={12} /> {militaryBuilding.name} lets you recruit {unit.name} with +{militaryBuilding.recruitBonus ?? 1} strength.
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
      <p className="side-footnote">
        Each recruitment order adds +4 strength of the chosen role (or +5 for your signature unit in a province
        with your Military building). Armies can hold up to 48 strength in total.
      </p>

      {/* ---------------------------------------------------------------- */}
      {/* Building roster                                                   */}
      {/* ---------------------------------------------------------------- */}
      <div className="section-heading-row">
        <span className="section-label">Your buildings</span>
        <span className="section-count">Unique to {nation.shortName}</span>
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
              <p className="codex-building-blurb">{b.blurb}</p>
              <ul className="codex-building-effects">
                {b.effectLabels.map((label) => (
                  <li key={label}><Check size={12} strokeWidth={2.8} /> {label}</li>
                ))}
              </ul>
              <span className="codex-building-built">
                {category === "fort"
                  ? `Fortified provinces: ${builtCount} of ${ownedIds.length}`
                  : `Built in ${builtCount} of ${ownedIds.length} provinces`}
              </span>
            </article>
          );
        })}
      </div>

      <div className="side-tip">
        <Sparkles size={15} />
        <p>
          <strong>Rivals adapt.</strong> They read the unit mix of nearby armies and recruit the role that
          counters it. Switch your composition when they switch theirs. Captured provinces keep their building
          slots and are reorganised into your own national buildings.
        </p>
      </div>
    </div>
  );
}
