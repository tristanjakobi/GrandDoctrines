import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Coins,
  Hammer,
  Lock,
  MapPin,
  Shield,
  Star,
  Swords,
  Target,
  Users
} from "lucide-react";
import { Crest } from "../components/Crest";
import { RoleIcon } from "./RoleIcon";
import { ResourceTag } from "./ResourceTag";
import { useGameStore } from "../../store/gameStore";
import {
  armyAt,
  armyMaxStrength,
  armyStrength,
  attackBlockReason,
  combineArmyUnits,
  forecastAttack,
  FORECAST_SAMPLES,
  getFortDefensePerLevel,
  getGarrison,
  getNationBuildings,
  getNationUnits,
  getUnitDefinition,
  hasActiveNap,
  hasActiveTruce,
  isAtWar,
  MAX_ARMY_STRENGTH,
  NATIONS,
  provinceBuildStatus,
  provinceDef,
  RECRUIT_STRENGTH,
  ROLE_INFO,
  summarizeProvince,
  TERRAIN_INFO,
  UNIT_ROLES,
  type Army,
  type AttackForecast,
  type GameState,
  type NationId,
  type OwnerId,
  type ProvinceDefinition,
  type UnitCounts,
  type UnitRole
} from "../../game";

const VERDICT_LABEL: Record<AttackForecast["verdict"], string> = {
  safe: "Safe",
  favorable: "Favorable",
  risky: "Risky",
  reckless: "Reckless"
};

function compositionText(units: UnitCounts): string {
  const parts: string[] = [];
  for (const role of UNIT_ROLES) {
    if (units[role] > 0) parts.push(`${units[role]} ${ROLE_INFO[role].name}`);
  }
  return parts.length > 0 ? parts.join(" · ") : "No troops";
}

function theirUnitName(owner: OwnerId, role: UnitRole): string {
  if (owner === "neutral") {
    return role === "infantry" ? "militia" : `${ROLE_INFO[role].name.toLowerCase()} militia`;
  }
  return getUnitDefinition(owner, role).name;
}

interface CounterNote {
  tone: "good" | "bad";
  text: string;
}

/** Strongest counter interactions between two compositions, capped at three short lines. */
function buildCounterNotes(
  attackerNation: NationId,
  attackerUnits: UnitCounts,
  defenderOwner: OwnerId,
  defenderUnits: UnitCounts
): CounterNote[] {
  const candidates: Array<CounterNote & { weight: number; key: string }> = [];
  for (const role of UNIT_ROLES) {
    const count = attackerUnits[role];
    if (count <= 0) continue;
    const targetRole = ROLE_INFO[role].beats;
    const targetCount = defenderUnits[targetRole];
    if (targetCount <= 0) continue;
    candidates.push({
      tone: "good",
      weight: count * targetCount,
      key: `good-${role}`,
      text: `Your ${getUnitDefinition(attackerNation, role).name} beat their ${theirUnitName(defenderOwner, targetRole)} (+35%)`
    });
  }
  if (defenderOwner !== "neutral") {
    for (const role of UNIT_ROLES) {
      const count = defenderUnits[role];
      if (count <= 0) continue;
      const targetRole = ROLE_INFO[role].beats;
      const targetCount = attackerUnits[targetRole];
      if (targetCount <= 0) continue;
      candidates.push({
        tone: "bad",
        weight: count * targetCount,
        key: `bad-${role}`,
        text: `Their ${theirUnitName(defenderOwner, role)} beat your ${getUnitDefinition(attackerNation, targetRole).name} (+35%)`
      });
    }
  } else if (defenderUnits.infantry > 0 && attackerUnits.cavalry > 0) {
    // Neutral militia is Infantry: it beats Cavalry.
    candidates.push({
      tone: "bad",
      weight: defenderUnits.infantry * attackerUnits.cavalry,
      key: "bad-militia-cav",
      text: `Militia spears beat your ${getUnitDefinition(attackerNation, "cavalry").name} (+35%)`
    });
  }
  return candidates
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3)
    .map(({ tone, text }) => ({ tone, text }));
}

export function OrdersTab() {
  const game = useGameStore((state) => state.game);
  if (!game) return null;
  return <OrdersTabContent game={game} />;
}

function OrdersTabContent({ game }: { game: GameState }) {
  const selectedArmyId = useGameStore((state) => state.selectedArmyId);
  const selectedProvinceId = useGameStore((state) => state.selectedProvinceId);
  const pendingTargetId = useGameStore((state) => state.pendingTargetId);

  const army = selectedArmyId ? game.armies[selectedArmyId] ?? null : null;

  if (army && pendingTargetId) {
    return <OrderPreview game={game} army={army} targetProvinceId={pendingTargetId} />;
  }
  if (army) {
    return <ArmyOrders game={game} army={army} />;
  }
  if (selectedProvinceId) {
    return <ProvinceOrders game={game} provinceId={selectedProvinceId} />;
  }
  return <DefaultOrders game={game} />;
}

