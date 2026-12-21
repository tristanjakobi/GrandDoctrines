import { useState } from "react";
import { Swords, Coins, Handshake, Map as MapIcon, Shield, Star, Target, Users } from "lucide-react";
import { Modal } from "../components/Modal";
import { TerrainGlyph } from "../game/TerrainGlyph";
import { useGameStore } from "../../store/gameStore";
import {
  BASE_GARRISON,
  BUILDING_CATEGORIES,
  BUILDING_CATEGORY_INFO,
  CAPITAL_GUARD_BONUS,
  CAPITAL_PLUNDER_GOLD,
  CAPITAL_STARTING_FORT_LEVEL,
  COUNTER_ADVANTAGE,
  COUNTER_DISADVANTAGE,
  FORECAST_SAMPLES,
  getBuildingDefinition,
  getUnitDefinition,
  MAX_ARMY_STRENGTH,
  MAX_BUILDING_SLOTS,
  MAX_FORT_LEVEL,
  MAX_TURNS,
  NATION_LIST,
  RECRUIT_STRENGTH,
  SIGNATURE_RECRUIT_BONUS,
  TERRAIN_INFO,
  TRADE_INCOME_BASE,
  UNIT_ROLES,
  VICTORY_VP_REQUIRED,
  type BuildingCategory,
  type TerrainDecorKind,
  type UnitRole
} from "../../game";

type HelpTab = "basics" | "units" | "economy" | "world";

const HELP_TABS: Array<{ id: HelpTab; label: string; icon: typeof MapIcon }> = [
  { id: "basics", label: "The basics", icon: MapIcon },
  { id: "units", label: "Units & counters", icon: Swords },
  { id: "economy", label: "Buildings & economy", icon: Coins },
  { id: "world", label: "Diplomacy & victory", icon: Handshake }
];

const TERRAIN_LEGEND: Array<{ kind: TerrainDecorKind; label: string }> = [
  { kind: "tree", label: "Forest" },
  { kind: "hill", label: "Hills" },
  { kind: "peak", label: "Mountains" },
  { kind: "dune", label: "Desert" },
  { kind: "grass", label: "Plains" }
];

const ADV = Math.round((COUNTER_ADVANTAGE - 1) * 100);

const ROLE_HEAD: Record<UnitRole, string> = {
  infantry: "Infantry (beats Cavalry)",
  cavalry: "Cavalry (beats Ranged)",
  ranged: "Ranged (beats Infantry)"
};

export function HelpModal() {
  const closeModal = useGameStore((state) => state.closeModal);
  const [tab, setTab] = useState<HelpTab>("basics");

  return (
    <Modal className="help-modal" onClose={closeModal} labelledBy="help-title" closeLabel="Close Field Manual">
      <div className="help-header">
        <span className="help-book-icon"><Swords size={23} /></span>
        <div>
          <span className="eyebrow">Field Manual</span>
          <h2 id="help-title">Everything you need to command</h2>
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
        <span><kbd>1</kbd> Orders <kbd>2</kbd> Army <kbd>3</kbd> Diplomacy <kbd>H</kbd> Manual <kbd>Esc</kbd> Cancel / close</span>
        <button type="button" className="btn btn-ink btn-sm" onClick={closeModal}>Got it</button>
      </div>
    </Modal>
  );
}

