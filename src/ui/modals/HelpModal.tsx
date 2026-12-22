import { useState } from "react";
import { Coins, Hammer, Handshake, Map as MapIcon, Shield, Star, Swords, Users } from "lucide-react";
import { Modal } from "../components/Modal";
import { TerrainGlyph } from "../game/TerrainGlyph";
import { RatingPips } from "../game/RatingPips";
import { ResourceTag } from "../game/ResourceTag";
import { useGameStore } from "../../store/gameStore";
import {
  BUILDING_CATEGORIES,
  BUILDING_CATEGORY_INFO,
  COUNTER_ADVANTAGE,
  COUNTER_DISADVANTAGE,
  FORECAST_SAMPLES,
  MAX_ARMY_STRENGTH,
  MAX_BUILDING_SLOTS,
  MAX_FORT_LEVEL,
  MAX_TURNS,
  NATION_LIST,
  RESOURCE_INFO,
  ROLE_INFO,
  TERRAIN_INFO,
  UNIT_ROLES,
  VICTORY_VP_REQUIRED,
  getBuildingDefinition,
  getUnitDefinition,
  type TerrainDecorKind
} from "../../game";

type HelpTab = "basics" | "units" | "economy" | "world";

const HELP_TABS: Array<{ id: HelpTab; label: string; icon: typeof MapIcon }> = [
  { id: "basics", label: "Basics", icon: MapIcon },
  { id: "units", label: "Units", icon: Swords },
  { id: "economy", label: "Buildings", icon: Hammer },
  { id: "world", label: "Diplomacy", icon: Handshake }
];

const TERRAIN_LEGEND: Array<{ kind: TerrainDecorKind; label: string }> = [
  { kind: "tree", label: "Forest" },
  { kind: "hill", label: "Hills" },
  { kind: "peak", label: "Mountains" },
  { kind: "dune", label: "Desert" },
  { kind: "grass", label: "Plains" }
];

const ROLE_HEAD: Record<(typeof UNIT_ROLES)[number], string> = {
  infantry: "Infantry · beats Cavalry",
  cavalry: "Cavalry · beats Ranged",
  ranged: "Ranged · beats Infantry"
};

const ADV = Math.round((COUNTER_ADVANTAGE - 1) * 100);

export function HelpModal() {
  const closeModal = useGameStore((state) => state.closeModal);
  const [tab, setTab] = useState<HelpTab>("basics");

  return (
    <Modal className="help-modal" onClose={closeModal} labelledBy="help-title" closeLabel="Close Field Manual">
      <div className="help-header">
        <span className="help-book-icon"><Swords size={23} /></span>
        <div>
          <span className="eyebrow">Field Manual</span>
          <h2 id="help-title">How to command</h2>
        </div>
      </div>

      <div className="help-tabs" role="tablist" aria-label="Field Manual sections">
        {HELP_TABS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`help-tab ${tab === item.id ? "is-active" : ""}`}
              onClick={() => setTab(item.id)}
            >
              <Icon size={15} /> {item.label}
            </button>
          );
        })}
      </div>

      <div className="help-content" role="tabpanel">
        {tab === "basics" ? <BasicsHelp /> : null}
        {tab === "units" ? <UnitsHelp /> : null}
        {tab === "economy" ? <EconomyHelp /> : null}
        {tab === "world" ? <WorldHelp /> : null}
      </div>

      <div className="help-footer">
        <span><kbd>1</kbd> Orders <kbd>2</kbd> Build <kbd>3</kbd> Army <kbd>4</kbd> Diplomacy <kbd>H</kbd> Manual <kbd>Esc</kbd> Close</span>
        <button type="button" className="btn btn-ink btn-sm" onClick={closeModal}>Got it</button>
      </div>
    </Modal>
  );
}

