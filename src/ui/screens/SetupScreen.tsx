import { ArrowLeft, ArrowRight, BookOpen, Check, Coins, Crown, Play, Shield, Swords, Users } from "lucide-react";
import { Crest } from "../components/Crest";
import { HeroMap } from "../components/HeroMap";
import { RoleIcon } from "../game/RoleIcon";
import { useGameStore } from "../../store/gameStore";
import {
  BUILDING_CATEGORIES,
  BUILDING_CATEGORY_INFO,
  DIFFICULTY_INFO,
  getBuildingDefinition,
  getNationUnits,
  getUnitDefinition,
  NATION_LIST,
  NATIONS,
  ROLE_INFO,
  UNIT_ROLES,
  type BuildingCategory,
  type DifficultyId
} from "../../game";

const DIFFICULTY_ICONS: Record<DifficultyId, typeof Shield> = {
  cadet: Shield,
  "field-marshal": Swords,
  grandmaster: Crown
};

const DIFFICULTY_ORDER: DifficultyId[] = ["cadet", "field-marshal", "grandmaster"];

const BUILDING_ICON: Record<BuildingCategory, typeof Coins> = {
  economy: Coins,
  military: Swords,
  fort: Shield
};

export function SetupScreen() {
  const setup = useGameStore((state) => state.setup);
  const setSetupNation = useGameStore((state) => state.setSetupNation);
  const setSetupDifficulty = useGameStore((state) => state.setSetupDifficulty);
  const setSetupTutorial = useGameStore((state) => state.setSetupTutorial);
  const beginCampaign = useGameStore((state) => state.beginCampaign);
  const backToMenu = useGameStore((state) => state.backToMenu);
  const openHelp = useGameStore((state) => state.openHelp);
  const hasSave = useGameStore((state) => state.hasSave);
  const saveMeta = useGameStore((state) => state.saveMeta);

  const nation = NATIONS[setup.nationId];
  const roster = getNationUnits(nation.id);
  const signatureUnit = getUnitDefinition(nation.id, nation.signatureRole);
  const signatureBuilding = getBuildingDefinition(nation.id, "military");

  return (
    <div className="setup-page">
      <header className="setup-topbar">
        <button type="button" className="btn btn-ghost-light btn-sm" onClick={backToMenu}>
          <ArrowLeft size={16} /> Main menu
        </button>
        <div className="brand-lockup brand-lockup-center">
          <span className="brand-mark">
            <Crest owner={setup.nationId} size="sm" />
          </span>
          <span className="brand-name">
            Grand <em>Doctrines</em>
          </span>
        </div>
        <button type="button" className="btn btn-ghost-light btn-sm" onClick={openHelp}>
          <BookOpen size={15} /> Field manual
        </button>
      </header>

      <main className="setup-main">
        <div className="setup-heading">
          <span className="eyebrow">New campaign</span>
          <h1>
            Choose your <em>nation</em>
          </h1>
          <p>
            Every power fields its own Infantry, Cavalry, and Ranged units plus three unique buildings. The
            counter cycle — Infantry beats Cavalry, Cavalry beats Ranged, Ranged beats Infantry — applies to
            everyone. Pick the roster that sounds like fun; you can learn the details as you go.
          </p>
        </div>

        <div className="setup-grid">
          <div className="setup-left">
            {/* Step 1 ------------------------------------------------------- */}
            <section className="setup-block" aria-labelledby="setup-step-nation">
              <h2 className="setup-block-title" id="setup-step-nation">
                <span className="step-badge">1</span> Choose your nation
              </h2>
              <div className="nation-options" role="radiogroup" aria-label="Playable nations">
                {NATION_LIST.map((option) => {
                  const selected = option.id === setup.nationId;
                  const optionSignature = getUnitDefinition(option.id, option.signatureRole);
                  return (
                    <button
                      type="button"
                      key={option.id}
                      role="radio"
                      aria-checked={selected}
                      className={`nation-option ${selected ? "is-selected" : ""}`}
                      style={{ ["--option-color" as string]: option.color }}
                      onClick={() => setSetupNation(option.id)}
                    >
                      <Crest owner={option.id} size="lg" />
                      <span className="nation-option-body">
                        <span className="nation-option-head">
                          <strong>{option.name}</strong>
                          <span className={`difficulty-badge difficulty-${option.difficulty.toLowerCase()}`}>
                            {option.difficulty}
                          </span>
                        </span>
                        <span className="nation-option-doctrine">
                          <Swords size={13} /> Signature: {optionSignature.name} ({ROLE_INFO[option.signatureRole].name}) — {option.playstyle}
                        </span>
                      </span>
                      <span className="nation-option-check" aria-hidden="true">
                        {selected ? <Check size={16} strokeWidth={3} /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Step 2 ------------------------------------------------------- */}
            <section className="setup-block" aria-labelledby="setup-step-difficulty">
              <h2 className="setup-block-title" id="setup-step-difficulty">
                <span className="step-badge">2</span> Choose your challenge
              </h2>
              <div className="difficulty-options" role="radiogroup" aria-label="Difficulty">
                {DIFFICULTY_ORDER.map((difficultyId) => {
                  const info = DIFFICULTY_INFO[difficultyId];
                  const Icon = DIFFICULTY_ICONS[difficultyId];
                  const selected = setup.difficulty === difficultyId;
                  return (
                    <button
                      type="button"
                      key={difficultyId}
                      role="radio"
                      aria-checked={selected}
                      className={`difficulty-option ${selected ? "is-selected" : ""}`}
                      onClick={() => setSetupDifficulty(difficultyId)}
                    >
                      <span className="difficulty-icon">
                        <Icon size={19} />
                      </span>
                      <span className="difficulty-option-body">
                        <span className="difficulty-option-head">
                          <strong>{info.name}</strong>
                          <span>{info.label}</span>
                          {difficultyId === "cadet" ? <em className="recommended-tag">Recommended for new commanders</em> : null}
                        </span>
                        <span className="difficulty-option-blurb">{info.blurb}</span>
                      </span>
                      <span className="nation-option-check" aria-hidden="true">
                        {selected ? <Check size={16} strokeWidth={3} /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Step 3 ------------------------------------------------------- */}
            <section className="setup-block" aria-labelledby="setup-step-guide">
              <h2 className="setup-block-title" id="setup-step-guide">
                <span className="step-badge">3</span> Your first campaign
              </h2>
              <label className={`guide-toggle-card ${setup.tutorial ? "is-on" : ""}`}>
                <input
                  type="checkbox"
                  checked={setup.tutorial}
                  onChange={(event) => setSetupTutorial(event.target.checked)}
                />
                <span className="toggle-track" aria-hidden="true">
                  <span className="toggle-thumb" />
                </span>
                <span className="guide-toggle-body">
                  <strong>Guided first campaign</strong>
                  <span>
                    A &ldquo;Next Step&rdquo; card walks you through your first moves: ordering armies, recruiting
                    a unit, building, and ending your first turn. Recommended if this is your first campaign.
                  </span>
                </span>
              </label>
            </section>
          </div>

          {/* Dossier -------------------------------------------------------- */}
          <aside className="dossier-card" aria-label={`${nation.name} dossier`}>
            <div
              className="dossier-banner"
              style={{
                background: `linear-gradient(135deg, ${nation.colorDark} 0%, ${nation.color} 65%, ${nation.colorLight} 130%)`
              }}
            >
              <div className="dossier-banner-crest">
                <Crest owner={nation.id} size="xl" />
              </div>
              <div className="dossier-banner-text">
                <span className="dossier-kicker">Nation dossier</span>
                <h2>{nation.name}</h2>
                <span className="dossier-leader">Led by {nation.leader}</span>
              </div>
              <span className={`difficulty-badge dossier-difficulty difficulty-${nation.difficulty.toLowerCase()}`}>
                {nation.difficulty}
              </span>
            </div>

            <div className="dossier-body">
              <p className="dossier-blurb">{nation.setupBlurb}</p>

              <div className="dossier-map">
                <HeroMap highlightNation={nation.id} showNationNames={true} />
                <span className="dossier-map-caption">Starting territory highlighted in gold</span>
              </div>

              <div className="dossier-playstyle">
                <span className="dossier-label">How it plays</span>
                <p>{nation.playstyle}</p>
              </div>

              <div className="dossier-doctrine">
                <div className="dossier-doctrine-head">
                  <div>
                    <span className="dossier-label">Army roster</span>
                    <h3>{signatureUnit.name} lead the way</h3>
                  </div>
                  <span className="doctrine-seal">
                    <Swords size={16} />
                  </span>
                </div>
                <p className="dossier-doctrine-summary">
                  One unique unit in every role. <strong>{signatureUnit.name}</strong> are your signature unit:
                  build the {signatureBuilding.name} to recruit them with +1 extra strength.
                </p>

                <div className="dossier-base-bonus">
                  <span className="dossier-label">Counter cycle for every nation</span>
                  <div className="effect-chips">
                    <span className="effect-chip is-base">Infantry beats Cavalry</span>
                    <span className="effect-chip is-base">Cavalry beats Ranged</span>
                    <span className="effect-chip is-base">Ranged beats Infantry</span>
                  </div>
                </div>

                <ul className="roster-preview-list">
                  {UNIT_ROLES.map((role) => {
                    const unit = roster[role];
                    const info = ROLE_INFO[role];
                    const isSignature = nation.signatureRole === role;
                    return (
                      <li
                        key={role}
                        className={`roster-preview-item ${isSignature ? "is-signature" : ""}`}
                        style={{ ["--role-color" as string]: info.color, ["--role-soft" as string]: info.soft }}
                      >
                        <span className="roster-role-badge"><RoleIcon role={role} size={16} /></span>
                        <div className="roster-unit-main">
                          <strong>
                            {unit.name}
                            {isSignature ? <em className="roster-signature-tag">Signature</em> : null}
                          </strong>
                          <span>{info.shortRule} · {unit.blurb}</span>
                        </div>
                        <div className="roster-unit-stats">
                          <span className="roster-stat">ATK {unit.attack.toFixed(2)}</span>
                          <span className="roster-stat">DEF {unit.defense.toFixed(2)}</span>
                          <span className="roster-cost"><Coins size={11} /> {unit.costGold}</span>
                          <span className="roster-cost"><Users size={11} /> {unit.costManpower}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <span className="dossier-label dossier-label-spaced">Unique buildings</span>
                <ul className="roster-building-list">
                  {BUILDING_CATEGORIES.map((category) => {
                    const b = getBuildingDefinition(nation.id, category);
                    const Icon = BUILDING_ICON[category];
                    return (
                      <li key={category} className="roster-building-item">
                        <span className={`roster-role-badge is-category cat-${category}`}><Icon size={15} /></span>
                        <div className="roster-unit-main">
                          <strong>{b.name} <em className="roster-building-cat">{BUILDING_CATEGORY_INFO[category].name}</em></strong>
                          <span>{b.effectLabels.join(" · ")}</span>
                        </div>
                        <span className="roster-cost"><Coins size={11} /> {b.goldCost}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="dossier-cta">
                {hasSave && saveMeta ? (
                  <p className="dossier-save-note">
                    Starting a new campaign will replace your saved {NATIONS[saveMeta.nationId].shortName}{" "}
                    campaign from Turn {saveMeta.turn}.
                  </p>
                ) : null}
                <button type="button" className="btn btn-gold btn-lg btn-block" onClick={beginCampaign}>
                  <Play size={18} fill="currentColor" /> Begin campaign as {nation.shortName}
                  <ArrowRight size={18} />
                </button>
                <p className="dossier-cta-note">
                  {DIFFICULTY_INFO[setup.difficulty].name} · {setup.tutorial ? "Guided" : "Unassisted"} · Autosaves after every order
                </p>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