function BasicsHelp() {
  return (
    <div className="help-grid">
      <section className="help-card help-card-wide">
        <h3><Target size={17} /> What am I trying to do?</h3>
        <p>
          Control <strong>{VICTORY_VP_REQUIRED} of the world&apos;s 56 Victory Points</strong>. Every province
          has a star value from 1 to 3; capitals are worth 3. The first nation to reach {VICTORY_VP_REQUIRED} VP
          wins immediately. If a rival gets there first, you lose.
        </p>
        <p>
          You are knocked out only if you lose <strong>every</strong> province. If nobody has won by the end of
          turn {MAX_TURNS}, the nation with the most Victory Points wins the armistice.
        </p>
      </section>

      <section className="help-card">
        <h3><Swords size={17} /> A turn in three beats</h3>
        <ol className="help-number-list">
          <li><strong>Give orders.</strong> Each army can march or attack once per turn. Each province takes one order: recruit one unit type, or build one of your nation&apos;s unique buildings.</li>
          <li><strong>End the turn.</strong> Rival nations move, recruit, build, and scheme.</li>
          <li><strong>Read the dispatch.</strong> Collect taxes and manpower, then plan the next turn with what changed.</li>
        </ol>
      </section>

      <section className="help-card">
        <h3><MapIcon size={17} /> Reading the map</h3>
        <ul className="help-legend">
          <li><span className="legend-swatch swatch-owner" /> Coloured rim, pale centre — a nation&apos;s province</li>
          <li><span className="legend-swatch swatch-neutral" /> Parchment province — neutral Free Province</li>
          <li><span className="legend-token-dot">8</span> Shield token — field army and its total strength</li>
          <li><span className="legend-token-dot is-militia">5</span> Grey circle — neutral militia (Infantry)</li>
          <li><span className="legend-star"><Star size={12} fill="currentColor" /></span> Star above a province — a capital (3 VP)</li>
          <li><span className="legend-halo halo-move" /> Gold dashed outline — can march here</li>
          <li><span className="legend-halo halo-attack" /> Red dashed outline — can attack here</li>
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

      <section className="help-card">
        <h3><MapIcon size={17} /> Controls</h3>
        <ul className="help-bullets">
          <li><strong>Select</strong> an army by clicking its shield token, or pick it from the Orders tab.</li>
          <li><strong>Click</strong> a dashed province to preview a march or attack. Nothing happens until you confirm.</li>
          <li><strong>Click</strong> any province (no army selected) to inspect it, recruit a unit, and build.</li>
          <li><strong>Pan</strong> by dragging the map. <strong>Zoom</strong> with the mouse wheel or the +/− buttons.</li>
          <li><strong>Keys:</strong> <kbd>1</kbd> Orders · <kbd>2</kbd> Army · <kbd>3</kbd> Diplomacy · <kbd>?</kbd> or <kbd>H</kbd> Manual · <kbd>Esc</kbd> cancel selection or close a window.</li>
        </ul>
      </section>
    </div>
  );
}

