import { Crosshair, Hammer, Handshake, Minus, Plus, RotateCcw, Swords } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  attackBlockReason,
  armyAt,
  armyMaxStrength,
  armyStrength,
  forecastAttack,
  getRelation,
  hasActiveNap,
  hasActiveTruce,
  NATIONS,
  NEUTRAL_COLOR,
  NEUTRAL_COLOR_DARK,
  PROVINCE_LIST,
  provinceBuildStatus,
  provinceDef,
  RESOURCE_INFO,
  ROLE_INFO,
  UNIT_ROLES,
  WORLD,
  type Army,
  type GameState,
  type NationId,
  type ProvinceDefinition,
  type TerrainId,
  type UnitCounts
} from "../../game";
import { useGameStore } from "../../store/gameStore";
import { TerrainGlyph } from "./TerrainGlyph";

const PROVINCE_CREAM = "#fff7e8";

const TERRAIN_TINT: Record<TerrainId, string> = {
  plains: "#f0dfa9",
  forest: "#3f6b4a",
  hills: "#a47f56",
  mountain: "#8f949b",
  desert: "#e4b25a"
};

const SEA_LABELS = [
  { text: "THE FROSTWATER", x: 300, y: 34, size: 19 },
  { text: "THE AMBER SEA", x: 888, y: 36, size: 19 },
  { text: "THE SUNDERED DEEP", x: 566, y: 746, size: 16 }
];

/** Each panel tab owns one map mode. */
type MapMode = "orders" | "build" | "army" | "diplomacy";

type DiploStatus = "self" | "war" | "trade" | "pact" | "peace" | "neutral";

/** Army mode composition bar colours (brighter versions of the role colours). */
const ARMY_BAR_COLORS: Record<(typeof UNIT_ROLES)[number], string> = {
  infantry: "#5b90b8",
  cavalry: "#d08a45",
  ranged: "#c86d64"
};

/** Standing of a province's owner relative to the player, used by Diplomacy map mode. */
function diplomacyStatus(game: GameState, provinceId: string, playerId: NationId): { status: DiploStatus; label: string } {
  const owner = game.provinces[provinceId].owner;
  const name = provinceDef(provinceId).name;
  if (owner === "neutral") return { status: "neutral", label: `${name} — Free Provinces` };
  if (owner === playerId) return { status: "self", label: `${name} — your realm` };
  const short = NATIONS[owner].shortName;
  const relation = getRelation(game, playerId, owner);
  if (relation.atWar) return { status: "war", label: `${name} — ${short}: at war` };
  if (relation.trade) return { status: "trade", label: `${name} — ${short}: trade pact (+4 gold/turn)` };
  if (hasActiveNap(game, playerId, owner)) {
    return { status: "pact", label: `${name} — ${short}: non-aggression pact (to turn ${relation.nonAggressionUntilTurn})` };
  }
  if (hasActiveTruce(game, playerId, owner)) {
    return { status: "pact", label: `${name} — ${short}: truce (to turn ${relation.truceUntilTurn})` };
  }
  return { status: "peace", label: `${name} — ${short}: at peace` };
}

function compositionParts(units: UnitCounts): string {
  const parts: string[] = [];
  for (const role of UNIT_ROLES) {
    if (units[role] > 0) parts.push(`${units[role]} ${ROLE_INFO[role].name}`);
  }
  return parts.length > 0 ? parts.join(" · ") : "no troops";
}

