# Grand Doctrines

**A turn-based grand strategy game for the browser — easy to learn, quick to play, and hard to put down.**

Command one of five powers on the hand-drawn continent of Elyria. Raise a mixed army of Infantry, Cavalry, and Ranged, counter your rivals unit for unit, build your nation's unique economy, military, and fortifications, and turn a small kingdom into an empire — one clear, decisive turn at a time.

Built from scratch as a single-player web game: **React 19 + TypeScript + Vite**, a pure deterministic simulation core, and a heuristic AI that reads your army mix, counter-recruits, plans wars, masses armies, negotiates treaties, and respects the ones it signs.

---

## Quick start

```bash
npm install
npm run dev        # Vite prints the local URL (default http://127.0.0.1:5173)
```

Other scripts:

```bash
npm run build        # TypeScript check + production bundle in dist/
npm run preview      # Serve the production build
npm test             # 64 unit & scenario tests (Vitest)
npm run generate:map # Rebuild province geometry, adjacency, and terrain motifs from scripts/generate-map.mjs
```

No backend, accounts, API keys, or database are required. The campaign autosaves to `localStorage` after every order.

### Deploy to Cloudflare

The game is a fully static bundle (`dist/`), so it deploys as an assets-only Cloudflare Worker. `wrangler.jsonc` declares the Worker (`grand-doctrines`) and points its static assets at `./dist`.

**Continuous deployment with Workers Builds (recommended):**

1. Push this repository to GitHub or GitLab.
2. In the Cloudflare dashboard, open **Workers & Pages → Create → Workers → Import a repository** (or **Connect to Git**) and pick the repository.
3. Use these build settings:

   | Setting | Value |
   | --- | --- |
   | Production branch | `main` |
   | Build command | `npm run build` |
   | Deploy command | `npx wrangler deploy` *(the default)* |
   | Root directory | *(leave empty — repository root)* |

4. Save and deploy. Every push to `main` rebuilds and publishes; other branches can use preview builds (`npx wrangler preview`, the default preview command).

**Manual deploy from your machine:**

```bash
npx wrangler login  # one-time sign-in (opens the browser)
npm run deploy      # builds, then runs: wrangler deploy
```

Check the bundle and config without uploading: `npm run deploy -- --dry-run`.

Both paths publish the live `https://grand-doctrines.<your-subdomain>.workers.dev` URL. Using Cloudflare Pages instead? Pick **Pages → Connect to Git**, set the build command to `npm run build` and the output directory to `dist`, and leave `wrangler.jsonc` unused.

---

## How to play

**Goal:** be the first nation to control **28 of the world's 56 Victory Points**. If you lose every province, you are out. If nobody has won by the end of turn 45, the nation with the most Victory Points wins the armistice.

### A turn in three beats

1. **Give orders**
   - Each army can march or attack **once per turn**, and may attack **only once per turn**.
   - Select an army token, then click a dashed neighbouring province on the map. Attacks open a **battle preview** with win chance, unit matchup chips, counter notes, expected losses, and the power totals before anything is committed.
   - Each province takes **one order per turn**: recruit a unit or build a structure. Open the **Build** tab and click a province to do either; clicking a province in the Orders tab also opens its recruitment cards. Opening the Build tab switches the map into **build mode**: green provinces can still take an order, red provinces are yours but cannot act now, grey provinces are not yours, and every province shows its buildings `built / possible` (e.g. `1/3`).
2. **End the turn** — rival nations move, recruit, build, negotiate, and declare war; the World Dispatch tells you what changed.
3. **Collect and plan** — taxes, trade income, and manpower arrive; armies at home reinforce and are ready again.

### The rules on one screen