function BasicsHelp() {
  return (
    <div className="help-grid">
      <section className="help-card help-card-wide">
        <h3><Star size={17} /> Goal</h3>
        <p>
          Control <strong>{VICTORY_VP_REQUIRED} of 56 Victory Points</strong> to win. Lose every province and you are
          out. After turn {MAX_TURNS}, the nation with the most VP wins.
        </p>
      </section>

      <section className="help-card">
        <h3><Swords size={17} /> A turn</h3>
        <ol className="help-number-list">
          <li><strong>Orders.</strong> Each army moves or attacks once. Click an army, then a dashed province.</li>
          <li><strong>Recruit &amp; build.</strong> Open the <strong>Build</strong> tab and click a province to give its order: recruit a unit or build.</li>
          <li><strong>End turn.</strong> Rivals move, then you collect gold and manpower.</li>
        </ol>
      </section>

      <section className="help-card">
        <h3><MapIcon size={17} /> The map</h3>
        <ul className="help-legend">
          <li><span className="legend-swatch swatch-owner" /> Coloured rim, pale centre — a nation&apos;s province</li>
          <li><span className="legend-token-dot">8</span> Army token — total strength</li>
          <li><span className="legend-token-dot is-militia">5</span> Grey token — neutral militia (Infantry)</li>
          <li><span className="legend-star"><Star size={12} fill="currentColor" /></span> Star — capital (3 VP)</li>
          <li><span className="legend-halo halo-move" /> Dashed amber — can march</li>
          <li><span className="legend-halo halo-attack" /> Dashed red — can attack</li>
          <li><ResourceTag resource="gold" /> Gold Lode — build a Gold Mine</li>
          <li><ResourceTag resource="manpower" /> Muster Grounds — build a War Camp</li>
        </ul>
        <div className="help-terrain-legend" aria-label="Terrain motifs on the map">
          {TERRAIN_LEGEND.map((item) => (
            <span key={item.kind} className="help-terrain-item">
              <svg viewBox="-20 -25 40 34" className="help-terrain-glyph" aria-hidden="true">
                <TerrainGlyph kind={item.kind} x={0} y={4} scale={0.82} />
              </svg>
              {item.label}
            </span>
          ))}
        </div>
      </section>

      <section className="help-card help-card-wide">
        <h3><MapIcon size={17} /> Map modes</h3>
        <p>Each tab changes the map:</p>
        <ul className="help-bullets">
          <li><strong>Orders:</strong> terrain map. Select an army to see where it can march or attack.</li>
          <li><strong>Army:</strong> provinces in their owner&apos;s colour, with a bar under each army showing its Infantry / Cavalry / Ranged mix. Hover for details; click your army to command it.</li>
          <li><strong>Diplomacy:</strong> provinces coloured by your standing — <strong>You</strong>, <strong>At war</strong>, <strong>Trade</strong>, <strong>Pact</strong>, <strong>At peace</strong>, <strong>Free</strong>. Hover a province for details.</li>
        </ul>
        <p>
          <strong>Build</strong> tab — the map changes colour:
        </p>
        <div className="help-build-legend">
          <span className="help-build-chip tone-green"><i className="build-dot is-green" /> Green — you can give an order here</span>
          <span className="help-build-chip tone-red"><i className="build-dot is-red" /> Red — yours, but you can&apos;t give an order now</span>
          <span className="help-build-chip tone-grey"><i className="build-dot is-grey" /> Grey — not your territory</span>
        </div>
        <p>
          Each province shows its buildings <strong>built / possible</strong>, e.g. <code>1/3</code>: normal provinces hold 3
          buildings, resource provinces hold 4. Click a province to recruit or build. Each province takes one order per
          turn.
        </p>
      </section>

      <section className="help-card help-card-wide">
        <h3><MapIcon size={17} /> Controls</h3>
        <ul className="help-bullets">
          <li><strong>Click</strong> an army, then a dashed province to preview a march or attack.</li>
          <li><strong>Click</strong> a province with no army selected to inspect it and recruit.</li>
          <li><strong>Build tab:</strong> click any province to see its buildings. Every tab has its own map mode; switch tabs to change it.</li>
          <li><strong>Drag</strong> to pan; <strong>scroll</strong> or <strong>+/−</strong> to zoom.</li>
          <li><strong>Keys:</strong> <kbd>1</kbd> Orders · <kbd>2</kbd> Build · <kbd>3</kbd> Army · <kbd>4</kbd> Diplomacy · <kbd>H</kbd> Manual · <kbd>Esc</kbd> Back.</li>
        </ul>
      </section>
    </div>
  );
}