/** Hover text for Army map mode: owner, stationed army and its composition. */
function armyModeHint(game: GameState, def: ProvinceDefinition): string {
  const owner = game.provinces[def.id].owner;
  const ownerLabel = owner === "neutral" ? "Free Provinces" : NATIONS[owner].shortName;
  const army = armyAt(game, def.id);
  if (army) {
    return `${def.name} — ${ownerLabel}: ${army.name} ${armyStrength(army)} · ${compositionParts(army.units)}`;
  }
  if (owner === "neutral") {
    return `${def.name} — Free Provinces: ${game.provinces[def.id].militia} militia (Infantry)`;
  }
  return `${def.name} — ${ownerLabel}: no field army`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

function mixHex(a: string, b: string, weight: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const r = Math.round(ar + (br - ar) * weight);
  const g = Math.round(ag + (bg - ag) * weight);
  const bl = Math.round(ab + (bb - ab) * weight);
  return `#${[r, g, bl].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("")}`;
}

function starPoints(cx: number, cy: number, outer: number, inner: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${(cx + Math.cos(angle) * radius).toFixed(1)},${(cy + Math.sin(angle) * radius).toFixed(1)}`);
  }
  return pts.join(" ");
}

interface ViewState {
  x: number;
  y: number;
  k: number;
}

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  panX: number;
  panY: number;
  scaleX: number;
  scaleY: number;
  moved: boolean;
  /** Number of pointer-move updates applied since the drag began. */
  moves: number;
}

interface TargetInfo {
  kind: "move" | "merge" | "attack";
  provinceId: string;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const VIEW_TRANSITION = "transform 220ms cubic-bezier(0.22, 0.61, 0.36, 1)";

function clampView(view: ViewState): ViewState {
  const k = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, view.k));
  const minX = WORLD.width - WORLD.width * k;
  const minY = WORLD.height - WORLD.height * k;
  return {
    k,
    x: Math.max(minX, Math.min(0, view.x)),
    y: Math.max(minY, Math.min(0, view.y))
  };
}

function tokenCenter(def: ProvinceDefinition): { x: number; y: number } {
  return { x: def.label[0], y: def.label[1] + 28 };
}

/**
 * The outer rim of a province keeps the owner's colour (gently tinted by terrain), while the
 * centre fades towards warm parchment. The border therefore reads as a coloured band around a
 * pale interior where the terrain motifs and labels sit.
 */
function provinceEdgeColor(game: GameState, def: ProvinceDefinition): string {
  const owner = game.provinces[def.id].owner;
  const base = owner === "neutral" ? "#c8b890" : NATIONS[owner].color;
  const tint = TERRAIN_TINT[def.terrain];
  return mixHex(base, tint, owner === "neutral" ? 0.2 : 0.08);
}

function provinceGradientStops(game: GameState, def: ProvinceDefinition): Array<{ offset: string; color: string }> {
  const edge = provinceEdgeColor(game, def);
  return [
    { offset: "0%", color: mixHex(edge, PROVINCE_CREAM, 0.72) },
    { offset: "34%", color: mixHex(edge, PROVINCE_CREAM, 0.5) },
    { offset: "68%", color: mixHex(edge, PROVINCE_CREAM, 0.18) },
    { offset: "100%", color: edge }
  ];
}

// ---------------------------------------------------------------------------
// Static map layers
//
// The map is a large SVG (~1,400 nodes). Hovering a province or dragging the map used to
// re-render and re-rasterise all of it, including expensive SVG drop-shadow filters, which
// made phones lag. Every layer that does not change on hover/drag is now a memoised
// component, and shadows are plain offset shapes instead of filters.
// ---------------------------------------------------------------------------

/** Gradients, patterns and clip paths that never change. */
const StaticDefs = memo(function StaticDefs() {
  return (
    <>
      <radialGradient id="map-sea" cx="50%" cy="45%" r="75%">
        <stop offset="0%" stopColor="#214653" />
        <stop offset="55%" stopColor="#15323d" />
        <stop offset="100%" stopColor="#0b1b23" />
      </radialGradient>
      <pattern id="map-graticule" width="100" height="80" patternUnits="userSpaceOnUse">
        <path d="M100 0H0V80" fill="none" stroke="rgba(232,214,177,0.07)" strokeWidth="1" />
      </pattern>
      <radialGradient id="token-shine" cx="35%" cy="25%" r="80%">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.38" />
        <stop offset="45%" stopColor="#ffffff" stopOpacity="0.05" />
        <stop offset="100%" stopColor="#000000" stopOpacity="0.22" />
      </radialGradient>
      {PROVINCE_LIST.map((def) => (
        <clipPath key={`clip-${def.id}`} id={`prov-clip-${def.id}`}>
          <path d={def.path} />
        </clipPath>
      ))}
    </>
  );
});

interface GradientDef {
  id: string;
  stops: Array<{ offset: string; color: string }>;
}

/** One radial gradient per province (pale centre → owner-coloured rim). Only changes when ownership changes. */
const ProvinceGradients = memo(function ProvinceGradients({ defs }: { defs: GradientDef[] }) {
  return (
    <>
      {defs.map((def) => (
        <radialGradient key={`grad-${def.id}`} id={`prov-grad-${def.id}`} cx="50%" cy="50%" r="58%">
          {def.stops.map((stop) => (
            <stop key={stop.offset} offset={stop.offset} stopColor={stop.color} />
          ))}
        </radialGradient>
      ))}
    </>
  );
});

/** Sea, graticule, sea labels, coast rings and islands. Pure decoration. */
const MapBackdrop = memo(function MapBackdrop() {
  return (
    <>
      <rect x={-WORLD.width} y={-WORLD.height} width={WORLD.width * 3} height={WORLD.height * 3} fill="url(#map-sea)" />
      <rect
        x={-WORLD.width}
        y={-WORLD.height}
        width={WORLD.width * 3}
        height={WORLD.height * 3}
        fill="url(#map-graticule)"
      />
      {SEA_LABELS.map((label) => (
        <text
          key={label.text}
          x={label.x}
          y={label.y}
          textAnchor="middle"
          className="map-sea-label"
          style={{ fontSize: label.size }}
        >
          {label.text}
        </text>
      ))}

      {/* Engraved rings and a faint shelf marking the old continent under the province tiles */}
      <path d={WORLD.coastPath} fill="none" stroke="rgba(156, 204, 207, 0.12)" strokeWidth="24" strokeLinejoin="round" />
      <path d={WORLD.coastPath} fill="none" stroke="rgba(156, 204, 207, 0.1)" strokeWidth="10" strokeLinejoin="round" />
      <path d={WORLD.coastPath} fill="rgba(120, 172, 178, 0.08)" stroke="none" />

      {WORLD.islands.map((island, index) => (
        <g key={index}>
          <path d={island} transform="translate(0 5)" fill="#04141b" opacity={0.4} />
          <path d={island} fill="#cbb994" stroke="#0b1a21" strokeWidth="2.4" strokeLinejoin="round" />
        </g>
      ))}
    </>
  );
});

/** Soft drop shadow under every province tile, drawn as two cheap offset copies (no SVG filter). */
const ProvinceShadowLayer = memo(function ProvinceShadowLayer() {
  return (
    <g className="map-province-shadows" pointerEvents="none" aria-hidden="true">
      {PROVINCE_LIST.map((def) => (
        <path key={`shadow-soft-${def.id}`} d={def.path} transform="translate(0 9)" fill="#03121a" opacity={0.2} />
      ))}
      {PROVINCE_LIST.map((def) => (
        <path key={`shadow-${def.id}`} d={def.path} transform="translate(0 4)" fill="#03121a" opacity={0.34} />
      ))}
    </g>
  );
});

/** Terrain motifs (trees, hills, peaks, dunes, cacti, grass) clipped inside each province. Never changes. */
const TerrainLayer = memo(function TerrainLayer() {
  return (
    <g className="map-terrain" pointerEvents="none">
      {PROVINCE_LIST.map((def) => (
        <g key={`terrain-${def.id}`} clipPath={`url(#prov-clip-${def.id})`}>
          {def.terrainDecor.map((item, index) => (
            <TerrainGlyph
              key={`${def.id}-motif-${index}`}
              kind={item.kind}
              x={item.x}
              y={item.y}
              scale={item.scale}
              rotation={item.rotation}
              flip={item.flip}
            />
          ))}
        </g>
      ))}
    </g>
  );
});