| System | Rule |
| --- | --- |
| **Victory** | First to 28 VP. Capitals are 3 VP, other provinces 1–2 VP. |
| **Defeat** | A rival reaches 28 VP, or you lose every province. |
| **Unit roles** | Every army mixes **Infantry**, **Cavalry**, and **Ranged** strength points. Each nation has its own named unit and stats in every role. |
| **Counters (RPS)** | **Infantry beats Cavalry · Cavalry beats Ranged · Ranged beats Infantry.** A countering role deals ×1.35 power, the countered role deals ×0.80; against a mixed enemy the multipliers are weighted by the enemy's composition. |
| **Garrisons & militia** | Owned provinces have a free garrison of 1 Infantry (+2 capital home guard). Neutral Free Province militia also fights as Infantry. |
| **Recruiting** | Choose a role in a province you own with no order yet: the unit's gold + manpower cost adds **+4 strength** of that role to the army stationed there (or musters a new army if the province is empty). The signature unit recruited in a province with your Military building gains **+1** extra strength. |
| **Army limits & reinforcement** | Maximum 48 strength per army. Armies in your own provinces refill +1 strength per turn (+1 more with your Military building there), spread across roles toward the army's maximum composition. |
| **Merging** | Marching into a friendly province with an army merges them (capped at 48, keeping units within maximums). |
| **Attacking** | Attack power = Σ role strength × unit attack × counter multiplier. Defense power = Σ (army + garrison) role strength × unit defense × counter multiplier × terrain/fort. Both sides roll luck (0.72–1.28) across 2,000 simulated battles. |
| **Winning a battle** | The defender is destroyed, you take the province, and your army moves in with its survivors (losses shared across roles). |
| **Losing a battle** | Your army retreats with proportional losses; the defender also loses strength but always keeps at least 1. A bloodied defender is easy pickings for a second wave. |
| **Terrain** | Plains +0%, Desert +10%, Forest +15%, Hills +25%, Mountains +40% defense. Terrain is drawn on the map with trees, hills, peaks, dunes, cacti, and grass tufts. |
| **Buildings** | Each province has 3 regular slots: one Economy, one Military, up to 2 levels of Fort. Buildings work from the end of the turn they are built. Captured provinces keep their slots and become the captor's equivalents. |
| **Special resources** | Six neutral provinces hold a **Gold Lode** (Westreach, Kingsmere, Eastwatch) or **Muster Grounds** (Greymarch, Redbasin, Saltcoast). Capture one and build its special building — **Gold Mine** (+12 gold/turn, 50 gold) or **War Camp** (+8 manpower/turn, 45 gold) — in an extra 4th slot. A resource building is **destroyed whenever the province is captured**; the resource stays so the new owner can rebuild. |
| **Build mode** | The Build tab handles both province orders (recruit or build). It colours every province green (yours, can take an order now), red (yours, cannot: already ordered, nothing left, or too poor), or grey (not yours), and shows `built / possible` buildings on each province. Normal provinces cap at 3 buildings, resource provinces at 4. The tab's overview also lists your nation's unique buildings; the Army tab focuses only on units and counters. |
| **Upkeep** | 1 gold per 4 army strength, rounded up. |
| **Capitals** | 3 VP, +2 permanent home guard, start with Fort level 1. Capturing an enemy capital from its owner awards **+15 gold plunder**. |
| **Diplomacy** | Trade pacts (+4 gold/turn for both sides), non-aggression pacts (6 turns), war, peace offers with a 2-turn truce. Attacking a nation at peace declares war automatically. |
| **Free Provinces** | Neutral provinces defend with Infantry militia, never declare war, and can be taken by anyone. |

### Controls

- **Click** an army token to select it; **click** a dashed province to preview a march or attack.
- **Click** a province (with no army selected) in the Orders tab to inspect it and recruit.
- **Each tab has its own map mode.** Orders: terrain map with march/attack targets. Build: green / red / grey provinces with `built / possible` counters (click a province to recruit or build); the overview also shows your nation's building codex. Army: provinces in their owner's colours with an Infantry / Cavalry / Ranged bar under every army (click one of your armies to command it) plus the unit roster and counters. Diplomacy: provinces tinted by your standing — You, At war, Trade, Pact, At peace, Free — with active truces listed at the top. Hover a province in Build, Army or Diplomacy mode for details.
- **Drag** to pan; **mouse wheel** or the `+ / − / reset` controls to zoom.
- **Keys:** `1` Orders · `2` Build · `3` Army · `4` Diplomacy · `?` or `H` Field Manual · `Esc` cancel preview/selection or close a window.
- The **Next Step** card always suggests the next useful action and can select the right army, open recruit orders, or open build mode for a province.
- The **Army** tab shows your roster, the counter cycle, and your nation's buildings at any time. Unit attack and defense are shown as 1–5 icon ratings instead of raw numbers.

---

## The five powers

Every nation fields three unique units (one per role) and three unique buildings (one per category). The counter cycle is identical for everyone — rosters, stats, costs, and the signature unit set the nations apart.

| Nation | Signature unit | Playstyle | Difficulty |
| --- | --- | --- | --- |
| **Valorian Crown** | Knights — heavy shock Cavalry, ATK 1.30 | Aggressive conquest | Beginner |
| **Aurelian Republic** | Bombards — siege Ranged, ATK 1.20 | Economic powerhouse | Beginner |
| **Krovian Directorate** | Halberdiers — stubborn Infantry, DEF 1.30 | Defensive fortress | Intermediate |
| **Qareshi League** | Camel Riders — swift Cavalry, ATK 1.24 | Mobile traders | Advanced |
| **Norlund Concord** | Shield Levies — cheap Infantry, cost 17 gold | People's army | Intermediate |