function UnitsHelp() {
  return (
    <div className="help-grid">
      <section className="help-card help-card-wide">
        <h3><Swords size={17} /> Counters</h3>
        <div className="help-counter-cycle">
          {UNIT_ROLES.map((role) => (
            <div className="help-cycle-step" key={role}>
              <span className="help-cycle-role">{ROLE_INFO[role].name}</span>
              <span>beats</span>
              <span className="help-cycle-role">{ROLE_INFO[ROLE_INFO[role].beats].name}</span>
              <em>+{ADV}%</em>
            </div>
          ))}
        </div>
        <p>
          A countering role deals <strong>×{COUNTER_ADVANTAGE.toFixed(2)}</strong> power; the countered role deals only{" "}
          <strong>×{COUNTER_DISADVANTAGE.toFixed(2)}</strong>. Against a mixed enemy the bonuses average out. Garrisons
          and militia count as Infantry.
        </p>
      </section>

      <section className="help-card help-card-wide">
        <h3><Users size={17} /> National units</h3>
        <div className="help-table-wrap">
          <table className="help-roster-table">
            <thead>
              <tr>
                <th>Nation</th>
                {UNIT_ROLES.map((role) => <th key={role}>{ROLE_HEAD[role]}</th>)}
              </tr>
            </thead>
            <tbody>
              {NATION_LIST.map((nation) => (
                <tr key={nation.id}>
                  <th scope="row">{nation.shortName}</th>
                  {UNIT_ROLES.map((role) => {
                    const unit = getUnitDefinition(nation.id, role);
                    return (
                      <td key={role} className={nation.signatureRole === role ? "is-signature" : ""}>
                        <strong>{unit.name}</strong>
                        <span className="help-pips-row">
                          <RatingPips kind="attack" value={unit.attackRating} size={10} />
                          <RatingPips kind="defense" value={unit.defenseRating} size={10} />
                        </span>
                        <span className="help-cost">{unit.costGold} gold · {unit.costManpower} manpower</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="help-small">
          <Swords size={11} /> = attack rating · <Shield size={11} /> = defense rating (1–5). Bold cells are each
          nation&apos;s signature unit: +1 strength when recruited in a province with its Military building.
        </p>
      </section>

      <section className="help-card help-card-wide">
        <h3><Swords size={17} /> Battles</h3>
        <div className="formula-row">
          <div className="formula-box">
            <span>Attack</span>
            <strong>Σ strength × unit attack × counters</strong>
          </div>
          <span className="formula-vs">vs</span>
          <div className="formula-box">
            <span>Defense</span>
            <strong>Σ strength × unit defense × counters × terrain &amp; fort</strong>
          </div>
        </div>
        <p>
          Each side rolls luck (0.72–1.28). The preview simulates {FORECAST_SAMPLES.toLocaleString("en-US")} battles.
        </p>
        <ul className="help-bullets">
          <li><strong>Win:</strong> you take the province. Losses are shared across your roles.</li>
          <li><strong>Lose:</strong> your army retreats with losses; the defender keeps at least 1 strength.</li>
          <li><strong>Recruit:</strong> +4 strength of the chosen role (+5 for your signature unit with your Military building). Max {MAX_ARMY_STRENGTH} per army.</li>
          <li><strong>Reinforce:</strong> armies at home regain +1 strength per turn (+1 with your Military building).</li>
          <li><strong>Merging:</strong> march into a friendly army to merge (capped at {MAX_ARMY_STRENGTH}).</li>
        </ul>
      </section>

      <section className="help-card help-card-wide">
        <h3><Shield size={17} /> Terrain, forts &amp; capitals</h3>
        <div className="mini-table">
          {Object.entries(TERRAIN_INFO).map(([key, info]) => (
            <div key={key}>
              <span>{info.name}</span>
              <strong>{info.defenseBonus > 0 ? `+${Math.round(info.defenseBonus * 100)}% defense` : "no bonus"}</strong>
            </div>
          ))}
          <div><span>Fort</span><strong>+15% to +17% per level · max {MAX_FORT_LEVEL}</strong></div>
          <div><span>Capital</span><strong>3 VP · +2 home guard · Fort 1 · +15 gold plunder when captured</strong></div>
        </div>
      </section>
    </div>
  );
}

function EconomyHelp() {
  const buildingIcon = { economy: Coins, military: Swords, fort: Shield } as const;
  return (
    <div className="help-grid">
      <section className="help-card help-card-wide">
        <h3><Coins size={17} /> Special resources</h3>
        <p>
          Provinces marked with a badge hold a special resource. Capture the province, then build on the resource:
        </p>
        <div className="help-two-col">
          {(["gold", "manpower"] as const).map((resource) => {
            const info = RESOURCE_INFO[resource];
            return (
              <div key={resource}>
                <h4><ResourceTag resource={resource} /> → {info.buildingName}</h4>
                <p>
                  <strong>{info.short}</strong> · costs {info.goldCost} gold. <strong>Destroyed if the province is
                  captured.</strong> The resource stays, so the new owner can rebuild.
                </p>
              </div>
            );
          })}
        </div>
        <p className="help-small">Resource buildings use their own extra slot: resource provinces hold 4 buildings instead of 3.</p>
      </section>

      <section className="help-card">
        <h3><Coins size={17} /> Gold &amp; manpower</h3>
        <p>
          Provinces pay taxes and manpower each turn. Trade pacts add 4 gold. Armies cost upkeep of 1 gold per 4
          strength (rounded up). Recruiting costs both gold and manpower.
        </p>
      </section>

      <section className="help-card">
        <h3><Users size={17} /> Province orders</h3>
        <p>
          One order per province per turn. Each province has {MAX_BUILDING_SLOTS} regular slots: one Economy, one
          Military, and Fort levels (max {MAX_FORT_LEVEL}). A captured province waits until next turn.
        </p>
      </section>

      <section className="help-card help-card-wide">
        <h3><Hammer size={17} /> Unique buildings</h3>
        <div className="help-table-wrap">
          <table className="help-roster-table help-building-table">
            <thead>
              <tr>
                <th>Nation</th>
                {BUILDING_CATEGORIES.map((category) => (
                  <th key={category}>{BUILDING_CATEGORY_INFO[category].name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {NATION_LIST.map((nation) => (
                <tr key={nation.id}>
                  <th scope="row">{nation.shortName}</th>
                  {BUILDING_CATEGORIES.map((category) => {
                    const b = getBuildingDefinition(nation.id, category);
                    const Icon = buildingIcon[category];
                    return (
                      <td key={category}>
                        <strong><Icon size={12} /> {b.name}</strong>
                        <span className="help-cost">{b.goldCost} gold</span>
                        <span>{b.effectLabels.join(" · ")}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="help-card help-card-wide">
        <h3><Shield size={17} /> Difficulty</h3>
        <p>
          <strong>Cadet:</strong> rivals earn 15% less. <strong>Field Marshal:</strong> fair fight. <strong>Grandmaster:</strong>{" "}
          rivals earn 15% more. You always play with neutral rules.
        </p>
      </section>
    </div>
  );
}

function WorldHelp() {
  return (
    <div className="help-grid">
      <section className="help-card help-card-wide">
        <h3><Handshake size={17} /> Treaties &amp; war</h3>
        <div className="help-two-col">
          <div>
            <h4>Trade pact</h4>
            <p>+4 gold per turn for both sides. War cancels it.</p>
            <h4>Non-aggression pact</h4>
            <p>No war for 6 turns.</p>
          </div>
          <div>
            <h4>Declaring war</h4>
            <p>Declare in the Diplomacy tab, or simply attack — war follows automatically.</p>
            <h4>Peace</h4>
            <p>Ends the war. A 2-turn truce follows.</p>
          </div>
        </div>
        <p className="help-small">
          Rivals leave you alone for the first two turns. Free Provinces never declare war.
        </p>
      </section>

      <section className="help-card">
        <h3><Users size={17} /> Rivals</h3>
        <ul className="help-bullets">
          <li>They read your army mix and recruit the role that counters it.</li>
          <li>They mass armies before storming forts and capitals.</li>
          <li>They trade, sign pacts, and make peace when a war turns sour.</li>
          <li>Same rules, same costs, same forecasts as you.</li>
        </ul>
      </section>

      <section className="help-card">
        <h3><Star size={17} /> Winning</h3>
        <ul className="help-bullets">
          <li><strong>Win:</strong> reach {VICTORY_VP_REQUIRED} Victory Points.</li>
          <li><strong>Lose:</strong> a rival reaches {VICTORY_VP_REQUIRED} VP, or you lose every province.</li>
          <li><strong>Armistice:</strong> after turn {MAX_TURNS}, the highest VP wins.</li>
          <li><strong>Capitals:</strong> 3 VP and +15 gold plunder when captured.</li>
        </ul>
      </section>
    </div>
  );
}