function parseTargetKey(targetKey: string): Set<string> {
  return new Set(targetKey ? targetKey.split(",") : []);
}

interface ProvinceLayerProps {
  /** Owners of all provinces joined by "|" — changes only when a province changes hands. */
  ownersKey: string;
  selectedProvinceId: string | null;
  selectedArmyProvinceId: string | null;
  targetKey: string;
  pendingTargetId: string | null;
  onHover: (provinceId: string) => void;
  onClick: (provinceId: string) => void;
}

/**
 * Clickable province tiles. Only re-renders when ownership, selection or targets change — never on hover.
 * Hover is cleared by the SVG's own pointer-leave rather than per-province leave events, so sliding
 * from one province to the next never unmounts the hover hint or flickers it.
 */
const ProvinceLayer = memo(function ProvinceLayer({
  ownersKey,
  selectedProvinceId,
  selectedArmyProvinceId,
  targetKey,
  pendingTargetId,
  onHover,
  onClick
}: ProvinceLayerProps) {
  const targetIds = useMemo(() => parseTargetKey(targetKey), [targetKey]);
  const owners = ownersKey.split("|");
  return (
    <g className="map-provinces">
      {PROVINCE_LIST.map((def, index) => {
        const owner = owners[index];
        const isSelected = selectedProvinceId === def.id || selectedArmyProvinceId === def.id;
        const isTarget = targetIds.has(def.id);
        const isPending = pendingTargetId === def.id;
        return (
          <path
            key={def.id}
            d={def.path}
            fill={`url(#prov-grad-${def.id})`}
            stroke="#11232c"
            strokeWidth={1.85}
            strokeLinejoin="round"
            className={`map-province ${isSelected ? "is-selected" : ""} ${isTarget ? "is-target" : ""} ${isPending ? "is-pending" : ""}`}
            onPointerEnter={() => onHover(def.id)}
            onClick={() => onClick(def.id)}
            aria-label={`${def.name}, controlled by ${owner === "neutral" ? "the Free Provinces" : NATIONS[owner as NationId].name}`}
          />
        );
      })}
    </g>
  );
});

/** Build mode: green / red / grey status tint over every province. */
const BuildTintLayer = memo(function BuildTintLayer({
  game,
  selectedProvinceId
}: {
  game: GameState;
  selectedProvinceId: string | null;
}) {
  return (
    <g className="map-build-tints" pointerEvents="none">
      {PROVINCE_LIST.map((def) => {
        const status = provinceBuildStatus(game, def.id);
        return (
          <path
            key={`build-${def.id}`}
            d={def.path}
            className={`build-tint tone-${status.tone} ${selectedProvinceId === def.id ? "is-selected" : ""}`}
          />
        );
      })}
    </g>
  );
});

/** Army mode: political tint by owner under the tokens and composition bars. */
const ArmyTintLayer = memo(function ArmyTintLayer({ game }: { game: GameState }) {
  return (
    <g className="map-army-tints" pointerEvents="none">
      {PROVINCE_LIST.map((def) => {
        const owner = game.provinces[def.id].owner;
        return (
          <path
            key={`army-${def.id}`}
            d={def.path}
            className="army-tint"
            fill={owner === "neutral" ? "#c9b992" : NATIONS[owner].color}
            fillOpacity={0.76}
          />
        );
      })}
    </g>
  );
});

/** Diplomacy mode: tint by your standing with each province's owner. */
const DiploTintLayer = memo(function DiploTintLayer({ game, playerId }: { game: GameState; playerId: NationId }) {
  return (
    <g className="map-diplo-tints" pointerEvents="none">
      {PROVINCE_LIST.map((def) => {
        const { status } = diplomacyStatus(game, def.id, playerId);
        return <path key={`diplo-${def.id}`} d={def.path} className={`diplo-tint tone-${status}`} />;
      })}
    </g>
  );
});

interface LabelLayerProps {
  selectedProvinceId: string | null;
  selectedArmyProvinceId: string | null;
  targetKey: string;
}

/** Capital stars, resource badges and province names. Never re-renders on hover. */
const LabelLayer = memo(function LabelLayer({ selectedProvinceId, selectedArmyProvinceId, targetKey }: LabelLayerProps) {
  const targetIds = useMemo(() => parseTargetKey(targetKey), [targetKey]);
  return (
    <g pointerEvents="none">
      {PROVINCE_LIST.map((def) => {
        const isCapital = def.capitalOf !== null;
        const isSelected = selectedProvinceId === def.id || selectedArmyProvinceId === def.id;
        const isTarget = targetIds.has(def.id);
        const dimForTarget = selectedArmyProvinceId !== null && !isTarget && selectedArmyProvinceId !== def.id;
        return (
          <g key={`label-${def.id}`} opacity={dimForTarget ? 0.66 : 1}>
            {isCapital ? (
              <polygon
                points={starPoints(def.label[0], def.label[1] - 34, 9.5, 4.2)}
                fill="#f4c35d"
                stroke="#3d2a0c"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
            ) : null}
            {def.resource ? (
              <g
                className={`map-resource-badge is-${def.resource}`}
                transform={`translate(${(def.label[0] - def.name.length * 4.3 - 15.5).toFixed(1)} ${def.label[1] - 12.5})`}
              >
                <title>{`${RESOURCE_INFO[def.resource].name} — build a ${RESOURCE_INFO[def.resource].buildingName}: ${RESOURCE_INFO[def.resource].short}`}</title>
                <circle r="9.5" className="badge-bg" />
                {def.resource === "gold" ? (
                  <path d="M0 -4.8 L4.4 -0.6 L0 4.8 L-4.4 -0.6 Z" className="badge-mark" />
                ) : (
                  <g className="badge-mark">
                    <circle cx="0" cy="-2.2" r="2.5" />
                    <path d="M-4.9 4.6 C-4.9 1.4 -2.7 0.6 0 0.6 C2.7 0.6 4.9 1.4 4.9 4.6 Z" />
                  </g>
                )}
              </g>
            ) : null}
            <text
              x={def.label[0]}
              y={def.label[1] - 8}
              textAnchor="middle"
              className={`map-label ${isCapital ? "is-capital" : ""} ${isSelected ? "is-selected" : ""}`}
            >
              {def.name}
            </text>
          </g>
        );
      })}
    </g>
  );
});