function UnitsHelp() {
  return (
    <div className="help-grid">
      <section className="help-card help-card-wide">
        <h3><Swords size={17} /> The counter cycle</h3>
        <div className="help-counter-cycle">
          <div className="help-cycle-step">
            <span className="help-cycle-role">Infantry</span>
            <span>beats</span>
            <span className="help-cycle-role">Cavalry</span>
            <em>+{ADV}%</em>
          </div>
          <div className="help-cycle-step">
            <span className="help-cycle-role">Cavalry</span>
            <span>beats</span>
            <span className="help-cycle-role">Ranged</span>
            <em>+{ADV}%</em>
          </div>
          <div className="help-cycle-step">
            <span className="help-cycle-role">Ranged</span>
            <span>beats</span>
            <span className="help-cycle-role">Infantry</span>
            <em>+{ADV}%</em>
          </div>
        </div>
        <p>
          A unit role deals <strong>×{COUNTER_ADVANTAGE.toFixed(2)}</strong> power against the role it counters
          and only <strong>×{COUNTER_DISADVANTAGE.toFixed(2)}</strong> against the role that counters it. Against
          a mixed enemy, the multipliers are weighted by the enemy&apos;s composition, so mixtures average out.
        </p>
        <ul className="help-bullets">
          <li><strong>Garrisons and neutral militia count as Infantry.</strong> Ranged units are therefore excellent at cracking static defenses, while Cavalry is poor against them.</li>
          <li><strong>Every nation has its own unit in each role</strong> with different stats and costs (table below). The cycle is identical for everyone.</li>
          <li><strong>Your Military building trains your signature unit:</strong> recruiting it in a province with that building adds +{SIGNATURE_RECRUIT_BONUS} extra strength (5 instead of 4).</li>
        </ul>
      </section>

      <section className="help-card help-card-wide">
        <h3><Users size={17} /> National unit rosters</h3>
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
                  <th scope="row">
                    {nation.shortName}
                    <small>Signature: {getUnitDefinition(nation.id, nation.signatureRole).name}</small>
                  </th>
                  {UNIT_ROLES.map((role) => {
                    const unit = getUnitDefinition(nation.id, role);
                    return (
                      <td key={role} className={nation.signatureRole === role ? "is-signature" : ""}>
                        <strong>{unit.name}</strong>
                        <span>ATK {unit.attack.toFixed(2)} · DEF {unit.defense.toFixed(2)}</span>
                        <span className="help-cost">{unit.costGold} gold · {unit.costManpower} manpower</span>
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
        <h3><Swords size={17} /> How a battle works</h3>
        <div className="formula-row">
          <div className="formula-box">
            <span>Your attack power</span>
            <strong>Σ role strength × unit attack × counter multiplier</strong>
          </div>
          <span className="formula-vs">vs</span>
          <div className="formula-box">
            <span>Their defense power</span>
            <strong>Σ defender role strength × unit defense × counter × terrain/fort</strong>
          </div>
        </div>
        <p>
          Each side also rolls a luck factor between <strong>0.72 and 1.28</strong>; the higher score wins. Before
          every attack you see the win chance, unit-counter notes, and expected losses from{" "}
          {FORECAST_SAMPLES.toLocaleString("en-US")} simulated battles — a 70% chance is strong, not certain.
        </p>
        <ul className="help-bullets">
          <li><strong>If you win:</strong> the defending army is destroyed, you take the province, and your surviving units move in. Losses are shared across your roles in proportion to their strength.</li>
          <li><strong>If you lose:</strong> your army retreats with heavy losses; the defender also loses strength (but always keeps at least 1). A bloodied defender is much easier for a second army to finish.</li>
          <li><strong>Garrison:</strong> every owned province has {BASE_GARRISON} free Infantry; capitals add +{CAPITAL_GUARD_BONUS} home guard and start with a level-{CAPITAL_STARTING_FORT_LEVEL} fort.</li>
          <li><strong>Army limits:</strong> up to {MAX_ARMY_STRENGTH} strength per army. Recruiting adds +{RECRUIT_STRENGTH} of the chosen role (or +{RECRUIT_STRENGTH + SIGNATURE_RECRUIT_BONUS} signature); marching into a friendly occupied province merges armies, trimming excess above {MAX_ARMY_STRENGTH}.</li>
          <li><strong>Reinforcement:</strong> armies in your own provinces refill +1 strength per turn (+1 more with your Military building). They do not refill abroad.</li>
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
          <div>
            <span>Fort</span>
            <strong>+15% to +17% defense per level depending on nation · max {MAX_FORT_LEVEL}</strong>
          </div>
          <div>
            <span>Capital</span>
            <strong>+{CAPITAL_GUARD_BONUS} home guard · starts with Fort {CAPITAL_STARTING_FORT_LEVEL} · +{CAPITAL_PLUNDER_GOLD} gold plunder when captured</strong>
          </div>
        </div>
        <p className="help-small">
          Capturing an enemy capital from its owner awards {CAPITAL_PLUNDER_GOLD} gold plunder and 3 VP, but does not
          knock the nation out. You must take every province to eliminate a rival.
        </p>
      </section>
    </div>
  );
}

function EconomyHelp() {
  const buildingIcon: Record<BuildingCategory, typeof Coins> = { economy: Coins, military: Swords, fort: Shield };
  return (
    <div className="help-grid">
      <section className="help-card help-card-wide">
        <h3><Coins size={17} /> Your two resources</h3>
        <div className="help-two-col">
          <div>
            <h4>Treasury</h4>
            <p>
              Provinces pay taxes each turn; your unique Economy building adds +4 gold in its province; trade pacts
              add {TRADE_INCOME_BASE} gold each. Armies cost upkeep of <strong>1 gold per 4 strength</strong>{" "}
              (rounded up). Gold pays for recruiting and building.
            </p>
          </div>
          <div>
            <h4>Manpower</h4>
            <p>
              Provinces supply manpower each turn; your Military building adds more. Every recruitment order costs
              manpower as well as gold — each unit type has its own price. A rich nation with no manpower cannot
              field soldiers.
            </p>
          </div>
        </div>
      </section>

      <section className="help-card">
        <h3><Users size={17} /> Province orders</h3>
        <p>
          Each province takes <strong>one order per turn</strong>: recruit one unit role, or build. It has{" "}
          {MAX_BUILDING_SLOTS} building slots: one Economy building, one Military building, and up to {MAX_FORT_LEVEL}{" "}
          levels of Fort. A freshly captured province cannot take an order until next turn.
        </p>
        <div className="mini-table">
          <div><span>Recruit a unit</span><strong>Unit gold + manpower cost → +{RECRUIT_STRENGTH} strength of that role (+{SIGNATURE_RECRUIT_BONUS} for signature in a Military building)</strong></div>
          <div><span>Economy building</span><strong>42–46 gold → +4 gold per turn</strong></div>
          <div><span>Military building</span><strong>34–40 gold → +2–4 manpower/turn, +1 reinforcement here, signature unit +{SIGNATURE_RECRUIT_BONUS} strength</strong></div>
          <div><span>Fort</span><strong>28–32 gold → +15–17% defense per level, max {MAX_FORT_LEVEL} levels</strong></div>
        </div>
        <p className="help-small">Buildings work from the end of the current turn. Captured buildings keep their slots and become your nation&apos;s equivalents.</p>
      </section>

      <section className="help-card">
        <h3><Coins size={17} /> Unique building rosters</h3>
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
                        <span>{b.goldCost} gold</span>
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
        <h3><Shield size={17} /> Difficulty &amp; fairness</h3>
        <p>
          <strong>Cadet</strong> rivals earn 15% less income and take fewer risks; <strong>Field Marshal</strong>{" "}
          gives nobody bonuses; <strong>Grandmaster</strong> rivals earn 15% more. You always play with neutral
          rules. Rivals use the same unit stats, counter multipliers, forecasts, and building costs you do.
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
            <p>Both nations earn {TRADE_INCOME_BASE} gold every turn. War cancels it. Rivals accept when relations are not hostile and they are not planning to attack you.</p>
            <h4>Non-aggression pact</h4>
            <p>Neither side may declare war for 6 turns. A weaker nation may sign one to buy time; a stronger one only signs with friends.</p>
          </div>
          <div>
            <h4>Declaring war</h4>
            <p>You can declare war from the Diplomacy tab or simply attack an enemy province — the preview warns you first. Relations fall and trade is cancelled.</p>
            <h4>Peace &amp; truce</h4>
            <p>At war you may offer peace, and rivals may send peace envoys. An AI accepts if it is losing, stalemated, or its capital is threatened. Peace brings a two-turn truce.</p>
          </div>
        </div>
        <p className="help-small">
          Rivals will not declare war in the first two turns unless someone is running away with the game.
          Neutral Free Provinces are always fair game and never declare war.
        </p>
      </section>

      <section className="help-card">
        <h3><Users size={17} /> How smart are the rivals?</h3>
        <ul className="help-bullets">
          <li>They use the same economy, forecasts, unit stats, and rules you do on Field Marshal.</li>
          <li><strong>They read your army mix.</strong> If you mass Infantry, they recruit Ranged; if you mass Cavalry, they recruit Infantry. They also balance their own armies so they are hard to counter in one go.</li>
          <li>They pick a strategic target, mass two armies before storming forts and capitals, and pull troops back to save a threatened province.</li>
          <li>They trade, sign pacts, offer peace when a war turns sour, and cancel pacts with anyone close to winning.</li>
          <li>They never see hidden information — there is none. Every army and coin is on the map.</li>
          <li><strong>Cadet</strong> rivals earn 15% less income. <strong>Grandmaster</strong> rivals earn 15% more.</li>
        </ul>
      </section>

      <section className="help-card">
        <h3><Star size={17} /> Winning &amp; losing</h3>
        <ul className="help-bullets">
          <li><strong>Victory:</strong> be the first to control {VICTORY_VP_REQUIRED} Victory Points.</li>
          <li><strong>Defeat:</strong> a rival reaches {VICTORY_VP_REQUIRED} VP first, or you lose every province.</li>
          <li><strong>Armistice:</strong> if nobody has won after turn {MAX_TURNS}, the nation with the most VP wins.</li>
          <li><strong>Score:</strong> capitals are 3 VP, most other provinces 1–2 VP. Capturing an enemy capital from its owner adds {CAPITAL_PLUNDER_GOLD} gold plunder. The top bar shows your progress and where the leader stands.</li>
        </ul>
      </section>
    </div>
  );
}