### Unit rosters

| Nation | Infantry *(beats Cavalry)* | Cavalry *(beats Ranged)* | Ranged *(beats Infantry)* |
| --- | --- | --- | --- |
| **Valoria** | Men-at-Arms · ATK 1.00 / DEF 1.14 · 21g, 8m | **Knights** · ATK 1.30 / DEF 0.86 · 26g, 8m | Longbowmen · ATK 1.12 / DEF 0.82 · 24g, 6m |
| **Aurelia** | Pikemen · ATK 0.92 / DEF 1.24 · 19g, 8m | Gendarmes · ATK 1.18 / DEF 0.90 · 25g, 8m | **Bombards** · ATK 1.20 / DEF 0.78 · 27g, 6m |
| **Krovia** | **Halberdiers** · ATK 0.94 / DEF 1.30 · 22g, 8m | Cataphracts · ATK 1.10 / DEF 1.00 · 27g, 8m | Mortars · ATK 1.12 / DEF 0.82 · 25g, 6m |
| **Qaresh** | Desert Spears · ATK 0.96 / DEF 1.12 · 19g, 8m | **Camel Riders** · ATK 1.24 / DEF 0.90 · 23g, 8m | Horse Archers · ATK 1.10 / DEF 0.90 · 24g, 6m |
| **Norlund** | **Shield Levies** · ATK 0.90 / DEF 1.18 · 17g, 8m | Raiders · ATK 1.16 / DEF 0.86 · 22g, 8m | Skirmishers · ATK 1.04 / DEF 0.86 · 22g, 6m |

Bold = signature unit. Recruiting it in a province with your Military building adds +1 extra strength (5 instead of 4). In game, ATK and DEF are shown as five-pip icon ratings (1–5) derived from these stats.

### Unique buildings

| Nation | Economy (+4 gold/turn) | Military (manpower, +1 reinforcement, signature +1) | Fort (defense per level, max 2) |
| --- | --- | --- | --- |
| **Valoria** | Crown Treasury · 45g | Knight's Chapter · +3 manpower · 38g | Royal Bastion · +15% · 30g |
| **Aurelia** | Golden Bourse · 42g | Bombard Foundry · +2 manpower · 40g | Star Fort · +16% · 32g |
| **Krovia** | Iron Works · 46g | Halberd School · +3 manpower · 36g | Mountain Keep · +17% · 28g |
| **Qaresh** | Caravanserai · 43g | Camel Lines · +3 manpower · 36g | Sand Citadel · +15% · 30g |
| **Norlund** | Fishery Guild · 42g | Muster Field · +4 manpower · 34g | Watchtower · +15% · 28g |

### Difficulty

- **Cadet** — rival nations earn 15% less income and take fewer risks. Recommended for a first campaign.
- **Field Marshal** — no bonuses for anyone; rivals play with the same economy, forecasts, unit stats, building costs, and rules you do.
- **Grandmaster** — rivals earn 15% more income and press every advantage.

The player always uses neutral income rules.

---

## How the AI plays

The AI is not a random mover. Every rival runs the same three-phase turn you do, only automated:

1. **Diplomacy** (`src/game/ai/diplomacy.ts`)
   - Re-evaluates its primary enemy each turn, prioritising a runaway Victory Point leader.
   - Picks a future target based on border value, relative strength, distraction, and trade ties.
   - Only declares war when it shares a border, has at least one forecast-favourable immediate attack, enough overall strength, and has preferably finished expanding into neutral land (and spares the player for the opening two turns).
   - Signs trade and non-aggression pacts with other AI nations; sends at most one offer per turn to the player.
   - Offers or accepts peace when a war turns against it, is stalemated, or its capital is threatened.
   - **Economic containment:** nations cancel their trade pacts with a runaway leader and stop offering it new pacts.
2. **Province orders** (`src/game/ai/economy.ts`, `units.ts`)
   - Greedily allocates each province's single order: emergency recruitment in threatened provinces, unique Economy and Military buildings for long-term income, manpower, and reinforcement, high-yield resource buildings (Gold Mine / War Camp) on captured resource provinces, and Forts on borders and capitals.
   - Special-resource provinces are valued more highly as targets in `evaluate.ts`, and a destroyed resource building is rebuilt after recapture.
   - **Counter-building:** `chooseAiRecruitRole()` estimates the enemy mix from bordering armies and neutral militia (real wars weigh far more than potential threats), blends it with a balanced baseline, then recruits the role that counters it best — also weighing stats, cost, army diversity, and Military-building synergy. Mass Infantry next to an AI and it will answer with Ranged; mass Cavalry and it answers with Infantry.
   - Desired army strength scales with provinces, war objectives, and treasury surplus, so it converts idle gold into soldiers instead of hoarding.
