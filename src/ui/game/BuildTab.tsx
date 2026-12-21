import {
  ArrowLeft,
  Check,
  ChevronRight,
  Coins,
  Gem,
  Pickaxe,
  Shield,
  Swords,
  UserPlus
} from "lucide-react";
import { Crest } from "../components/Crest";
import { ResourceTag } from "./ResourceTag";
import { useGameStore } from "../../store/gameStore";
import {
  BUILDING_CATEGORIES,
  buildingSlotsUsed,
  getBuildingDefinition,
  getFortDefensePerLevel,
  getUnitDefinition,
  MAX_BUILDING_SLOTS,
  MAX_FORT_LEVEL,
  NATIONS,
  provinceBuildStatus,
  provinceDef,
  provincesOwnedByState,
  RESOURCE_INFO,
  type BuildChoice,
  type GameState
} from "../../game";

const CATEGORY_ICON = {
  economy: Coins,
  military: Swords,
  fort: Shield
} as const;

interface BuildCardModel {
  key: BuildChoice;
  icon: typeof Coins;
  title: string;
  desc: string;
  cost: number;
  /** True when this building is already standing at its best (forts: max level). */
  complete: boolean;
  /** Short tag shown at the top right for levels already built (e.g. "Built", "Level 1"). */
  tag: string | null;
  disabled: boolean;
  reason: string | null;
  actionLabel: string;
  extraClass: string;
}

export function BuildTab() {
  const game = useGameStore((state) => state.game);
  if (!game) return null;
  return <BuildTabContent game={game} />;
}

