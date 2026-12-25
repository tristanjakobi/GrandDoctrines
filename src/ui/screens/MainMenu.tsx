import { ArrowRight, Play } from "lucide-react";
import { Crest } from "../components/Crest";
import { HeroMap } from "../components/HeroMap";
import { useGameStore } from "../../store/gameStore";
import { getUnitDefinition, NATION_LIST, NATIONS, ROLE_INFO } from "../../game";

export function MainMenu() {
  const openSetup = useGameStore((state) => state.openSetup);
  const continueCampaign = useGameStore((state) => state.continueCampaign);
  const openHelp = useGameStore((state) => state.openHelp);
  const hasSave = useGameStore((state) => state.hasSave);
  const saveMeta = useGameStore((state) => state.saveMeta);
  const setSetupNation = useGameStore((state) => state.setSetupNation);

  const continueLabel = saveMeta
    ? saveMeta.status === "playing"
      ? `Continue — ${NATIONS[saveMeta.nationId].shortName}, Turn ${saveMeta.turn}`
      : `Review result — ${NATIONS[saveMeta.nationId].shortName}`
    : "Continue";

  const chooseNation = (nationId: (typeof NATION_LIST)[number]["id"]) => {
    setSetupNation(nationId);
    openSetup();
  };

  return (
    <div className="menu-page">
      <header className="landing-nav">
        <a className="brand-lockup" href="#top" aria-label="Grand Doctrines home">
          <span className="brand-mark">
            <Crest owner="valoria" size="sm" />
          </span>
          <span className="brand-name">
            Grand <em>Doctrines</em>
          </span>
        </a>
        <nav className="landing-nav-links" aria-label="Main">
          <button type="button" className="nav-text-btn" onClick={openHelp}>
            Field manual
          </button>
        </nav>
        <button type="button" className="btn btn-gold btn-sm landing-nav-cta" onClick={openSetup}>
          <Play size={15} fill="currentColor" /> New campaign
        </button>
      </header>

      <main id="top">
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <h1 className="landing-title">
              Grand <em>Doctrines</em>
            </h1>
            <p className="landing-lede">Raise a mixed army, counter your rivals, and build an empire.</p>
            <div className="landing-actions">
              {hasSave ? (
                <>
                  <button type="button" className="btn btn-gold btn-lg" onClick={continueCampaign}>
                    <Play size={18} fill="currentColor" /> {continueLabel}
                  </button>
                  <button type="button" className="btn btn-outline-light btn-lg" onClick={openSetup}>
                    New campaign
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="btn btn-gold btn-lg" onClick={openSetup}>
                    Start a new campaign <ArrowRight size={18} />
                  </button>
                  <button type="button" className="btn btn-outline-light btn-lg" onClick={openHelp}>
                    How to play
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="landing-hero-visual" aria-label="Map of Elyria">
            <div className="hero-map-frame">
              <HeroMap />
            </div>
          </div>
        </section>

        <section className="landing-section landing-powers" id="powers">
          <div className="section-heading">
            <h2>Powers</h2>
          </div>
          <div className="powers-grid">
            {NATION_LIST.map((nation) => {
              const signatureUnit = getUnitDefinition(nation.id, nation.signatureRole);
              return (
                <button
                  type="button"
                  key={nation.id}
                  className="power-card"
                  style={{ ["--power-color" as string]: nation.color, ["--power-light" as string]: nation.colorLight }}
                  onClick={() => chooseNation(nation.id)}
                >
                  <div className="power-card-top">
                    <Crest owner={nation.id} size="lg" />
                    <span className={`difficulty-badge difficulty-${nation.difficulty.toLowerCase()}`}>
                      {nation.difficulty}
                    </span>
                  </div>
                  <h3>{nation.name}</h3>
                  <span className="power-doctrine">
                    {ROLE_INFO[nation.signatureRole].name} · {signatureUnit.name}
                  </span>
                  <p>{nation.playstyle}</p>
                </button>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <span>
          <strong>Grand Doctrines</strong>
        </span>
      </footer>
    </div>
  );
}