3. **Military** (`src/game/ai/military.ts`, `evaluate.ts`)
   - Attacks only when the Monte-Carlo forecast clears a personality-adjusted threshold.
   - **Two-wave assaults:** when two or more armies can hit the same strong target (a fortified border province, capital, or last stand), it accepts a bloodier first wave because the second wave exploits the damage. This is how capitals fall without suicidal single attacks.
   - Reinforces the most critical threatened province (capitals first) and never vacates a province that would fall without its army.
   - Marches along BFS distance fields through its own territory to the front, merging stacks when it does not waste strength.

Each nation has its own personality (aggression, caution, economic focus, diplomacy), and difficulty adjusts AI income and aggression.

---

## Architecture

```
GrandDoctrines/
├── scripts/generate-map.mjs     # Voronoi provinces inset into spaced tiles; bakes geometry, adjacency, resources, terrain motifs
├── src/
│   ├── game/                    # Pure TypeScript simulation — no React, no DOM
│   │   ├── types.ts             # Serializable domain types (GameState is plain JSON)
│   │   ├── constants.ts         # Balance constants, terrain/difficulty tables, save version
│   │   ├── data/
│   │   │   ├── nations.ts       # Nations, signature roles, AI personalities
│   │   │   ├── units.ts         # Unit roles, counter matrix, national rosters, 1–5 ratings, composition & power helpers
│   │   │   ├── buildings.ts     # National buildings per category, fort defense per level, RESOURCE_INFO (Gold Mine / War Camp)
│   │   │   ├── world.ts         # Typed accessors over the baked map
│   │   │   └── map.generated.json
│   │   ├── engine/
│   │   │   ├── setup.ts         # createGame()
│   │   │   ├── turn.ts          # dispatch(), end-of-round orchestration, reports
│   │   │   ├── actions.ts       # Move, attack, recruit (by role), build (category or resource), capture destroys resource buildings
│   │   │   ├── combat.ts        # Composition-aware single-clash battle model + seeded Monte-Carlo forecast
│   │   │   ├── diplomacy.ts     # War, peace, trade, NAP, offers, AI acceptance logic
│   │   │   ├── economy.ts       # Income tick, role-aware reinforcement, order reset
│   │   │   ├── selectors.ts     # Read-only projections, income, build-mode status (green/red/grey, placed/max)
│   │   │   ├── events.ts        # World log
│   │   │   └── rng.ts           # Deterministic Mulberry32
│   │   ├── ai/
│   │   │   ├── index.ts         # runAiTurn() orchestration
│   │   │   ├── diplomacy.ts     # Peace, pacts, war readiness, target selection
│   │   │   ├── economy.ts       # Province order allocation (recruit / economy / military / resource / fort)
│   │   │   ├── units.ts         # Counter-aware role choice from nearby enemy compositions
│   │   │   ├── military.ts      # Attacks, defense, front movement, merging
│   │   │   └── evaluate.ts      # Shared forecasting, thresholds, threat calculations
│   │   └── advisor.ts           # "Next Step" guidance and end-turn warnings
│   ├── store/gameStore.ts       # Zustand store: screens, selection, modals, toasts, autosave
│   ├── ui/
│   │   ├── components/          # Crest, Modal, Toasts, decorative HeroMap
│   │   ├── screens/             # MainMenu, SetupScreen, GameScreen
│   │   ├── game/                # TopBar, WorldMap (orders / build / army / diplomacy modes), TerrainGlyph, RoleIcon, RatingPips, ResourceTag, RecruitList, CoachCard, SidePanel, Orders/Build/Army/Diplomacy tabs
│   │   └── modals/              # Intro, EndTurn, Dispatch, Help, Menu, Chronicle, End
│   └── styles/                  # Design tokens + screen/panel/modal styles
└── tests/                       # Vitest: engine rules, combat, AI behaviour
```

### Design principles

