import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Coins,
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
import { useGameStore } from "../../store/gameStore";
import {
  armyAt,
  armyMaxStrength,
  armyStrength,
  attackBlockReason,
  BUILDING_CATEGORIES,
  BUILDING_CATEGORY_INFO,
  buildingSlotsUsed,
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
  MAX_BUILDING_SLOTS,
  MAX_FORT_LEVEL,
  NATIONS,
  provinceDef,
  RECRUIT_STRENGTH,
  ROLE_INFO,
  summarizeProvince,
  TERRAIN_INFO,
  UNIT_ROLES,
  type Army,
  type AttackForecast,
  type BuildingCategory,
  type GameState,
  type NationId,
  type OwnerId,
  type ProvinceDefinition,
  type ProvinceState,
  type UnitCounts,
  type UnitRole
} from "../../game";

const VERDICT_LABEL: Record<AttackForecast["verdict"], string> = {
  safe: "Safe",
  favorable: "Favorable",
  risky: "Risky",
  reckless: "Reckless"
};

const BUILDING_ICON = {
  economy: Coins,
  military: Swords,
  fort: Shield
} as const;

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

/** Human-readable counter interactions between two compositions. */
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
    const ourName = getUnitDefinition(attackerNation, role).name;
    const targetName = theirUnitName(defenderOwner, targetRole);
    candidates.push({
      tone: "good",
      weight: count * targetCount,
      key: `good-${role}`,
      text: `Your ${ourName} beat their ${targetName} (+35%)`
    });
  }
  if (defenderOwner !== "neutral") {
    for (const role of UNIT_ROLES) {
      const count = defenderUnits[role];
      if (count <= 0) continue;
      const targetRole = ROLE_INFO[role].beats;
      const targetCount = attackerUnits[targetRole];
      if (targetCount <= 0) continue;
      const theirName = theirUnitName(defenderOwner, role);
      const ourName = getUnitDefinition(attackerNation, targetRole).name;
      candidates.push({
        tone: "bad",
        weight: count * targetCount,
        key: `bad-${role}`,
        text: `Their ${theirName} beat your ${ourName} (+35%)`
      });
    }
  } else {
    // Neutral militia is Infantry: it beats Cavalry and is beaten by Ranged.
    const militiaCount = defenderUnits.infantry;
    if (militiaCount > 0 && attackerUnits.cavalry > 0) {
      const ourName = getUnitDefinition(attackerNation, "cavalry").name;
      candidates.push({
        tone: "bad",
        weight: militiaCount * attackerUnits.cavalry,
        key: "bad-militia-cav",
        text: `The militia's spears beat your ${ourName} (+35%)`
      });
    }
  }
  return candidates
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 4)
    .map(({ tone, text }) => ({ tone, text }));
}