// -----------------------------------------------------------------------------
// Default view: your armies
// -----------------------------------------------------------------------------

function DefaultOrders({ game }: { game: GameState }) {
  const focusArmy = useGameStore((state) => state.focusArmy);
  const playerId = game.playerNation;
  const armies = Object.values(game.armies)
    .filter((army) => army.nationId === playerId)
    .sort((a, b) => Number(b.movesLeft > 0) - Number(a.movesLeft > 0) || armyStrength(b) - armyStrength(a));
  const nation = NATIONS[playerId];

  return (
    <div className="orders-tab">
      <div className="side-intro">
        <span className="side-kicker">Orders</span>
        <h2>Command your armies</h2>
        <p>Select an army to march or attack. Click a province to recruit.</p>
      </div>

      <div className="counter-strip" aria-label="Unit counters">
        <span>
          <RoleIcon role="infantry" size={13} /> Infantry <ArrowRight size={11} /> Cavalry
        </span>
        <span>
          <RoleIcon role="cavalry" size={13} /> Cavalry <ArrowRight size={11} /> Ranged
        </span>
        <span>
          <RoleIcon role="ranged" size={13} /> Ranged <ArrowRight size={11} /> Infantry
        </span>
      </div>

      <div className="section-heading-row">
        <span className="section-label">Your armies</span>
        <span className="section-count">{armies.length} armies</span>
      </div>

      {armies.length === 0 ? (
        <div className="empty-note">No field armies. Recruit a unit in one of your provinces.</div>
      ) : (
        <ul className="army-list">
          {armies.map((army) => {
            const province = provinceDef(army.provinceId);
            const ready = army.movesLeft > 0;
            return (
              <li key={army.id}>
                <button
                  type="button"
                  className={`army-list-row ${ready ? "is-ready" : "is-done"}`}
                  onClick={() => focusArmy(army.id)}
                >
                  <Crest owner={nation.id} size="sm" />
                  <span className="army-list-main">
                    <span className="army-list-name">
                      <strong>{army.name}</strong>
                      <span className="army-list-loc"><MapPin size={12} /> {province.name}</span>
                    </span>
                    <span className="army-list-sub">
                      {armyStrength(army)}/{armyMaxStrength(army)} · {compositionText(army.units)}
                    </span>
                  </span>
                  <span className="army-list-right">
                    <span className="strength-pill">{armyStrength(army)}</span>
                    <span className={`ready-tag ${ready ? "is-ready" : "is-done"}`}>{ready ? "Ready" : "Done"}</span>
                    <ChevronRight size={16} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="side-tip">
        <Hammer size={15} />
        <p>
          Want to build? Open the <strong>Build</strong> tab.
        </p>
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Army view: composition + destinations
// -----------------------------------------------------------------------------

function ArmyOrders({ game, army }: { game: GameState; army: Army }) {
  const chooseTarget = useGameStore((state) => state.chooseTarget);
  const clearSelection = useGameStore((state) => state.clearSelection);
  const playerId = game.playerNation;
  const def = provinceDef(army.provinceId);
  const isPlayerArmy = army.nationId === playerId;
  const noActions = army.movesLeft <= 0;
  const nationUnits = getNationUnits(army.nationId);

  const destinations = def.neighbors
    .map((neighborId) => buildDestination(game, army, provinceDef(neighborId)))
    .sort((a, b) => {
      const rank = (status: string) => (status === "attack" ? 0 : status === "move" || status === "merge" ? 1 : 2);
      return rank(a.kind) - rank(b.kind) || (b.chance ?? 0) - (a.chance ?? 0) || a.def.name.localeCompare(b.def.name);
    });

  return (
    <div className="orders-tab">
      <button type="button" className="back-link" onClick={clearSelection}>
        <ArrowLeft size={14} /> Back
      </button>

      <div className="army-header-card">
        <div className="army-header-top">
          <Crest owner={army.nationId} size="lg" />
          <div className="army-header-text">
            <span className="side-kicker">{isPlayerArmy ? "Your army" : `${NATIONS[army.nationId].shortName} army`}</span>
            <h2>{army.name}</h2>
            <span className="army-location">
              <MapPin size={13} /> {def.name} · {TERRAIN_INFO[def.terrain].name}
            </span>
          </div>
          <div className="strength-block" title="Current strength / maximum strength">
            <strong>{armyStrength(army)}</strong>
            <span>of {armyMaxStrength(army)}</span>
          </div>
        </div>

        <div className="army-composition" aria-label="Army composition">
          {UNIT_ROLES.map((role) => {
            const info = ROLE_INFO[role];
            const current = army.units[role];
            const max = army.maxUnits[role];
            return (
              <div
                key={role}
                className={`comp-cell ${current === 0 ? "is-empty" : ""}`}
                style={{ ["--role-color" as string]: info.color, ["--role-soft" as string]: info.soft }}
                title={`${current} of ${max} ${info.name} — ${info.shortRule}`}
              >
                <span className="comp-cell-icon"><RoleIcon role={role} size={14} /></span>
                <span className="comp-cell-name">{nationUnits[role].name}</span>
                <strong className="comp-cell-count">{current}<small>/{max}</small></strong>
              </div>
            );
          })}
        </div>

        <div className="army-action-row">
          <div className={`action-pill ${noActions ? "is-spent" : ""}`}>
            <span className="action-dots" aria-hidden="true">
              <i className={army.movesLeft > 0 ? "is-full" : ""} />
            </span>
            <span>{noActions ? "Done this turn" : "1 action left"}</span>
          </div>
          <div className={`action-pill ${army.attackedThisTurn ? "is-spent" : ""}`}>
            <Swords size={14} />
            <span>{army.attackedThisTurn ? "Attacked" : "Can attack"}</span>
          </div>
        </div>
      </div>

      {noActions ? (
        <div className="notice-box is-neutral">
          <AlertTriangle size={16} />
          <p>
            <strong>{army.name} is done this turn.</strong> Ready again after you end the turn.
          </p>
        </div>
      ) : null}

      {isPlayerArmy ? (
        <>
          <div className="section-heading-row">
            <span className="section-label">Destination</span>
            <span className="section-count">Adjacent provinces</span>
          </div>
          <ul className="destination-list">
            {destinations.map((destination) => {
              const Icon =
                destination.kind === "attack"
                  ? Swords
                  : destination.kind === "merge"
                    ? Users
                    : destination.kind === "blocked"
                      ? Lock
                      : ArrowRight;
              return (
                <li key={destination.def.id}>
                  <button
                    type="button"
                    className={`destination-row kind-${destination.kind} verdict-${destination.verdict ?? "none"}`}
                    disabled={destination.kind === "blocked"}
                    onClick={() => chooseTarget(destination.def.id)}
                  >
                    <span className="destination-icon">
                      <Icon size={16} />
                    </span>
                    <span className="destination-main">
                      <span className="destination-name">
                        <strong>{destination.def.name}</strong>
                        <span className="owner-dot" style={{ background: destination.ownerColor }} />
                        <span className="destination-owner">{destination.ownerLabel}</span>
                      </span>
                      <span className="destination-sub">{destination.sub}</span>
                    </span>
                    <span className="destination-right">
                      {destination.chance !== undefined ? (
                        <span className={`chance-pill verdict-${destination.verdict}`}>
                          <strong>{Math.round(destination.chance * 100)}%</strong>
                          <small>{VERDICT_LABEL[destination.verdict!]}</small>
                        </span>
                      ) : destination.rightLabel ? (
                        <span className="dest-label">{destination.rightLabel}</span>
                      ) : null}
                      {destination.kind !== "blocked" ? <ChevronRight size={16} /> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </div>
  );
}

interface DestinationOption {
  def: ProvinceDefinition;
  kind: "attack" | "move" | "merge" | "blocked";
  verdict?: AttackForecast["verdict"];
  chance?: number;
  sub: string;
  rightLabel?: string;
  ownerLabel: string;
  ownerColor: string;
}

function buildDestination(game: GameState, army: Army, def: ProvinceDefinition): DestinationOption {
  const playerId = game.playerNation;
  const owner = game.provinces[def.id].owner;
  const ownerLabel = owner === "neutral" ? "Free Provinces" : NATIONS[owner].shortName;
  const ownerColor = owner === "neutral" ? "#b9aa8c" : NATIONS[owner].color;

  if (owner === playerId) {
    const occupant = armyAt(game, def.id);
    if (army.movesLeft <= 0) {
      return { def, kind: "blocked", sub: "No action left", rightLabel: "Unavailable", ownerLabel, ownerColor };
    }
    if (occupant && occupant.id !== army.id) {
      const merged = combineArmyUnits(occupant.units, occupant.maxUnits, army.units, army.maxUnits, MAX_ARMY_STRENGTH);
      return {
        def,
        kind: "merge",
        sub: `Merge into ${occupant.name} → ${armyStrength({ ...occupant, units: merged.units })} strength`,
        rightLabel: "March",
        ownerLabel,
        ownerColor
      };
    }
    const fort = game.provinces[def.id].fortLevel;
    return {
      def,
      kind: "move",
      sub: `March${fort > 0 ? ` · Fort ${fort}` : ""}`,
      rightLabel: "March",
      ownerLabel,
      ownerColor
    };
  }

  if (army.movesLeft <= 0) {
    return { def, kind: "blocked", sub: "No action left", rightLabel: "Unavailable", ownerLabel, ownerColor };
  }
  if (army.attackedThisTurn) {
    return { def, kind: "blocked", sub: "Already attacked", rightLabel: "Unavailable", ownerLabel, ownerColor };
  }
  const block = attackBlockReason(game, playerId, def.id);
  if (block) {
    return { def, kind: "blocked", sub: block, rightLabel: "Blocked", ownerLabel, ownerColor };
  }

  const forecast = forecastAttack(game, army, def.id);
  const defender = armyAt(game, def.id);
  const garrison = getGarrison(game, def.id);
  const defenderLabel =
    owner === "neutral"
      ? `Militia ${garrison} Infantry`
      : `${defender ? `${defender.name} ${armyStrength(defender)}` : "No army"} + ${garrison} garrison`;
  const warNote = forecast.requiredWarWith ? `Declares war · ` : "";
  return {
    def,
    kind: "attack",
    verdict: forecast.verdict,
    chance: forecast.winProbability,
    sub: `${warNote}${defenderLabel}`,
    rightLabel: "Attack",
    ownerLabel,
    ownerColor
  };
}

// -----------------------------------------------------------------------------
// Province view: recruit units (building lives in the Build tab / map mode)
// -----------------------------------------------------------------------------

function ProvinceOrders({ game, provinceId }: { game: GameState; provinceId: string }) {
  const act = useGameStore((state) => state.act);
  const selectArmy = useGameStore((state) => state.selectArmy);
  const focusArmy = useGameStore((state) => state.focusArmy);
  const focusProvinceForBuild = useGameStore((state) => state.focusProvinceForBuild);
  const clearSelection = useGameStore((state) => state.clearSelection);
  const playerId = game.playerNation;
  const summary = summarizeProvince(game, provinceId);
  const { def, state: ps, garrison, army } = summary;
  const terrain = TERRAIN_INFO[def.terrain];
  const owned = ps.owner === playerId;
  const nation = game.nations[playerId];
  const units = getNationUnits(playerId);
  const buildings = getNationBuildings(playerId);
  const buildStatus = provinceBuildStatus(game, provinceId);
  const fortDefensePerLevel = getFortDefensePerLevel(ps.owner);
  const fortBonus = Math.round(ps.fortLevel * fortDefensePerLevel * 100);
  const terrainBonus = Math.round(terrain.defenseBonus * 100);

  const relationLabel =
    ps.owner !== "neutral" && ps.owner !== playerId ? relationStatusLabelSafe(game, playerId, ps.owner) : null;
  const adjacentOwnArmies = def.neighbors
    .map((neighborId) => armyAt(game, neighborId))
    .filter((candidate): candidate is Army => candidate !== null && candidate.nationId === playerId);

  return (
    <div className="orders-tab">
      <button type="button" className="back-link" onClick={clearSelection}>
        <ArrowLeft size={14} /> Back
      </button>

      <div className="province-header">
        <div className="province-title-row">
          <Crest owner={ps.owner} size="lg" />
          <div className="province-title-text">
            <span className="side-kicker">{owned ? "Your province" : ownerLabelOf(ps.owner)}</span>
            <h2>{def.name}</h2>
            <span className="province-owner-line">
              <span className="owner-dot" style={{ background: ownerColorOf(ps.owner) }} />
              {summary.ownerName}
              {def.capitalOf ? (
                <span className="capital-tag"><Star size={11} fill="currentColor" /> Capital</span>
              ) : null}
              {def.resource ? <ResourceTag resource={def.resource} /> : null}
            </span>
          </div>
          <div className="vp-badge" title="Victory Points for controlling this province">
            <Star size={15} fill="currentColor" />
            <strong>{def.vp}</strong>
            <span>VP</span>
          </div>
        </div>

        <div className="province-facts">
          <div className="fact">
            <span className="fact-label">Terrain</span>
            <span className="fact-value">{terrain.name}</span>
            <span className="fact-sub">{terrainBonus > 0 ? `+${terrainBonus}% defense` : "No bonus"}</span>
          </div>
          <div className="fact">
            <span className="fact-label">Fort</span>
            <span className="fact-value">{ps.fortLevel > 0 ? `Level ${ps.fortLevel}` : "None"}</span>
            <span className="fact-sub">{fortBonus > 0 ? `+${fortBonus}% defense` : "No bonus"}</span>
          </div>
          <div className="fact">
            <span className="fact-label">Garrison</span>
            <span className="fact-value">{garrison} <small>Infantry</small></span>
            <span className="fact-sub">Free defenders</span>
          </div>
          <div className="fact">
            <span className="fact-label">Army</span>
            <span className="fact-value">{army ? armyStrength(army) : "—"}</span>
            <span className="fact-sub">{army ? army.name : "None here"}</span>
          </div>
        </div>

        <div className="province-build-row">
          <span className={`build-status-chip tone-${buildStatus.tone}`}>
            <i className={`build-dot is-${buildStatus.tone}`} /> Built {buildStatus.placed}/{buildStatus.max}
          </span>
          {owned ? (
            <button type="button" className="btn btn-outline-ink btn-sm" onClick={() => focusProvinceForBuild(provinceId)}>
              <Hammer size={14} /> Build here
            </button>
          ) : null}
        </div>
      </div>

      {owned ? (
        <>
          <div className="province-income-row">
            <span><Coins size={14} /> {summary.goldIncome} gold/turn</span>
            <span><Users size={14} /> {summary.manpowerIncome} manpower/turn</span>
          </div>

          {ps.orderedThisTurn ? (
            <div className={`notice-box ${ps.capturedThisTurn ? "is-gold" : "is-neutral"}`}>
              {ps.capturedThisTurn ? <Swords size={16} /> : <Check size={16} />}
              <p>
                {ps.capturedThisTurn
                  ? "Just captured. Ready for orders next turn."
                  : "Orders given here this turn."}
              </p>
            </div>
          ) : null}

          <div className="section-heading-row">
            <span className="section-label">Recruit</span>
            <span className="section-count">One order per province</span>
          </div>

          <div className="recruit-list">
            {UNIT_ROLES.map((role) => {
              const unit = units[role];
              const info = ROLE_INFO[role];
              const isSignature = buildings.military.signatureRole === role;
              const signatureActive = ps.military && isSignature;
              const gained = RECRUIT_STRENGTH + (signatureActive ? buildings.military.recruitBonus ?? 0 : 0);
              const atCap =
                army !== null &&
                (armyStrength(army) + gained > MAX_ARMY_STRENGTH || armyMaxStrength(army) + gained > MAX_ARMY_STRENGTH);
              const disabled = ps.orderedThisTurn || atCap || nation.treasury < unit.costGold || nation.manpower < unit.costManpower;
              const reason = ps.orderedThisTurn
                ? ps.capturedThisTurn
                  ? "Just captured — ready next turn."
                  : "Already ordered this turn."
                : atCap
                  ? `${army?.name ?? "The army"} is at max strength.`
                  : nation.treasury < unit.costGold
                    ? `Need ${unit.costGold} gold.`
                    : nation.manpower < unit.costManpower
                      ? `Need ${unit.costManpower} manpower.`
                      : null;

              return (
                <button
                  type="button"
                  key={role}
                  className={`order-card recruit-card role-${role} ${disabled ? "is-disabled" : ""}`}
                  disabled={disabled}
                  onClick={() => act({ type: "recruit", provinceId, role })}
                  title={reason ?? `${info.shortRule}. +${gained} ${info.name} strength.`}
                  style={{ ["--role-color" as string]: info.color, ["--role-soft" as string]: info.soft }}
                >
                  <span className="order-card-icon role-icon"><RoleIcon role={role} size={18} /></span>
                  <span className="order-card-body">
                    <span className="order-card-head">
                      <strong>
                        {unit.name}
                        {isSignature ? <em className="signature-tag">Signature</em> : null}
                      </strong>
                      <span className="order-cost">
                        <span className={nation.treasury < unit.costGold ? "is-short" : ""}><Coins size={13} /> {unit.costGold}</span>
                        <span className={nation.manpower < unit.costManpower ? "is-short" : ""}><Users size={13} /> {unit.costManpower}</span>
                      </span>
                    </span>
                    <span className="recruit-rule">
                      <strong>{info.name}</strong> · beats {ROLE_INFO[info.beats].name} · weak to {ROLE_INFO[info.losesTo].name}
                    </span>
                    <span className="order-card-desc">
                      {army
                        ? `+${gained}${signatureActive ? " (incl. Military +1)" : ""} → ${army.name} (${armyStrength(army)}/${armyMaxStrength(army)})`
                        : `New ${gained}-strength army here.`}
                    </span>
                    {reason && !ps.orderedThisTurn ? <span className="order-card-reason">{reason}</span> : null}
                  </span>
                  <ChevronRight size={17} className="order-card-arrow" />
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <div className="notice-box is-neutral">
            <Shield size={16} />
            <p>
              {ps.owner === "neutral" ? (
                <>
                  <strong>Free Province.</strong> Defended by {garrison} Infantry militia.
                </>
              ) : (
                <>
                  <strong>{summary.ownerName}</strong> · {relationLabel}
                </>
              )}
            </p>
          </div>

          {adjacentOwnArmies.length > 0 ? (
            <>
              <div className="section-heading-row">
                <span className="section-label">Armies in range</span>
                <span className="section-count">Adjacent</span>
              </div>
              <ul className="army-list">
                {adjacentOwnArmies.map((candidate) => (
                  <li key={candidate.id}>
                    <button type="button" className="army-list-row is-ready" onClick={() => focusArmy(candidate.id)}>
                      <Crest owner={playerId} size="sm" />
                      <span className="army-list-main">
                        <span className="army-list-name"><strong>{candidate.name}</strong></span>
                        <span className="army-list-sub">
                          {armyStrength(candidate)}/{armyMaxStrength(candidate)} · {compositionText(candidate.units)}
                        </span>
                      </span>
                      <span className="army-list-right">
                        <span className="strength-pill">{armyStrength(candidate)}</span>
                        <ChevronRight size={16} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="empty-note">No army of yours borders {def.name}.</div>
          )}

          {ps.owner !== "neutral" ? (
            <div className="province-owner-extra">
              {adjacentOwnArmies.length > 0 ? (
                <button
                  type="button"
                  className="btn btn-outline-ink btn-sm"
                  onClick={() => selectArmy(adjacentOwnArmies[0].id)}
                >
                  Select {adjacentOwnArmies[0].name} <ArrowRight size={14} />
                </button>
              ) : null}
              {isAtWar(game, playerId, ps.owner) ? (
                <span className="relation-warning"><Swords size={13} /> At war</span>
              ) : hasActiveNap(game, playerId, ps.owner) ? (
                <span className="relation-warning"><Lock size={13} /> Non-aggression pact</span>
              ) : hasActiveTruce(game, playerId, ps.owner) ? (
                <span className="relation-warning"><Lock size={13} /> Truce</span>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

function relationStatusLabelSafe(game: GameState, a: NationId, b: NationId): string {
  if (isAtWar(game, a, b)) return "At war";
  const bits: string[] = [];
  const relation = game.relations[a < b ? `${a}__${b}` : `${b}__${a}`];
  if (!relation) return "At peace";
  if (relation.trade) bits.push("Trade pact");
  if (relation.nonAggressionUntilTurn >= game.turn) bits.push("Non-aggression pact");
  if (relation.truceUntilTurn > game.turn) bits.push("Truce");
  return bits.length > 0 ? bits.join(" · ") : "At peace";
}

function ownerLabelOf(owner: string): string {
  return owner === "neutral" ? "Free Province" : `${NATIONS[owner as NationId].shortName} province`;
}

function ownerColorOf(owner: string): string {
  return owner === "neutral" ? "#b9aa8c" : NATIONS[owner as NationId].color;
}

// -----------------------------------------------------------------------------
// Pending order preview: march / merge / battle
// -----------------------------------------------------------------------------

function OrderPreview({ game, army, targetProvinceId }: { game: GameState; army: Army; targetProvinceId: string }) {
  const confirmTarget = useGameStore((state) => state.confirmTarget);
  const clearTarget = useGameStore((state) => state.clearTarget);
  const targetDef = provinceDef(targetProvinceId);
  const targetState = game.provinces[targetProvinceId];
  const owner = targetState.owner;
  const playerId = game.playerNation;
  const fromDef = provinceDef(army.provinceId);

  if (owner === playerId) {
    const occupant = armyAt(game, targetProvinceId);
    const merging = occupant !== null && occupant.id !== army.id;
    const merged = merging
      ? combineArmyUnits(occupant.units, occupant.maxUnits, army.units, army.maxUnits, MAX_ARMY_STRENGTH)
      : null;
    const combined = merged ? totalUnits(merged.units) : armyStrength(army);
    const combinedMax = merged ? totalUnits(merged.maxUnits) : armyMaxStrength(army);
    const truncated = merging && armyStrength(occupant) + armyStrength(army) > MAX_ARMY_STRENGTH;
    const terrain = TERRAIN_INFO[targetDef.terrain];
    return (
      <div className="orders-tab">
        <div className="preview-banner is-march">
          <span className="preview-icon"><ArrowRight size={19} /></span>
          <div>
            <span className="side-kicker">Confirm order</span>
            <h2>{merging ? "Merge armies" : "March army"}</h2>
          </div>
        </div>

        <div className="march-route">
          <div className="march-end">
            <span className="march-label">{fromDef.name}</span>
            <strong>{army.name}</strong>
            <span>{armyStrength(army)} strength</span>
          </div>
          <span className="march-arrow"><ArrowRight size={20} /></span>
          <div className="march-end">
            <span className="march-label">{targetDef.name}</span>
            <strong>{merging ? occupant.name : "Arrives"}</strong>
            <span>{merging ? `${combined} strength after merge` : `${terrain.name}${terrain.defenseBonus > 0 ? ` +${Math.round(terrain.defenseBonus * 100)}%` : ""}`}</span>
          </div>
        </div>

        <div className="preview-details">
          {merging ? (
            <div className="preview-detail-row">
              <span>Resulting army</span>
              <strong>{occupant.name} · {combined}/{combinedMax}</strong>
            </div>
          ) : (
            <div className="preview-detail-row">
              <span>Defenses</span>
              <strong>Garrison {getGarrison(game, targetProvinceId)} · Fort {targetState.fortLevel}</strong>
            </div>
          )}
          <div className="preview-detail-row">
            <span>After this order</span>
            <strong>{merging ? "Merged army is done" : `${army.name} is done`}</strong>
          </div>
        </div>

        {truncated ? (
          <div className="notice-box is-warning">
            <AlertTriangle size={16} />
            <p>Merged armies cap at {MAX_ARMY_STRENGTH} strength. Excess is disbanded.</p>
          </div>
        ) : null}

        <div className="preview-actions">
          <button type="button" className="btn btn-ink btn-lg btn-block" onClick={confirmTarget}>
            {merging ? <Users size={17} /> : <ArrowRight size={17} />} {merging ? "Confirm merge" : "Confirm march"}
          </button>
          <button type="button" className="btn btn-ghost-ink btn-block" onClick={clearTarget}>
            Cancel
          </button>
        </div>
      </div>
    );
  }

  // Attack preview
  const forecast = forecastAttack(game, army, targetProvinceId);
  const percent = Math.round(forecast.winProbability * 100);
  const defenderBonuses: string[] = [];
  const terrainBonus = Math.round(TERRAIN_INFO[targetDef.terrain].defenseBonus * 100);
  if (terrainBonus > 0) defenderBonuses.push(`${TERRAIN_INFO[targetDef.terrain].name} +${terrainBonus}%`);
  const fortDefense = getFortDefensePerLevel(owner);
  if (targetState.fortLevel > 0) {
    defenderBonuses.push(`Fort ${targetState.fortLevel} +${Math.round(targetState.fortLevel * fortDefense * 100)}%`);
  }
  const garrison = getGarrison(game, targetProvinceId);
  const targetArmy = armyAt(game, targetProvinceId);
  const requiredWarWith = forecast.requiredWarWith;
  const defenseMultiplier = 1 + TERRAIN_INFO[targetDef.terrain].defenseBonus + targetState.fortLevel * fortDefense;
  const counterNotes = buildCounterNotes(playerId, forecast.attackerUnits, owner, forecast.defenderUnits);
  const isCapital = targetDef.capitalOf !== null && targetDef.capitalOf === owner;
  const lastProvinceOwnerName =
    owner !== "neutral" && Object.values(game.provinces).filter((province) => province.owner === owner).length === 1
      ? NATIONS[owner].shortName
      : null;

  const renderComp = (units: UnitCounts, nationId: NationId | null) => (
    <span className="matchup-comp">
      {UNIT_ROLES.filter((role) => units[role] > 0).map((role) => {
        const name = nationId ? getUnitDefinition(nationId, role).name : role === "infantry" ? "Militia" : ROLE_INFO[role].name;
        return (
          <span key={role} className="matchup-comp-chip" style={{ ["--role-color" as string]: ROLE_INFO[role].color }}>
            <RoleIcon role={role} size={12} /> {units[role]} {name}
          </span>
        );
      })}
    </span>
  );

  return (
    <div className="orders-tab">
      <div className={`preview-banner ${requiredWarWith ? "is-war" : "is-battle"}`}>
        <span className="preview-icon"><Swords size={19} /></span>
        <div>
          <span className="side-kicker">{requiredWarWith ? "Declare war & attack" : "Battle plan"}</span>
          <h2>Attack {targetDef.name}</h2>
        </div>
        <Crest owner={owner} size="md" />
      </div>

      <div className="battle-matchup">
        <div className="matchup-side">
          <Crest owner={playerId} size="md" />
          <strong>{army.name}</strong>
          <span>{forecast.attackerStrength} strength</span>
          {renderComp(forecast.attackerUnits, playerId)}
        </div>
        <span className="matchup-vs">vs</span>
        <div className="matchup-side">
          <Crest owner={owner} size="md" dimmed={owner === "neutral"} />
          <strong>{owner === "neutral" ? "Free militia" : NATIONS[owner].shortName}</strong>
          <span>{forecast.defenderStrength} defenders</span>
          {renderComp(forecast.defenderUnits, owner === "neutral" ? null : owner)}
        </div>
      </div>

      {counterNotes.length > 0 ? (
        <div className="counter-notes" aria-label="Unit counters">
          {counterNotes.map((note) => (
            <div key={note.text} className={`counter-note is-${note.tone}`}>
              {note.tone === "good" ? <Swords size={13} /> : <AlertTriangle size={13} />}
              <span>{note.text}</span>
            </div>
          ))}
        </div>
      ) : null}

      <div className={`forecast-card verdict-${forecast.verdict}`}>
        <div className="forecast-headline">
          <div>
            <span className="side-kicker">Victory chance</span>
            <div className="forecast-big">
              {percent}
              <small>%</small>
            </div>
          </div>
          <span className={`verdict-chip verdict-${forecast.verdict}`}>{VERDICT_LABEL[forecast.verdict]}</span>
        </div>
        <div className="forecast-meter" aria-hidden="true">
          <span className="forecast-meter-track" />
          <span className="forecast-meter-marker" style={{ left: `${percent}%` }} />
        </div>
        <div className="forecast-losses">
          <span>Your losses: <strong>−{forecast.expectedAttackerLoss}</strong></span>
          <span>Their losses: <strong>−{forecast.expectedDefenderLoss}</strong></span>
        </div>
      </div>

      <div className="odds-breakdown">
        <div className="odds-row">
          <span className="odds-label">Your attack</span>
          <strong className="odds-value">{forecast.attackerPower.toFixed(1)}</strong>
          <span className="odds-formula">{forecast.attackerStrength} strength · stats · counters</span>
        </div>
        <div className="odds-row">
          <span className="odds-label">Their defense</span>
          <strong className="odds-value">{forecast.defenderPower.toFixed(1)}</strong>
          <span className="odds-formula">
            {targetArmy ? "army + " : ""}garrison {garrison} · stats · counters · ×{defenseMultiplier.toFixed(2)}
          </span>
        </div>
        {defenderBonuses.length > 0 ? (
          <div className="odds-chips">
            {defenderBonuses.map((bonus) => (
              <span key={bonus} className="odds-chip">{bonus}</span>
            ))}
          </div>
        ) : null}
      </div>

      {requiredWarWith ? (
        <div className="notice-box is-war">
          <Swords size={16} />
          <p>
            <strong>Declares war on {NATIONS[requiredWarWith].name}.</strong> Trade pacts are cancelled.
          </p>
        </div>
      ) : null}

      {isCapital ? (
        <div className="notice-box is-gold">
          <Star size={16} />
          <p>
            <strong>Enemy capital.</strong> +3 VP and +15 gold plunder.
          </p>
        </div>
      ) : null}
      {!isCapital && lastProvinceOwnerName ? (
        <div className="notice-box is-gold">
          <Target size={16} />
          <p>
            <strong>Last province.</strong> Taking it wipes {lastProvinceOwnerName} off the map.
          </p>
        </div>
      ) : null}

      <p className="side-footnote">
        Odds from {FORECAST_SAMPLES.toLocaleString("en-US")} simulated battles. Counters: +35% / −20%.
      </p>

      <div className="preview-actions">
        <button
          type="button"
          className={`btn btn-lg btn-block ${forecast.verdict === "reckless" ? "btn-outline-ink" : "btn-danger"}`}
          onClick={confirmTarget}
        >
          <Swords size={17} />
          {requiredWarWith ? "Declare war & attack" : `Attack ${targetDef.name}`}
        </button>
        <button type="button" className="btn btn-ghost-ink btn-block" onClick={clearTarget}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function totalUnits(units: UnitCounts): number {
  return units.infantry + units.cavalry + units.ranged;
}