- **One source of truth, pure transitions.** `dispatch(state, action)` clones the state, applies a rule, and returns a new state plus an optional message. The same functions power the UI, the AI, and the tests. `GameState` contains only JSON-serialisable data and a single PRNG state, so a campaign is deterministic for a given seed and trivial to save.
- **Rules and AI are separate.** The AI only calls the same action functions and read-only forecast helpers as the player; on Field Marshal it has no economic or information advantage.
- **Intents are previewed before they commit.** The UI never sends an attack on hover or selection: selection → destination preview → confirm. Recruit/build cards show each unit's or building's exact costs and disable themselves with reasons when blocked.
- **UX is part of the rules.** The advisor reads the same state the engine does and points at the right army or province; the Next Step card stays out of the way of the player's home region; world changes are summarised in a post-turn dispatch instead of an unread log.
- **The map is reproducible.** `scripts/generate-map.mjs` defines seeds, terrain, resources, VP, yields, and terrain motifs for all 30 provinces, clips Voronoi cells to a coastline, then insets each province toward its centre so the tiles are separated by sea channels (adjacency still comes from the un-inset cells). It bakes SVG paths, the adjacency graph, resource fields, and decor; runtime has no geometry dependencies. On screen, province borders keep their owner's colour while the centre fades to pale parchment, engraved terrain motifs (trees, hills, peaks, dunes, cacti, grass) show terrain, and special resources carry a badge beside the name. Opening the Build tab switches the map into build mode with green / red / grey tints and `placed/possible` counters on every province.

### Battle model

Each battle is a single clash of effective power with symmetric fortune:

```
attack power  = Σ attacker role strength × unit attack  × counter multiplier vs defender mix
defense power = Σ defender role strength × unit defense × counter multiplier vs attacker mix × (1 + terrain + fort)
battle score  = effective power × luck(0.72 … 1.28)
```

Counter multiplier for a role = weighted average of ×1.35 (against the role it beats), ×0.80 (against the role that beats it), and ×1.00 (mirror), weighted by the enemy's composition. Garrisons and neutral militia count as Infantry. A winner that was only slightly stronger loses a large share of its strength; a blowout is cheaper. A repelled attacker always loses at least 1 strength and retreats; the defender loses strength proportionally across its roles but always retains at least 1. Every attack preview is the average of 2,000 simulations of this exact function, seeded by the matchup so identical battles always display identical odds.

### Save data

- Stored under `localStorage` key `grand-doctrines.save.v2`, format version 4 (`SAVE_VERSION`).
- Autosaves after every order and turn. A save made mid-dispatch remembers that the dispatch has not been read yet.
- Saves are tied to the game version; incompatible or older saves are ignored safely.

---

## Tests

```bash
npm test
```

- `tests/engine.test.ts` — setup, national rosters and buildings, 1–5 unit ratings, RPS counter multipliers, composition merging and capping, economy, unit-specific recruitment costs, signature bonuses, province orders, special resources (placement, high-yield Gold Mine / War Camp, rejection rules, destruction on capture and rebuild by the new owner), build-mode status (green/red/grey, built/max, build vs recruit action, one order per province including recruiting), the empty-province recruitment regression (new army ids never overwrite existing armies), merging, attacks and loss distribution, war declaration, capital plunder, elimination, victory/defeat, turn cycle and reinforcement across roles, diplomacy, advisor (including the `open-build` tutorial step), forecast sanity.
- `tests/combat.test.ts` — determinism, coherent outcomes, power-to-probability curve, cost of close victories, forecast calibration against Monte-Carlo, counter-role effects in forecasts, nation-specific unit stats, terrain and fort defence.
- `tests/ai.test.ts` — opening expansion and player grace period, economic investment, varied recruitment and building without any doctrine system, AI resource-building (Gold Mine on captured Gold Lode, rebuilding a destroyed War Camp after recapture), counter-building against mono-unit neighbours (both direct role choice and across AI rounds), NAP restraint, two-wave capital assault with plunder, holding on bad odds, peace judgement, difficulty income.
- The four map modes (Orders, Build, Army, Diplomacy) are driven purely by the active side-panel tab (`mode = tab` in `WorldMap.tsx`), so the map and its hover hints always match the panel on the right. The map has no legend or banner overlays — hover a province for its details.
- The UI is intentionally flat and minimal (`src/styles/minimal.css`, loaded last): 2px corners, solid fills, hairline-separated rows instead of card boxes, plain colored icons instead of icon tiles, no shadows, no film grain and no entrance animations. Copy is kept terse — the side panel shows only values and actions; explanations live in the Field Manual.

---

## Credits & assets

- **Code, rules, AI, map, and UI:** original implementation for this project.
- **Fonts:** [Fraunces](https://fonts.google.com/specimen/Fraunces), [DM Sans](https://fonts.google.com/specimen/DM+Sans), [IBM Plex Mono](https://fonts.google.com/specimen/IBM+Plex+Mono), bundled locally via `@fontsource`.
- **Icons:** [Lucide](https://lucide.dev), MIT.
- **Map generation tooling (dev only):** `d3-delaunay` for Voronoi cells, `polygon-clipping` for clipping them to the coastline.
