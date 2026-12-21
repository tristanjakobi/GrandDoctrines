import {
  ArrowRight,
  ChessKnight,
  Coins,
  Compass,
  Hammer,
  Handshake,
  Play,
  ScrollText,
  Swords,
  Target
} from "lucide-react";
import { Crest } from "../components/Crest";
import { HeroMap } from "../components/HeroMap";
import { useGameStore } from "../../store/gameStore";
import { getUnitDefinition, NATION_LIST, NATIONS, ROLE_INFO } from "../../game";

const STEPS = [
  {
    number: "01",
    icon: Target,
    title: "Command",
    body: "Pick an army, click a glowing province, and see your odds and unit matchups before you commit. No hidden math, no guesswork."
  },
  {
    number: "02",
    icon: Hammer,
    title: "Raise & build",
    body: "Each province takes one order per turn: recruit Infantry, Cavalry, or Ranged, or build your nation's unique Economy, Military, or Fort."
  },
  {
    number: "03",
    icon: Swords,
    title: "Master the counters",
    body: "Infantry beats Cavalry. Cavalry beats Ranged. Ranged beats Infantry. Every nation fields its own three units and three buildings — pick the army that fits you."
  }
];

const FEATURES = [
  { icon: Swords, label: "Turn-based", detail: "Think first, commit once" },
  { icon: ScrollText, label: "Clear odds", detail: "Win chance + unit counters on every attack" },
  { icon: Handshake, label: "Smart rivals", detail: "They counter your mix and hold grudges" },
  { icon: Compass, label: "15–25 minutes", detail: "One sitting, many paths to win" }
];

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
      : `Review final result — ${NATIONS[saveMeta.nationId].shortName}`
    : "Continue campaign";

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
          <a href="#how-it-works">How it works</a>
          <a href="#powers">The powers</a>
          <button type="button" className="nav-text-btn" onClick={openHelp}>
            Field manual
          </button>
        </nav>
        <button type="button" className="btn btn-gold btn-sm landing-nav-cta" onClick={openSetup}>
          <Play size={15} fill="currentColor" /> New campaign
        </button>
      </header>

      <main id="top">
        {/* ------------------------------------------------------------------ */}
        {/* Hero                                                               */}
        {/* ------------------------------------------------------------------ */}
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <div className="eyebrow-row">
              <span className="eyebrow">A grand strategy of steel, wits &amp; empires</span>
            </div>
            <h1 className="landing-title">
              Grand
              <br />
              <em>Doctrines</em>
            </h1>
            <p className="landing-lede">
              Command a nation in a war of steel and wits. Raise a mixed army, counter your rivals unit for
              unit, and turn your nation&apos;s unique roster into an empire — one clear, decisive turn at a time.
            </p>
            <div className="landing-actions">
              {hasSave ? (
                <>
                  <button type="button" className="btn btn-gold btn-lg" onClick={continueCampaign}>
                    <Play size={18} fill="currentColor" /> {continueLabel}
                  </button>
                  <button type="button" className="btn btn-outline-light btn-lg" onClick={openSetup}>
                    Start a new campaign
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="btn btn-gold btn-lg" onClick={openSetup}>
                    Start a new campaign <ArrowRight size={18} />
                  </button>
                  <button type="button" className="btn btn-outline-light btn-lg" onClick={openHelp}>
                    See how to play
                  </button>
                </>
              )}
            </div>
            <p className="landing-microcopy">
              No account. No download. Your campaign saves automatically in this browser.
            </p>
          </div>

          <div className="landing-hero-visual" aria-label="Preview of the world map of Elyria">
            <div className="hero-map-frame">
              <div className="hero-map-chrome">
                <span className="map-plate-label">The Continent of Elyria</span>
                <span className="map-plate-meta">30 provinces · 5 powers · 1 throne</span>
              </div>
              <HeroMap />
              <div className="map-vignette" />

              <div className="hero-float-card float-doctrine">
                <span className="float-icon is-gold">
                  <ChessKnight size={16} />
                </span>
                <div>
                  <span className="float-kicker">Knights mustered</span>
                  <strong>Knights</strong>
                  <span className="float-sub">Cavalry · beats Ranged</span>
                </div>
              </div>

              <div className="hero-float-card float-battle">
                <div className="forecast-topline">
                  <span className="float-kicker">Battle forecast</span>
                  <span className="forecast-pill is-favorable">Favorable</span>
                </div>
                <strong className="forecast-title">Attack Highcliff</strong>
                <div className="forecast-bar">
                  <span style={{ width: "78%" }} />
                </div>
                <span className="float-sub">78% victory · Your Knights beat their Ranged</span>
              </div>
            </div>
            <div className="hero-map-caption">
              <Compass size={14} /> Every campaign plays out on the same hand-drawn continent — different
              borders, pacts, and betrayals every time.
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------------ */}
        {/* Feature strip                                                      */}
        {/* ------------------------------------------------------------------ */}
        <section className="landing-features" aria-label="At a glance">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div className="feature-item" key={feature.label}>
                <span className="feature-icon">
                  <Icon size={19} />
                </span>
                <div>
                  <strong>{feature.label}</strong>
                  <span>{feature.detail}</span>
                </div>
              </div>
            );
          })}
        </section>

        {/* ------------------------------------------------------------------ */}
        {/* How it works                                                       */}
        {/* ------------------------------------------------------------------ */}
        <section className="landing-section" id="how-it-works">
          <div className="section-heading">
            <span className="eyebrow">Simple to learn. Deep enough to keep you thinking.</span>
            <h2>
              How a campaign <em>unfolds</em>
            </h2>
            <p>
              Grand Doctrines cuts the spreadsheets and keeps the decisions that matter. If you can read a map
              and remember three counters, you can command a nation.
            </p>
          </div>
          <div className="steps-grid">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <article className="step-card" key={step.number}>
                  <div className="step-card-top">
                    <span className="step-number">{step.number}</span>
                    <span className="step-icon">
                      <Icon size={22} />
                    </span>
                  </div>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </article>
              );
            })}
          </div>
          <div className="rules-ribbon">
            <div className="rule-pill">
              <span className="rule-dot is-army" /> One action per army, per turn
            </div>
            <div className="rule-pill">
              <span className="rule-dot is-province" /> One order per province, per turn
            </div>
            <div className="rule-pill">
              <span className="rule-dot is-victory" /> Control 28 of 56 Victory Points to win
            </div>
            <div className="rule-pill">
              <span className="rule-dot is-capital" /> Capturing a capital: 3 VP + 15 gold plunder
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------------ */}
        {/* Powers                                                             */}
        {/* ------------------------------------------------------------------ */}
        <section className="landing-section landing-powers" id="powers">
          <div className="section-heading">
            <span className="eyebrow">Five powers. Five armies.</span>
            <h2>
              Pick the nation whose army fits <em>how you play</em>
            </h2>
            <p>
              Each power fields its own Infantry, Cavalry, and Ranged units plus three unique buildings. The
              counter cycle applies to everyone — the rosters, stats, and costs are what make them different.
            </p>
          </div>
          <div className="powers-grid">
            {NATION_LIST.map((nation) => {
              const signatureRole = nation.signatureRole;
              const signatureUnit = getUnitDefinition(nation.id, signatureRole);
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
                    {ROLE_INFO[signatureRole].name} · {signatureUnit.name}
                  </span>
                  <p>{nation.playstyle}</p>
                  <span className="power-card-link">
                    View dossier <ArrowRight size={15} />
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* ------------------------------------------------------------------ */}
        {/* Closing CTA                                                        */}
        {/* ------------------------------------------------------------------ */}
        <section className="landing-cta">
          <div className="landing-cta-inner">
            <div>
              <span className="eyebrow">The world is watching</span>
              <h2>
                The map is drawn. <em>Which army will you raise?</em>
              </h2>
            </div>
            <div className="landing-cta-actions">
              {hasSave ? (
                <button type="button" className="btn btn-gold btn-lg" onClick={continueCampaign}>
                  <Play size={18} fill="currentColor" /> {continueLabel}
                </button>
              ) : null}
              <button
                type="button"
                className={`btn btn-lg ${hasSave ? "btn-outline-light" : "btn-gold"}`}
                onClick={openSetup}
              >
                Start a new campaign <ArrowRight size={18} />
              </button>
            </div>
            <div className="landing-cta-orbs" aria-hidden="true">
              {NATION_LIST.map((nation) => (
                <span key={nation.id} className="cta-orb" style={{ background: nation.color }}>
                  <Crest owner={nation.id} size="md" />
                </span>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <span>
          <strong>Grand Doctrines</strong> · A single-player strategy game for the browser.
        </span>
        <span className="footer-credits">
          <Coins size={14} /> No ads. No timers. No accounts.
        </span>
      </footer>
    </div>
  );
}