/** Build mode: buildings placed / possible on every province. */
const BuildXyLayer = memo(function BuildXyLayer({ game }: { game: GameState }) {
  return (
    <g className="build-xy-layer" pointerEvents="none">
      {PROVINCE_LIST.map((def) => {
        const status = provinceBuildStatus(game, def.id);
        return (
          <g
            key={`xy-${def.id}`}
            className={`build-xy tone-${status.tone}`}
            transform={`translate(${def.label[0]} ${def.label[1] + 17})`}
          >
            <rect x={-23} y={-11} width={46} height={22} rx={11} />
            <text textAnchor="middle" y={4.3}>
              {status.placed}/{status.max}
            </text>
          </g>
        );
      })}
    </g>
  );
});

interface ArmyTokensProps {
  game: GameState;
  selectedArmyId: string | null;
  showComposition: boolean;
  onClick: (event: React.MouseEvent, armyId: string) => void;
  onHover: (provinceId: string) => void;
}

/** All field armies. Memoised so hovering a province does not re-render every token. */
const ArmyTokens = memo(function ArmyTokens({ game, selectedArmyId, showComposition, onClick, onHover }: ArmyTokensProps) {
  const armies = Object.values(game.armies);
  return (
    <g>
      {armies.map((army) => (
        <ArmyToken
          key={army.id}
          army={army}
          playerNation={game.playerNation}
          selected={army.id === selectedArmyId}
          showComposition={showComposition}
          onClick={onClick}
          onHover={onHover}
        />
      ))}
    </g>
  );
});

interface MilitiaTokensProps {
  game: GameState;
  targetKey: string;
  /** Hovered province, but only when it is a valid target (otherwise null, so hover never re-renders tokens). */
  hoveredTargetId: string | null;
  showComposition: boolean;
  onClick: (event: React.MouseEvent, provinceId: string) => void;
  onHover: (provinceId: string) => void;
}

/** Neutral militia tokens. */
const MilitiaTokens = memo(function MilitiaTokens({
  game,
  targetKey,
  hoveredTargetId,
  showComposition,
  onClick,
  onHover
}: MilitiaTokensProps) {
  const targetIds = useMemo(() => parseTargetKey(targetKey), [targetKey]);
  return (
    <>
      {PROVINCE_LIST.filter((def) => game.provinces[def.id].owner === "neutral" && game.provinces[def.id].militia > 0).map(
        (def) => {
          const center = tokenCenter(def);
          const isTarget = targetIds.has(def.id);
          const isHovered = hoveredTargetId === def.id;
          const militia = game.provinces[def.id].militia;
          return (
            <g
              key={`militia-${def.id}`}
              className={`map-token militia-token ${isTarget ? "is-target" : ""} ${isHovered ? "is-hovered" : ""}`}
              transform={`translate(${center.x} ${center.y})`}
              onClick={(event) => onClick(event, def.id)}
              onPointerEnter={() => onHover(def.id)}
            >
              <title>{`${def.name} militia · ${militia} strength${isTarget ? " · click to preview attack" : ""}`}</title>
              <circle r="19.5" cy="2.6" fill="#041015" opacity="0.42" />
              {isTarget ? (
                <circle r="20.5" fill="none" stroke={isHovered ? "#ffd0c2" : "#ff9a7c"} strokeWidth={isHovered ? 3 : 2.2} />
              ) : null}
              <circle r="21" className="token-shine" fill="url(#token-shine)" />
              <circle r="16.5" fill={NEUTRAL_COLOR} stroke={NEUTRAL_COLOR_DARK} strokeWidth="2.6" />
              <text textAnchor="middle" y="4.8" className="token-number is-militia">
                {militia}
              </text>
              {showComposition ? <ArmyCompositionBar units={{ infantry: militia, cavalry: 0, ranged: 0 }} /> : null}
            </g>
          );
        }
      )}
    </>
  );
});