function BuildTabContent({ game }: { game: GameState }) {
  const selectedProvinceId = useGameStore((state) => state.selectedProvinceId);
  const selectBuildProvince = useGameStore((state) => state.selectBuildProvince);
  const clearSelection = useGameStore((state) => state.clearSelection);
  const playerId = game.playerNation;
  const nation = NATIONS[playerId];

  if (!selectedProvinceId) {
    const owned = provincesOwnedByState(game, playerId)
      .map((id) => ({ id, def: provinceDef(id), status: provinceBuildStatus(game, id) }))
      .sort(
        (a, b) =>
          Number(b.status.tone === "green") - Number(a.status.tone === "green") ||
          Number(Boolean(b.def.resource)) - Number(Boolean(a.def.resource)) ||
          a.def.name.localeCompare(b.def.name)
      );
    const ready = owned.filter((entry) => entry.status.tone === "green").length;

    return (
      <div className="build-tab">
        <div className="side-intro">
          <span className="side-kicker">Build</span>
          <h2>Place a building</h2>
          <p>Click a green province on the map, or pick one below.</p>
        </div>

        <div className="build-legend" aria-label="Build map legend">
          <span><i className="build-dot is-green" /> Can build</span>
          <span><i className="build-dot is-red" /> Can&apos;t build</span>
          <span><i className="build-dot is-grey" /> Not yours</span>
        </div>

        <div className="section-heading-row">
          <span className="section-label">Your provinces</span>
          <span className="section-count">{ready} ready</span>
        </div>

        <ul className="build-province-list">
          {owned.map(({ id, def, status }) => (
            <li key={id}>
              <button
                type="button"
                className={`build-province-row tone-${status.tone}`}
                onClick={() => selectBuildProvince(id)}
                title={status.reason ?? `Can build in ${def.name}`}
              >
                <span className={`build-dot is-${status.tone}`} />
                <span className="build-province-name">
                  {def.name}
                  {def.resource ? <ResourceTag resource={def.resource} showName={false} /> : null}
                </span>
                <span className="build-count">{status.placed}/{status.max}</span>
                <ChevronRight size={15} />
              </button>
            </li>
          ))}
        </ul>

        <div className="side-tip">
          <Pickaxe size={15} />
          <p>
            <strong>{nation.shortName} buildings.</strong> One order per province each turn. Resource buildings are
            destroyed if the province is captured.
          </p>
        </div>
      </div>
    );
  }

  const def = provinceDef(selectedProvinceId);
  const ps = game.provinces[selectedProvinceId];
  const status = provinceBuildStatus(game, selectedProvinceId);
  const owned = ps.owner === playerId;
  const regularFull = buildingSlotsUsed(ps) >= MAX_BUILDING_SLOTS;
  const cards = owned ? buildCardsFor(game, selectedProvinceId) : [];

  return (
    <div className="build-tab">
      <button type="button" className="back-link" onClick={clearSelection}>
        <ArrowLeft size={14} /> Overview
      </button>

      <div className="build-province-head">
        <div className="build-province-title">
          <Crest owner={ps.owner} size="md" dimmed={ps.owner === "neutral"} />
          <div>
            <span className="side-kicker">{owned ? "Your province" : status.tone === "grey" ? "Not your territory" : "Province"}</span>
            <h2>{def.name}</h2>
          </div>
        </div>
        <div className={`build-count-badge tone-${status.tone}`} title="Buildings placed out of the province's maximum">
          <strong>
            {status.placed}
            <small>/{status.max}</small>
          </strong>
          <span>built</span>
        </div>
      </div>

      <div className="build-tags">
        {def.resource ? <ResourceTag resource={def.resource} /> : null}
        {owned ? (
          status.tone === "green" ? (
            <span className="build-status-chip tone-green"><i className="build-dot is-green" /> Can build</span>
          ) : (
            <span className="build-status-chip tone-red"><i className="build-dot is-red" /> {status.reason}</span>
          )
        ) : (
          <span className="build-status-chip tone-grey"><i className="build-dot is-grey" /> Not yours</span>
        )}
      </div>

      {!owned ? (
        <div className="notice-box is-neutral">
          <Shield size={16} />
          <p>
            {ps.owner === "neutral"
              ? "A Free Province. Capture it to build here."
              : `${NATIONS[ps.owner].shortName} controls ${def.name}. Capture it to build here.`}
          </p>
        </div>
      ) : (
        <>
          <div className="build-grid">
            {cards.map((card) => {
              const Icon = card.icon;
              const short = owned && game.nations[playerId].treasury < card.cost;
              return (
                <button
                  key={card.key}
                  type="button"
                  className={`build-card cat-${card.key} ${card.extraClass} ${card.disabled ? "is-disabled" : ""} ${card.tag ? "is-built" : ""}`}
                  disabled={card.disabled}
                  onClick={() => useGameStore.getState().act({ type: "build", provinceId: selectedProvinceId, category: card.key })}
                  title={card.reason ?? card.desc}
                >
                  <span className="build-card-top">
                    <span className="build-card-icon"><Icon size={17} /></span>
                    <span className="build-card-title">{card.title}</span>
                    {card.tag ? (
                      <span className="built-tag"><Check size={11} /> {card.tag}</span>
                    ) : null}
                  </span>
                  <span className="build-card-desc">{card.desc}</span>
                  <span className="build-card-foot">
                    {card.reason ? (
                      <span className="build-card-reason">{card.reason}</span>
                    ) : card.complete ? (
                      <span className="build-card-done">Complete</span>
                    ) : (
                      <span className="build-card-action">
                        {card.actionLabel} <ChevronRight size={13} />
                      </span>
                    )}
                    {!card.complete ? (
                      <span className={`order-cost ${short && !card.disabled ? "is-short" : ""}`}>
                        <Coins size={13} /> {card.cost}
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>

          {regularFull ? (
            <p className="side-footnote">
              All {MAX_BUILDING_SLOTS} regular slots are used.
              {def.resource && !ps.resourceBuilt ? " The resource slot is still free." : ""}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

function buildCardsFor(game: GameState, provinceId: string): BuildCardModel[] {
  const def = provinceDef(provinceId);
  const ps = game.provinces[provinceId];
  const playerId = game.playerNation;
  const nation = game.nations[playerId];
  const buildings = {
    economy: getBuildingDefinition(playerId, "economy"),
    military: getBuildingDefinition(playerId, "military"),
    fort: getBuildingDefinition(playerId, "fort")
  };
  const regularFull = buildingSlotsUsed(ps) >= MAX_BUILDING_SLOTS;
  const busyReason = ps.orderedThisTurn
    ? ps.capturedThisTurn
      ? "Just captured"
      : "Already ordered"
    : null;

  const cards: BuildCardModel[] = [];

  // --- Regular buildings (economy, military, fort) --------------------------------
  const regularModels: Record<(typeof BUILDING_CATEGORIES)[number], {
    title: string;
    desc: string;
    cost: number;
    complete: boolean;
    tag: string | null;
    actionLabel: string;
  }> = {
    economy: {
      title: buildings.economy.name,
      desc: `+${buildings.economy.goldPerTurn ?? 0} gold per turn`,
      cost: buildings.economy.goldCost,
      complete: ps.economy,
      tag: ps.economy ? "Built" : null,
      actionLabel: "Build"
    },
    military: {
      title: buildings.military.name,
      desc: `+${buildings.military.manpowerPerTurn ?? 0} manpower · +1 reinforce · ${
        getUnitDefinition(playerId, buildings.military.signatureRole ?? "infantry").name
      } +1`,
      cost: buildings.military.goldCost,
      complete: ps.military,
      tag: ps.military ? "Built" : null,
      actionLabel: "Build"
    },
    fort: {
      title:
        ps.fortLevel > 0 && ps.fortLevel < MAX_FORT_LEVEL
          ? `${buildings.fort.name} · level ${ps.fortLevel + 1}`
          : buildings.fort.name,
      desc: `+${Math.round(getFortDefensePerLevel(playerId) * 100)}% defense per level`,
      cost: buildings.fort.goldCost,
      complete: ps.fortLevel >= MAX_FORT_LEVEL,
      tag: ps.fortLevel > 0 ? `Level ${ps.fortLevel}` : null,
      actionLabel: ps.fortLevel > 0 ? "Upgrade" : "Build"
    }
  };

  for (const category of BUILDING_CATEGORIES) {
    const model = regularModels[category];
    const built = model.complete;
    let reason: string | null = null;
    if (!built) {
      if (busyReason) reason = busyReason;
      else if (regularFull) reason = "Slots full";
      else if (nation.treasury < model.cost) reason = `Need ${model.cost} gold`;
    }
    cards.push({
      key: category,
      icon: CATEGORY_ICON[category],
      title: model.title,
      desc: model.desc,
      cost: model.cost,
      complete: built,
      tag: model.tag,
      disabled: built || reason !== null,
      reason: built ? null : reason,
      actionLabel: model.actionLabel,
      extraClass: ""
    });
  }

  // --- Special resource building (extra slot, high yield, lost on capture) --------
  if (def.resource) {
    const info = RESOURCE_INFO[def.resource];
    const icon = def.resource === "gold" ? Gem : UserPlus;
    const built = ps.resourceBuilt;
    let reason: string | null = null;
    if (!built) {
      if (busyReason) reason = busyReason;
      else if (nation.treasury < info.goldCost) reason = `Need ${info.goldCost} gold`;
    }
    cards.push({
      key: "resource",
      icon,
      title: info.buildingName,
      desc: `${info.short} · lost if captured`,
      cost: info.goldCost,
      complete: built,
      tag: built ? "Built" : null,
      disabled: built || reason !== null,
      reason: built ? null : reason,
      actionLabel: "Build",
      extraClass: `res-${def.resource}`
    });
  }

  return cards;
}