function buildingSlotCategories(province: ProvinceState): BuildingCategory[] {
  const slots: BuildingCategory[] = [];
  if (province.economy) slots.push("economy");
  if (province.military) slots.push("military");
  for (let i = 0; i < province.fortLevel; i += 1) slots.push("fort");
  return slots;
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
        <h2>Command your nation</h2>
        <p>
          Select an army token to march or attack, or click a province to recruit and build. Every army mixes
          Infantry, Cavalry, and Ranged — each one counters another.
        </p>
      </div>

      <div className="how-to-mini">
        <div className="how-to-mini-row">
          <span className="how-to-icon"><Swords size={15} /></span>
          <p><strong>Armies</strong> march or attack once per turn. Hover a target to see its odds and unit matchups.</p>
        </div>
        <div className="how-to-mini-row">
          <span className="how-to-icon"><Users size={15} /></span>
          <p><strong>Provinces</strong> take one order per turn: recruit one unit type, or build your nation&apos;s unique buildings.</p>
        </div>
        <div className="how-to-mini-row">
          <span className="how-to-icon"><Shield size={15} /></span>
          <p><strong>Counters:</strong> Infantry beats Cavalry, Cavalry beats Ranged, Ranged beats Infantry. Win by controlling 28 Victory Points.</p>
        </div>
      </div>

      <div className="section-heading-row">
        <span className="section-label">Your armies</span>
        <span className="section-count">{armies.length} field armies</span>
      </div>

      {armies.length === 0 ? (
        <div className="empty-note">You have no field armies. Recruit a unit in one of your provinces.</div>
      ) : (
        <ul className="army-list">
          {armies.map((army) => {
            const province = provinceDef(army.provinceId);
            const ready = army.movesLeft > 0;
            return (
              <li key={army.id}>
                <button type="button" className={`army-list-row ${ready ? "is-ready" : "is-done"}`} onClick={() => focusArmy(army.id)}>
                  <Crest owner={nation.id} size="sm" />
                  <span className="army-list-main">
                    <span className="army-list-name">
                      <strong>{army.name}</strong>
                      <span className="army-list-loc"><MapPin size={12} /> {province.name}</span>
                    </span>
                    <span className="army-list-sub">
                      Strength {armyStrength(army)}/{armyMaxStrength(army)} · {compositionText(army.units)}
                    </span>
                  </span>
                  <span className="army-list-right">
                    <span className="strength-pill">{armyStrength(army)}</span>
                    <span className={`ready-tag ${ready ? "is-ready" : "is-done"}`}>
                      {ready ? "Ready" : "Done"}
                    </span>
                    <ChevronRight size={16} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="side-tip">
        <Target size={15} />
        <p>
          Not sure what to do? The <strong>Next Step</strong> card on the map always suggests your best next
          move. The <strong>Army</strong> tab explains every unit and counter.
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
  const province = game.provinces[army.provinceId];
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
        <ArrowLeft size={14} /> Back to overview
      </button>

      <div className="army-header-card">
        <div className="army-header-top">
          <Crest owner={army.nationId} size="lg" />
          <div className="army-header-text">
            <span className="side-kicker">{isPlayerArmy ? "Your army" : `${NATIONS[army.nationId].shortName} army`}</span>
            <h2>{army.name}</h2>
            <span className="army-location"><MapPin size={13} /> {def.name} · {TERRAIN_INFO[def.terrain].name}</span>
          </div>
          <div className="strength-block" title={`${armyStrength(army)} current strength, ${armyMaxStrength(army)} maximum. Recruiting raises both by 4 (or 5 for a signature unit in a Military building).`}>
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
                title={`${current} of ${max} ${ROLE_INFO[role].name} strength — ${info.shortRule}`}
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
            <span>{noActions ? "No actions left" : "1 action left"}</span>
          </div>
          <div className={`action-pill ${army.attackedThisTurn ? "is-spent" : ""}`}>
            <Swords size={14} />
            <span>{army.attackedThisTurn ? "Already attacked" : "Can attack once"}</span>
          </div>
        </div>
      </div>

      {noActions ? (
        <div className="notice-box is-neutral">
          <AlertTriangle size={16} />
          <p>
            <strong>{army.name} has finished its orders this turn.</strong> It will be ready again after you
            end the turn{province.owner === playerId ? " and refill at home." : "."}
          </p>
        </div>
      ) : null}

      {isPlayerArmy ? (
        <>
          <div className="section-heading-row">
            <span className="section-label">Choose a destination</span>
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
          <p className="side-footnote">
            Clicking a destination opens a preview first — nothing happens until you confirm. Hover a dashed
            province on the map to see the odds and unit matchups before clicking.
          </p>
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
      return { def, kind: "blocked", sub: "No actions left this turn", rightLabel: "Unavailable", ownerLabel, ownerColor };
    }
    if (occupant && occupant.id !== army.id) {
      const merged = combineArmyUnits(occupant.units, occupant.maxUnits, army.units, army.maxUnits, MAX_ARMY_STRENGTH);
      return {
        def,
        kind: "merge",
        sub: `Merge into ${occupant.name} (${armyStrength(occupant)}) → ${armyStrength({ ...occupant, units: merged.units })} strength`,
        rightLabel: "March",
        ownerLabel,
        ownerColor
      };
    }
    return {
      def,
      kind: "move",
      sub: `March in · ${TERRAIN_INFO[def.terrain].name}${game.provinces[def.id].fortLevel > 0 ? ` · Fort ${game.provinces[def.id].fortLevel}` : ""}`,
      rightLabel: "March",
      ownerLabel,
      ownerColor
    };
  }

  if (army.movesLeft <= 0) {
    return { def, kind: "blocked", sub: "No actions left this turn", rightLabel: "Unavailable", ownerLabel, ownerColor };
  }
  if (army.attackedThisTurn) {
    return { def, kind: "blocked", sub: "This army has already attacked this turn", rightLabel: "Unavailable", ownerLabel, ownerColor };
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
      ? `Militia ${garrison} Infantry · ${TERRAIN_INFO[def.terrain].name}`
      : `${defender ? `${defender.name} ${armyStrength(defender)} (${compositionText(defender.units)})` : "No field army"} + garrison ${garrison} Infantry`;
  const warNote = forecast.requiredWarWith ? `Declares war on ${NATIONS[forecast.requiredWarWith].shortName} · ` : "";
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
// Province view: recruit units & build national buildings
// -----------------------------------------------------------------------------

function ProvinceOrders({ game, provinceId }: { game: GameState; provinceId: string }) {
  const act = useGameStore((state) => state.act);
  const selectArmy = useGameStore((state) => state.selectArmy);
  const focusArmy = useGameStore((state) => state.focusArmy);
  const clearSelection = useGameStore((state) => state.clearSelection);
  const playerId = game.playerNation;
  const summary = summarizeProvince(game, provinceId);
  const { def, state: ps, garrison, army } = summary;
  const terrain = TERRAIN_INFO[def.terrain];
  const owned = ps.owner === playerId;
  const nation = game.nations[playerId];
  const buildings = getNationBuildings(playerId);
  const units = getNationUnits(playerId);
  const usedSlots = buildingSlotsUsed(ps);
  const ownerRosterNation: NationId | null = ps.owner === "neutral" ? null : ps.owner;
  const ownerBuildings = ownerRosterNation ? getNationBuildings(ownerRosterNation) : null;
  const fortDefensePerLevel = getFortDefensePerLevel(ps.owner);
  const fortBonus = Math.round(ps.fortLevel * fortDefensePerLevel * 100);
  const terrainBonus = Math.round(terrain.defenseBonus * 100);
  const capturedNow = ps.capturedThisTurn;

  const relationLabel =
    ps.owner !== "neutral" && ps.owner !== playerId ? relationStatusLabelSafe(game, playerId, ps.owner) : null;
  const adjacentOwnArmies = def.neighbors
    .map((neighborId) => armyAt(game, neighborId))
    .filter((candidate): candidate is Army => candidate !== null && candidate.nationId === playerId);

  const handleRecruit = (role: UnitRole) => {
    act({ type: "recruit", provinceId, role });
  };

  const handleBuild = (category: BuildingCategory) => {
    act({ type: "build", provinceId, category });
  };

  const slots = buildingSlotCategories(ps);

  return (
    <div className="orders-tab">
      <button type="button" className="back-link" onClick={clearSelection}>
        <ArrowLeft size={14} /> Back to overview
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
              {def.capitalOf ? <span className="capital-tag"><Star size={11} fill="currentColor" /> Capital</span> : null}
            </span>
          </div>
          <div className="vp-badge" title="Victory Points awarded for controlling this province">
            <Star size={15} fill="currentColor" />
            <strong>{def.vp}</strong>
            <span>VP</span>
          </div>
        </div>

        <div className="province-facts">
          <div className="fact">
            <span className="fact-label">Terrain</span>
            <span className="fact-value">{terrain.name}</span>
            <span className="fact-sub">{terrainBonus > 0 ? `+${terrainBonus}% defense` : "No defense bonus"}</span>
          </div>
          <div className="fact">
            <span className="fact-label">{ownerBuildings ? ownerBuildings.fort.name : "Fort"}</span>
            <span className="fact-value">{ps.fortLevel > 0 ? `Level ${ps.fortLevel}` : "None"}</span>
            <span className="fact-sub">{fortBonus > 0 ? `+${fortBonus}% defense` : "No fort bonus"}</span>
          </div>
          <div className="fact">
            <span className="fact-label">Garrison</span>
            <span className="fact-value">{garrison} <small>Infantry</small></span>
            <span className="fact-sub">Free defenders{def.capitalOf === ps.owner ? " · +capital guard" : ""}</span>
          </div>
          <div className="fact">
            <span className="fact-label">Field army</span>
            <span className="fact-value">{army ? armyStrength(army) : "—"}</span>
            <span className="fact-sub">{army ? `${army.name} · ${compositionText(army.units)}` : "None stationed"}</span>
          </div>
        </div>

        <div className="building-slots" aria-label={`Building slots: ${usedSlots} of ${MAX_BUILDING_SLOTS} used`}>
          {Array.from({ length: MAX_BUILDING_SLOTS }).map((_, index) => {
            const category = slots[index];
            const Icon = category ? BUILDING_ICON[category] : null;
            const name = category && ownerBuildings ? ownerBuildings[category].name : null;
            return (
              <span key={index} className={`slot-pill ${category ? "is-filled" : ""}`} title={category ? BUILDING_CATEGORY_INFO[category].name : "Empty building slot"}>
                {Icon ? <Icon size={12} /> : null}
                {name ?? "Empty slot"}
              </span>
            );
          })}
        </div>
      </div>

      {owned ? (
        <>
          <div className="province-income-row">
            <span><Coins size={14} /> {summary.goldIncome} gold/turn</span>
            <span><Users size={14} /> {summary.manpowerIncome} manpower/turn</span>
          </div>

          {ps.orderedThisTurn ? (
            capturedNow ? (
              <div className="notice-box is-gold">
                <Swords size={16} />
                <p>
                  <strong>Just captured.</strong> {def.name} was taken this turn, so it cannot recruit or build
                  until next turn. Your army is stationed here and will refill at home next turn.
                </p>
              </div>
            ) : (
              <div className="notice-box is-neutral">
                <Check size={16} />
                <p>
                  <strong>Orders given.</strong> {def.name} has already recruited or built this turn. It will be
                  ready for a new order next turn.
                </p>
              </div>
            )
          ) : null}

          <div className="section-heading-row">
            <span className="section-label">Recruit</span>
            <span className="section-count">One order per province per turn</span>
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
                ? capturedNow
                  ? "Just captured — ready for orders next turn."
                  : "Already ordered this turn."
                : atCap
                  ? `${army?.name ?? "The army"} is at maximum strength (${MAX_ARMY_STRENGTH}).`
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
                  onClick={() => handleRecruit(role)}
                  title={reason ?? `${info.shortRule}. +${gained} ${info.name} strength in ${def.name}.`}
                  style={{ ["--role-color" as string]: info.color, ["--role-soft" as string]: info.soft }}
                >
                  <span className="order-card-icon role-icon"><RoleIcon role={role} size={18} /></span>
                  <span className="order-card-body">
                    <span className="order-card-head">
                      <strong>{unit.name}{isSignature ? <em className="signature-tag">Signature</em> : null}</strong>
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
                        ? `+${gained} strength${signatureActive ? " (incl. Military building +1)" : ""} → ${army.name} (now ${armyStrength(army)}/${armyMaxStrength(army)})`
                        : `Musters a new army here with ${gained} ${info.name} strength. It can act immediately.`}
                    </span>
                    {reason && !ps.orderedThisTurn ? <span className="order-card-reason">{reason}</span> : null}
                  </span>
                  <ChevronRight size={17} className="order-card-arrow" />
                </button>
              );
            })}
          </div>

          <div className="section-heading-row">
            <span className="section-label">Build</span>
            <span className="section-count">{MAX_BUILDING_SLOTS - usedSlots} of {MAX_BUILDING_SLOTS} slots free</span>
          </div>
          <div className="build-grid">
            {BUILDING_CATEGORIES.map((category) => {
              const b = buildings[category];
              const Icon = BUILDING_ICON[category];
              const alreadyBuilt =
                (category === "economy" && ps.economy) || (category === "military" && ps.military);
              const fortMaxed = category === "fort" && ps.fortLevel >= MAX_FORT_LEVEL;
              const title = category === "fort" && ps.fortLevel > 0 && !fortMaxed ? `${b.name} · level ${ps.fortLevel + 1}` : b.name;
              const builtLabel = alreadyBuilt ? "Built" : fortMaxed ? `${b.name} max` : null;
              const noSlots = usedSlots >= MAX_BUILDING_SLOTS && !alreadyBuilt && !fortMaxed;
              const reason =
                alreadyBuilt
                  ? `Already built here.`
                  : fortMaxed
                    ? `Maximum fort level reached.`
                    : ps.orderedThisTurn
                      ? capturedNow
                        ? "Just captured this turn."
                        : "Already ordered this turn."
                      : noSlots
                        ? "No building slots free."
                        : nation.treasury < b.goldCost
                          ? `Need ${b.goldCost} gold.`
                          : null;
              const disabled = Boolean(reason);
              return (
                <button
                  type="button"
                  key={category}
                  className={`build-card cat-${category} ${disabled ? "is-disabled" : ""} ${alreadyBuilt ? "is-built" : ""}`}
                  disabled={disabled}
                  onClick={() => handleBuild(category)}
                  title={reason ?? b.blurb}
                >
                  <span className="build-card-top">
                    <span className="build-card-icon"><Icon size={17} /></span>
                    <span className="build-card-title">{title}</span>
                    {builtLabel ? <span className="built-tag"><Check size={11} /> {builtLabel}</span> : null}
                  </span>
                  <span className="build-card-desc">{b.effectLabels.join(" · ")}</span>
                  <span className="build-card-foot">
                    {reason ? (
                      <span className="build-card-reason">{reason}</span>
                    ) : (
                      <span className="build-card-action">
                        {category === "fort" && ps.fortLevel > 0 ? "Upgrade" : "Build"} <ChevronRight size={13} />
                      </span>
                    )}
                    {!builtLabel || (category === "fort" && !fortMaxed) ? (
                      <span className={`order-cost ${nation.treasury < b.goldCost ? "is-short" : ""}`}>
                        <Coins size={13} /> {b.goldCost}
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="side-footnote">
            Your buildings are unique to {NATIONS[playerId].shortName}. Each province has {MAX_BUILDING_SLOTS} slots:
            one {buildings.economy.name}, one {buildings.military.name}, and up to two levels of {buildings.fort.name}.
            Buildings work from the end of the current turn.
          </p>
        </>
      ) : (
        <>
          <div className="notice-box is-neutral">
            <Shield size={16} />
            <p>
              {ps.owner === "neutral" ? (
                <>
                  <strong>A Free Province.</strong> Its militia of {garrison} Infantry defends it, but no nation will
                  come to its aid. Neutral provinces never declare war.
                </>
              ) : (
                <>
                  <strong>{summary.ownerName}</strong> controls {def.name}. Status with you:{" "}
                  <strong>{relationLabel}</strong>.
                </>
              )}
            </p>
          </div>

          {!owned && adjacentOwnArmies.length > 0 ? (
            <>
              <div className="section-heading-row">
                <span className="section-label">Armies ready to strike</span>
                <span className="section-count">Adjacent to {def.name}</span>
              </div>
              <ul className="army-list">
                {adjacentOwnArmies.map((candidate) => (
                  <li key={candidate.id}>
                    <button type="button" className="army-list-row is-ready" onClick={() => focusArmy(candidate.id)}>
                      <Crest owner={playerId} size="sm" />
                      <span className="army-list-main">
                        <span className="army-list-name"><strong>{candidate.name}</strong></span>
                        <span className="army-list-sub">Strength {armyStrength(candidate)}/{armyMaxStrength(candidate)} · {compositionText(candidate.units)}</span>
                      </span>
                      <span className="army-list-right"><span className="strength-pill">{armyStrength(candidate)}</span><ChevronRight size={16} /></span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="side-footnote">
                Select an army, then click {def.name} on the map (or pick it from the destination list) to see a
                battle forecast with unit matchups. Nothing is committed until you confirm.
              </p>
            </>
          ) : !owned ? (
            <div className="empty-note">
              No army of yours borders {def.name}. Move an army closer, or choose another target.
            </div>
          ) : null}

          {ps.owner !== "neutral" && !owned ? (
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
  if (relation.nonAggressionUntilTurn >= game.turn) bits.push(`Non-aggression until turn ${relation.nonAggressionUntilTurn}`);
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
    const combined = merged ? total(merged.units) : armyStrength(army);
    const combinedMax = merged ? total(merged.maxUnits) : armyMaxStrength(army);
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
            <span>{armyStrength(army)} strength · {compositionText(army.units)}</span>
          </div>
          <span className="march-arrow"><ArrowRight size={20} /></span>
          <div className="march-end">
            <span className="march-label">{targetDef.name}</span>
            <strong>{merging ? occupant.name : "Arrives in province"}</strong>
            <span>
              {merging
                ? `${combined} strength after merge · ${compositionText(merged!.units)}`
                : `${terrain.name} · +${Math.round(terrain.defenseBonus * 100)}% defense`}
            </span>
          </div>
        </div>

        <div className="preview-details">
          <div className="preview-detail-row">
            <span>Action cost</span>
            <strong>Your only action this turn</strong>
          </div>
          {merging ? (
            <div className="preview-detail-row">
              <span>Resulting army</span>
              <strong>{occupant.name} · {combined}/{combinedMax} strength</strong>
            </div>
          ) : (
            <div className="preview-detail-row">
              <span>Province defenses</span>
              <strong>Garrison {getGarrison(game, targetProvinceId)} Infantry · Fort {targetState.fortLevel}</strong>
            </div>
          )}
          <div className="preview-detail-row">
            <span>After this order</span>
            <strong>{merging ? "The merged army is done for this turn" : `${army.name} is done for this turn`}</strong>
          </div>
        </div>

        {truncated ? (
          <div className="notice-box is-warning">
            <AlertTriangle size={16} />
            <p>
              An army can hold at most {MAX_ARMY_STRENGTH} strength. The merged army will be capped at{" "}
              {MAX_ARMY_STRENGTH}; excess strength is disbanded.
            </p>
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
  const defenseMultiplierValue =
    1 + TERRAIN_INFO[targetDef.terrain].defenseBonus + targetState.fortLevel * fortDefense;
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
        <span className="matchup-vs">versus</span>
        <div className="matchup-side">
          <Crest owner={owner} size="md" dimmed={owner === "neutral"} />
          <strong>{owner === "neutral" ? "Free militia" : NATIONS[owner].shortName}</strong>
          <span>{forecast.defenderStrength} defenders</span>
          {renderComp(forecast.defenderUnits, owner === "neutral" ? null : owner)}
        </div>
      </div>

      {counterNotes.length > 0 ? (
        <div className="counter-notes" aria-label="Unit counter matchups">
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
          <span>Expected loss: <strong>−{forecast.expectedAttackerLoss}</strong> of {forecast.attackerStrength} strength</span>
          <span>Defenders lose ~<strong>{forecast.expectedDefenderLoss}</strong></span>
        </div>
      </div>

      <div className="odds-breakdown">
        <div className="odds-row">
          <span className="odds-label">Your attack power</span>
          <strong className="odds-value">{forecast.attackerPower.toFixed(1)}</strong>
          <span className="odds-formula">
            {forecast.attackerStrength} strength · unit attack stats · counter multipliers included
          </span>
        </div>
        <div className="odds-row">
          <span className="odds-label">Their defense power</span>
          <strong className="odds-value">{forecast.defenderPower.toFixed(1)}</strong>
          <span className="odds-formula">
            ({targetArmy ? `${total(targetArmy.units)} field + ` : ""}garrison {garrison} Infantry) × unit defense · counters · ×{defenseMultiplierValue.toFixed(2)} terrain/fort
          </span>
        </div>
        {defenderBonuses.length > 0 ? (
          <div className="odds-chips">
            {defenderBonuses.map((bonus) => (
              <span key={bonus} className="odds-chip">{bonus}</span>
            ))}
            <span className="odds-chip">Garrison {garrison} Infantry</span>
          </div>
        ) : null}
      </div>

      {requiredWarWith ? (
        <div className="notice-box is-war">
          <Swords size={16} />
          <p>
            <strong>This attack declares war on {NATIONS[requiredWarWith].name}.</strong> Any trade pact is
            cancelled. A two-turn truce follows any peace treaty.
          </p>
        </div>
      ) : null}

      {isCapital ? (
        <div className="notice-box is-gold">
          <Star size={16} />
          <p>
            <strong>Enemy capital.</strong> Capturing it awards 3 Victory Points and 15 gold plunder. The
            capital also has a permanent home guard.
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
        Odds are simulated from {FORECAST_SAMPLES.toLocaleString("en-US")} battles. Counters: Infantry beats
        Cavalry, Cavalry beats Ranged, Ranged beats Infantry (+35% / −20%). A defender always keeps at least 1
        strength if the attack fails; a winning attacker takes the province.
      </p>

      <div className="preview-actions">
        <button
          type="button"
          className={`btn btn-lg btn-block ${forecast.verdict === "reckless" ? "btn-outline-ink" : "btn-danger"}`}
          onClick={confirmTarget}
        >
          <Swords size={17} />
          {requiredWarWith ? `Declare war & attack` : `Attack ${targetDef.name}`}
        </button>
        <button type="button" className="btn btn-ghost-ink btn-block" onClick={clearTarget}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function total(units: UnitCounts): number {
  return units.infantry + units.cavalry + units.ranged;
}