export function WorldMap() {
  const game = useGameStore((state) => state.game);
  const selectedArmyId = useGameStore((state) => state.selectedArmyId);
  const selectedProvinceId = useGameStore((state) => state.selectedProvinceId);
  const pendingTargetId = useGameStore((state) => state.pendingTargetId);
  const focusRequest = useGameStore((state) => state.focusRequest);
  const tab = useGameStore((state) => state.tab);
  const handleMapProvinceClick = useGameStore((state) => state.handleMapProvinceClick);
  const handleMapArmyClick = useGameStore((state) => state.handleMapArmyClick);

  // Every panel tab switches the map into its own mode: orders, build, army or diplomacy.
  const mode: MapMode = tab;
  const buildMode = mode === "build";
  const svgRef = useRef<SVGSVGElement>(null);
  const worldRef = useRef<SVGGElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);
  const [view, setViewState] = useState<ViewState>({ x: 0, y: 0, k: 1 });
  const viewRef = useRef(view);
  const [isDragging, setIsDragging] = useState(false);
  const [hoveredProvinceId, setHoveredProvinceId] = useState<string | null>(null);

  const selectedArmy = game && selectedArmyId ? game.armies[selectedArmyId] ?? null : null;
  const playerId = game?.playerNation ?? "valoria";
  const selectedArmyProvinceId = selectedArmy?.provinceId ?? null;

  /** Updates both the ref and React state (used for zoom buttons, wheel, focus and reset). */
  const commitView = useCallback((next: ViewState) => {
    viewRef.current = next;
    setViewState(next);
  }, []);

  const targets = useMemo(() => {
    const result = new Map<string, TargetInfo>();
    if (!game || !selectedArmy || mode !== "orders") return result;
    if (selectedArmy.nationId !== playerId || selectedArmy.movesLeft <= 0) return result;
    const from = provinceDef(selectedArmy.provinceId);
    for (const neighborId of from.neighbors) {
      const owner = game.provinces[neighborId].owner;
      if (owner === playerId) {
        const occupant = armyAt(game, neighborId);
        result.set(neighborId, {
          kind: occupant && occupant.id !== selectedArmy.id ? "merge" : "move",
          provinceId: neighborId
        });
      } else {
        if (selectedArmy.attackedThisTurn) continue;
        if (attackBlockReason(game, playerId, neighborId)) continue;
        result.set(neighborId, { kind: "attack", provinceId: neighborId });
      }
    }
    return result;
  }, [game, selectedArmy, playerId, mode]);

  const targetKey = useMemo(() => [...targets.keys()].sort().join(","), [targets]);

  const ownersKey = useMemo(
    () => (game ? PROVINCE_LIST.map((def) => game.provinces[def.id].owner).join("|") : ""),
    [game]
  );

  const gradientDefs = useMemo<GradientDef[]>(() => {
    if (!game) return [];
    return PROVINCE_LIST.map((def) => ({ id: def.id, stops: provinceGradientStops(game, def) }));
    // Only ownership affects the gradients; recompute when ownersKey changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownersKey]);

  // Reset hover when the selection or map mode changes.
  useEffect(() => {
    setHoveredProvinceId(null);
  }, [selectedArmyId, pendingTargetId, selectedProvinceId, mode]);

  // Focus / center on a province when asked (for example by the Next Step card).
  useEffect(() => {
    if (!focusRequest) return;
    const def = provinceDef(focusRequest.provinceId);
    const targetZoom = Math.max(viewRef.current.k, 1.55);
    const x = WORLD.width / 2 - def.label[0] * targetZoom;
    const y = WORLD.height / 2 - def.label[1] * targetZoom;
    commitView(clampView({ x, y, k: targetZoom }));
  }, [focusRequest, commitView]);

  const applyZoomAt = useCallback(
    (nextK: number, clientX?: number, clientY?: number) => {
      const svg = svgRef.current;
      if (!svg) return;
      const current = viewRef.current;
      const k = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextK));
      if (Math.abs(k - current.k) < 0.001) return;
      let px = WORLD.width / 2;
      let py = WORLD.height / 2;
      if (clientX !== undefined && clientY !== undefined) {
        const ctm = svg.getScreenCTM();
        if (ctm) {
          const point = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
          px = point.x;
          py = point.y;
        }
      }
      const worldX = (px - current.x) / current.k;
      const worldY = (py - current.y) / current.k;
      commitView(clampView({ k, x: px - worldX * k, y: py - worldY * k }));
    },
    [commitView]
  );

  // Wheel zoom needs a non-passive native listener so the page does not scroll.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const current = viewRef.current;
      const factor = Math.exp(-event.deltaY * 0.0014);
      applyZoomAt(current.k * factor, event.clientX, event.clientY);
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [applyZoomAt]);

  // Drag-to-pan. While dragging, the map transform is written straight to the DOM (no React
  // re-render per pointer move); React state is synced once at the start and once at the end.
  useEffect(() => {
    const applyDomTransform = (next: ViewState) => {
      const world = worldRef.current;
      if (world) world.style.transform = `translate(${next.x}px, ${next.y}px) scale(${next.k})`;
    };
    const onPointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (!drag.moved) {
        if (Math.hypot(dx, dy) <= 4) return;
        drag.moved = true;
        // Freeze the CSS transition before writing transforms directly.
        if (worldRef.current) worldRef.current.style.transition = "none";
        setIsDragging(true);
      }
      const next = clampView({
        k: viewRef.current.k,
        x: drag.panX + dx / drag.scaleX,
        y: drag.panY + dy / drag.scaleY
      });
      viewRef.current = next;
      applyDomTransform(next);
      // Keep React state in sync on the first move so the re-render triggered by setIsDragging
      // renders the same transform we just wrote to the DOM.
      if (drag.moves === 0) setViewState(next);
      drag.moves += 1;
    };
    const onPointerUp = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      dragRef.current = null;
      if (drag.moved) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 40);
        setIsDragging(false);
        // Commit the final dragged position to React state (the DOM already shows it).
        setViewState(viewRef.current);
      }
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, []);

  const handlePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    const svg = svgRef.current;
    if (!svg) return;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      panX: viewRef.current.x,
      panY: viewRef.current.y,
      scaleX: ctm.a || 1,
      scaleY: ctm.d || 1,
      moved: false,
      moves: 0
    };
  };

  // Stable callbacks so memoised layers never re-render just because their parent did.
  const handleProvinceHover = useCallback((provinceId: string) => setHoveredProvinceId(provinceId), []);
  const handleProvinceClick = useCallback(
    (provinceId: string) => {
      if (suppressClickRef.current) return;
      handleMapProvinceClick(provinceId);
    },
    [handleMapProvinceClick]
  );
  const handleTokenClick = useCallback(
    (event: React.MouseEvent, armyId: string) => {
      event.stopPropagation();
      if (suppressClickRef.current) return;
      handleMapArmyClick(armyId);
    },
    [handleMapArmyClick]
  );
  const handleMilitiaClick = useCallback(
    (event: React.MouseEvent, provinceId: string) => {
      event.stopPropagation();
      if (suppressClickRef.current) return;
      handleMapProvinceClick(provinceId);
    },
    [handleMapProvinceClick]
  );
  const handleTokenHover = useCallback((provinceId: string) => setHoveredProvinceId(provinceId), []);

  const resetView = () => commitView({ x: 0, y: 0, k: 1 });

  if (!game) return null;

  const hoveredTarget = hoveredProvinceId && targets.has(hoveredProvinceId) && selectedArmy
    ? { target: targets.get(hoveredProvinceId)!, province: provinceDef(hoveredProvinceId), def: provinceDef(selectedArmy.provinceId) }
    : null;

  let hoverHint: { tone: "move" | "merge" | "attack" | "blocked"; text: string } | null = null;
  if (hoveredTarget && selectedArmy) {
    const { target, province } = hoveredTarget;
    if (target.kind === "attack") {
      const forecast = forecastAttack(game, selectedArmy, province.id);
      const pct = Math.round(forecast.winProbability * 100);
      const warNote = forecast.requiredWarWith ? ` · declares war on ${NATIONS[forecast.requiredWarWith].shortName}` : "";
      hoverHint = {
        tone: "attack",
        text: `Attack ${province.name} — ${pct}% victory · expected loss ${forecast.expectedAttackerLoss}${warNote}`
      };
    } else if (target.kind === "merge") {
      const occupant = armyAt(game, province.id);
      hoverHint = {
        tone: "merge",
        text: `Merge ${selectedArmy.name} into ${occupant?.name ?? "army"} at ${province.name}`
      };
    } else {
      hoverHint = { tone: "move", text: `March ${selectedArmy.name} to ${province.name}` };
    }
  }

  const buildHover =
    buildMode && hoveredProvinceId && game
      ? { def: provinceDef(hoveredProvinceId), status: provinceBuildStatus(game, hoveredProvinceId) }
      : null;

  // One persistent hover-hint element whose text/class changes with the hovered province.
  // Keeping it mounted (instead of adding/removing it) avoids recreating a compositor layer
  // and repainting the whole map area on every hover change.
  let hintTone: string | null = null;
  let hintText: string | null = null;
  let hintClick: string | null = null;
  if (mode === "build" && buildHover) {
    hintTone = `build-${buildHover.status.tone}`;
    hintText = `${buildHover.def.name} — ${
      buildHover.status.action === "recruit"
        ? "Can recruit"
        : buildHover.status.action === "build"
          ? "Can build"
          : buildHover.status.reason
    } (${buildHover.status.placed}/${buildHover.status.max} built)`;
    hintClick = "Click to select";
  } else if (mode === "army" && hoveredProvinceId) {
    hintTone = "army";
    hintText = armyModeHint(game, provinceDef(hoveredProvinceId));
  } else if (mode === "diplomacy" && hoveredProvinceId) {
    hintTone = "diplomacy";
    hintText = diplomacyStatus(game, hoveredProvinceId, playerId).label;
  } else if (mode === "orders" && hoverHint) {
    hintTone = hoverHint.tone;
    hintText = hoverHint.text;
    hintClick = "Click to preview";
  }

  // Only a target province counts as "hovered target" — keeps militia tokens from re-rendering on
  // every hover in modes where nothing is targeted.
  const hoveredTargetId = hoveredProvinceId && targets.has(hoveredProvinceId) ? hoveredProvinceId : null;

  const originCenter = selectedArmy ? tokenCenter(provinceDef(selectedArmy.provinceId)) : null;
  const legendOnLeft = provinceDef(NATIONS[playerId].capitalProvinceId).label[0] < WORLD.width / 2;

  return (
    <div
      className={`map-area mode-${mode} ${isDragging ? "is-dragging" : ""} ${buildMode ? "is-build-mode" : ""}`}
      data-map-mode={mode}
    >
      <div className="map-viewport">
        <svg
          ref={svgRef}
          className="world-map"
          viewBox={`0 0 ${WORLD.width} ${WORLD.height}`}
          preserveAspectRatio="xMidYMid meet"
          role="application"
          aria-label="Strategic map of Elyria. Click a province or army token to select it."
          onPointerDown={handlePointerDown}
          onPointerLeave={() => setHoveredProvinceId(null)}
        >
          <defs>
            <StaticDefs />
            <ProvinceGradients defs={gradientDefs} />
          </defs>

          <rect width={WORLD.width} height={WORLD.height} fill="url(#map-sea)" />

          <g
            ref={worldRef}
            className="map-world"
            style={{
              transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`,
              transition: isDragging ? "none" : VIEW_TRANSITION
            }}
          >
            <MapBackdrop />

            {/* Soft tile shadows, then the province tiles themselves */}
            <ProvinceShadowLayer />
            <ProvinceLayer
              ownersKey={ownersKey}
              selectedProvinceId={selectedProvinceId}
              selectedArmyProvinceId={selectedArmyProvinceId}
              targetKey={targetKey}
              pendingTargetId={pendingTargetId}
              onHover={handleProvinceHover}
              onClick={handleProvinceClick}
            />

            <TerrainLayer />

            {buildMode ? <BuildTintLayer game={game} selectedProvinceId={selectedProvinceId} /> : null}
            {mode === "army" ? <ArmyTintLayer game={game} /> : null}
            {mode === "diplomacy" ? <DiploTintLayer game={game} playerId={playerId} /> : null}

            {/* Selection and order halos (the only SVG layer that reacts to hover) */}
            <g pointerEvents="none">
              {PROVINCE_LIST.map((def) => {
                const isSelected = selectedProvinceId === def.id || selectedArmy?.provinceId === def.id;
                const target = targets.get(def.id);
                const isPending = pendingTargetId === def.id;
                const isHovered = hoveredProvinceId === def.id && Boolean(target);
                if (!isSelected && !target && !isPending) return null;
                return (
                  <g key={`halo-${def.id}`}>
                    {isSelected && !target ? (
                      <g>
                        <path
                          d={def.path}
                          fill="none"
                          stroke="#10222b"
                          strokeWidth={6.4}
                          strokeLinejoin="round"
                          opacity={0.62}
                        />
                        <path
                          d={def.path}
                          className="province-halo halo-selected"
                          fill="none"
                          stroke="#fff3d4"
                          strokeWidth={3.2}
                          strokeLinejoin="round"
                        />
                      </g>
                    ) : null}
                    {target ? (
                      <path
                        d={def.path}
                        className={`province-halo ${target.kind === "attack" ? "halo-attack" : "halo-move"} ${isHovered ? "is-hovered" : ""}`}
                        fill={
                          isHovered
                            ? target.kind === "attack"
                              ? "rgba(191, 70, 43, 0.16)"
                              : "rgba(190, 132, 32, 0.18)"
                            : "none"
                        }
                        stroke={target.kind === "attack" ? "#bf462b" : "#a66c14"}
                        strokeWidth={isHovered ? 4.8 : 3.4}
                        strokeDasharray={isHovered ? undefined : "8 5"}
                        strokeLinejoin="round"
                      />
                    ) : null}
                    {isPending ? (
                      <g>
                        <path
                          d={def.path}
                          fill="rgba(255, 243, 214, 0.16)"
                          stroke="#172a33"
                          strokeWidth={7}
                          strokeLinejoin="round"
                          opacity={0.55}
                        />
                        <path
                          d={def.path}
                          className="province-halo halo-pending"
                          fill="none"
                          stroke="#ffe0a0"
                          strokeWidth={3.4}
                          strokeLinejoin="round"
                        />
                      </g>
                    ) : null}
                  </g>
                );
              })}
            </g>

            {/* Order routes */}
            {selectedArmy && originCenter ? (
              <g pointerEvents="none">
                {[...targets.values()].map((target) => {
                  const center = tokenCenter(provinceDef(target.provinceId));
                  const hovered = hoveredProvinceId === target.provinceId;
                  return (
                    <line
                      key={`route-${target.provinceId}`}
                      x1={originCenter.x}
                      y1={originCenter.y}
                      x2={center.x}
                      y2={center.y}
                      className={`route-line route-${target.kind} ${hovered ? "is-hovered" : ""}`}
                      stroke={target.kind === "attack" ? "#bf462b" : "#9a6517"}
                      strokeWidth={hovered ? 3.6 : 2.4}
                      strokeDasharray="3 7"
                      strokeLinecap="round"
                      opacity={hovered ? 0.95 : 0.62}
                    />
                  );
                })}
              </g>
            ) : null}

            <LabelLayer
              selectedProvinceId={selectedProvinceId}
              selectedArmyProvinceId={selectedArmyProvinceId}
              targetKey={targetKey}
            />

            {buildMode ? <BuildXyLayer game={game} /> : null}

            {/* Army and militia tokens */}
            <g>
              <ArmyTokens
                game={game}
                selectedArmyId={selectedArmyId}
                showComposition={mode === "army"}
                onClick={handleTokenClick}
                onHover={handleTokenHover}
              />
              <MilitiaTokens
                game={game}
                targetKey={targetKey}
                hoveredTargetId={hoveredTargetId}
                showComposition={mode === "army"}
                onClick={handleMilitiaClick}
                onHover={handleProvinceHover}
              />
            </g>
          </g>
        </svg>
      </div>

      <div className={`map-legend-pill ${legendOnLeft ? "is-left" : ""}`} aria-hidden="true">
        {mode === "build" ? (
          <>
            <span><i className="legend-dot legend-build-green" /> Can order</span>
            <span><i className="legend-dot legend-build-red" /> Can&apos;t order</span>
            <span><i className="legend-dot legend-build-grey" /> Not yours</span>
            <span><i className="legend-xy-badge">1/3</i> Built / possible</span>
          </>
        ) : mode === "army" ? (
          <>
            <span><i className="legend-dot legend-role-infantry" /> Infantry</span>
            <span><i className="legend-dot legend-role-cavalry" /> Cavalry</span>
            <span><i className="legend-dot legend-role-ranged" /> Ranged</span>
            <span><i className="legend-dot legend-army-owner" /> Province owner</span>
          </>
        ) : mode === "diplomacy" ? (
          <>
            <span><i className="legend-dot legend-diplo-self" /> You</span>
            <span><i className="legend-dot legend-diplo-war" /> At war</span>
            <span><i className="legend-dot legend-diplo-trade" /> Trade</span>
            <span><i className="legend-dot legend-diplo-pact" /> Pact</span>
            <span><i className="legend-dot legend-diplo-peace" /> At peace</span>
            <span><i className="legend-dot legend-diplo-neutral" /> Free</span>
          </>
        ) : (
          <>
            <span><i className="legend-dot legend-move" /> March</span>
            <span><i className="legend-dot legend-attack" /> Attack</span>
            <span><i className="legend-token" /> Army strength</span>
          </>
        )}
      </div>

      {/* Persistent hover hint: always mounted, only its text and tone class change. */}
      <div
        className={`map-hover-hint ${hintTone ? `hint-${hintTone} is-visible` : "is-hidden"}`}
        role="status"
        aria-live="polite"
      >
        {hintText}
        {hintClick ? <span className="hint-click">{hintClick}</span> : null}
      </div>

      <div className="map-controls" role="group" aria-label="Map zoom">
        <button
          type="button"
          className="map-control-btn"
          aria-label="Zoom in"
          onClick={() => applyZoomAt(view.k * 1.25)}
          disabled={view.k >= MAX_ZOOM - 0.01}
        >
          <Plus size={17} />
        </button>
        <button
          type="button"
          className="map-control-btn"
          aria-label="Zoom out"
          onClick={() => applyZoomAt(view.k / 1.25)}
          disabled={view.k <= MIN_ZOOM + 0.01}
        >
          <Minus size={17} />
        </button>
        <button
          type="button"
          className="map-control-btn"
          aria-label="Reset map view"
          onClick={resetView}
          disabled={view.k <= 1.001 && Math.abs(view.x) < 0.5 && Math.abs(view.y) < 0.5}
        >
          <RotateCcw size={15} />
        </button>
      </div>

      {mode === "build" ? (
        <div className="map-order-banner is-build" role="note">
          <Hammer size={14} />
          <span>
            <strong>Build mode</strong> — click a province to recruit or build
          </span>
        </div>
      ) : mode === "army" ? (
        <div className="map-order-banner is-army" role="note">
          <Swords size={14} />
          <span>
            <strong>Army mode</strong> — bars show unit mix · click your army to command it
          </span>
        </div>
      ) : mode === "diplomacy" ? (
        <div className="map-order-banner is-diplomacy" role="note">
          <Handshake size={14} />
          <span>
            <strong>Diplomacy mode</strong> — colour shows your standing
          </span>
        </div>
      ) : selectedArmy && targets.size > 0 ? (
        <div className="map-order-banner" role="note">
          <Crosshair size={14} />
          <span>
            <strong>{selectedArmy.name}</strong> selected — choose a dashed province
          </span>
        </div>
      ) : null}
    </div>
  );
}

interface ArmyTokenProps {
  army: Army;
  playerNation: NationId;
  selected: boolean;
  /** Army map mode: draw a small Infantry / Cavalry / Ranged bar below the token. */
  showComposition?: boolean;
  onClick: (event: React.MouseEvent, armyId: string) => void;
  onHover: (provinceId: string) => void;
}

function ArmyToken({ army, playerNation, selected, showComposition = false, onClick, onHover }: ArmyTokenProps) {
  const def = provinceDef(army.provinceId);
  const center = tokenCenter(def);
  const nation = NATIONS[army.nationId];
  const isPlayer = army.nationId === playerNation;
  const exhausted = army.movesLeft <= 0;
  const totalStrength = armyStrength(army);
  const totalMaxStrength = armyMaxStrength(army);
  const strengthText = String(totalStrength);
  const strengthFontSize = strengthText.length >= 2 ? 16.5 : 19;

  return (
    <g
      className={`map-token army-token ${selected ? "is-selected" : ""} ${exhausted ? "is-exhausted" : ""} ${isPlayer ? "is-player" : "is-rival"}`}
      transform={`translate(${center.x} ${center.y})`}
      onClick={(event) => onClick(event, army.id)}
      onPointerEnter={() => onHover(army.provinceId)}
      role="button"
      aria-label={`${army.name}, ${nation.shortName}, strength ${totalStrength} of ${totalMaxStrength}`}
    >
      <title>
        {`${army.name} (${nation.shortName}) · strength ${totalStrength}/${totalMaxStrength} · ${army.movesLeft} action${army.movesLeft === 1 ? "" : "s"} left${army.attackedThisTurn ? " · already attacked" : ""}`}
      </title>
      {selected ? (
        <g>
          <circle r="27.5" fill="none" stroke="#10222b" strokeWidth={5.4} opacity={0.58} />
          <circle r="27.5" className="token-selection-ring" fill="none" stroke="#ffe7ab" strokeWidth={2.6} />
        </g>
      ) : null}
      {/* Plain offset shadow instead of an SVG drop-shadow filter (much cheaper to repaint) */}
      <circle r="19.5" cy="2.8" fill="#041015" opacity="0.45" />
      <circle r="21" className="token-shine" fill="url(#token-shine)" />
      <circle r="18.5" fill={nation.color} stroke="#0d1b22" strokeWidth="2.2" />
      <circle r="18.5" fill="none" stroke="rgba(255, 246, 226, 0.55)" strokeWidth="1.5" />
      <path
        d="M -18.5 0 A 18.5 18.5 0 0 1 18.5 0"
        fill="none"
        stroke="rgba(255,255,255,0.2)"
        strokeWidth="2"
      />
      <text textAnchor="middle" y={strengthFontSize * 0.35} className="token-number" style={{ fontSize: strengthFontSize }}>
        {strengthText}
      </text>
      {exhausted && !selected ? <circle r="5" cx="14" cy="-14" fill="#0e1c24" stroke="#f3e4c5" strokeWidth="1.6" /> : null}
      {selected && !exhausted ? (
        <g transform="translate(14 -15)">
          <circle r="7" fill="#f4d991" stroke="#0e1c24" strokeWidth="2" />
          <text textAnchor="middle" y="2.8" className="token-actions-badge" style={{ fontSize: 9 }}>
            {army.movesLeft}
          </text>
        </g>
      ) : null}
      {isPlayer && army.attackedThisTurn && !exhausted ? (
        <g transform="translate(-15 -15)">
          <circle r="6.5" fill="#0e1c24" stroke="#ffb59c" strokeWidth="1.8" />
          <path d="M -2.7 0.2 L -0.6 2.4 L 3 -2.2" fill="none" stroke="#ffb59c" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ) : null}
      {showComposition ? <ArmyCompositionBar units={army.units} /> : null}
    </g>
  );
}

/** Small stacked bar under a token showing its Infantry / Cavalry / Ranged mix (Army map mode). */
function ArmyCompositionBar({ units }: { units: UnitCounts }) {
  const total = units.infantry + units.cavalry + units.ranged;
  if (total <= 0) return null;
  const width = 38;
  const x0 = -width / 2;
  const y = 25;
  const segments = UNIT_ROLES.map((role) => ({
    role,
    share: units[role] / total,
    color: ARMY_BAR_COLORS[role]
  })).filter((segment) => segment.share > 0);
  let cursor = x0;
  return (
    <g className="army-comp-bar" aria-hidden="true">
      <rect className="bg" x={x0 - 1.8} y={y - 1.8} width={width + 3.6} height={9.6} rx={4.8} />
      {segments.map((segment) => {
        const segmentWidth = segment.share * width;
        const rect = (
          <rect
            key={segment.role}
            x={cursor + (segments.length > 1 ? 0.4 : 0)}
            y={y}
            width={Math.max(1, segmentWidth - (segments.length > 1 ? 0.8 : 0))}
            height={6}
            rx={2}
            fill={segment.color}
          />
        );
        cursor += segmentWidth;
        return rect;
      })}
    </g>
  );
}
