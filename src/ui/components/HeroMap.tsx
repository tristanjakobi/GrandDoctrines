import {
  NATION_IDS,
  NATIONS,
  PROVINCE_LIST,
  WORLD,
  nationColor,
  nationColorLight,
  type NationId,
  type ProvinceDefinition,
  type TerrainId
} from "../../game";
import { TerrainGlyph } from "../game/TerrainGlyph";

const PROVINCE_CREAM = "#fff7e8";

const TERRAIN_TINT: Record<TerrainId, string> = {
  plains: "#f0dfa9",
  forest: "#3f6b4a",
  hills: "#a47f56",
  mountain: "#8f949b",
  desert: "#e4b25a"
};

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
}

function mixHex(a: string, b: string, weight: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const r = Math.round(ar + (br - ar) * weight);
  const g = Math.round(ag + (bg - ag) * weight);
  const bl = Math.round(ab + (bb - ab) * weight);
  return `#${[r, g, bl].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("")}`;
}

/** Edge colour of a province: owner colour, slightly tinted by terrain (same recipe as the game map). */
function heroEdgeColor(province: ProvinceDefinition): string {
  const base = province.owner === "neutral" ? "#c8b890" : nationColor(province.owner);
  const tint = TERRAIN_TINT[province.terrain];
  return mixHex(base, tint, province.owner === "neutral" ? 0.2 : 0.08);
}

function heroGradientStops(province: ProvinceDefinition): Array<{ offset: string; color: string }> {
  const edge = heroEdgeColor(province);
  return [
    { offset: "0%", color: mixHex(edge, PROVINCE_CREAM, 0.72) },
    { offset: "34%", color: mixHex(edge, PROVINCE_CREAM, 0.5) },
    { offset: "68%", color: mixHex(edge, PROVINCE_CREAM, 0.18) },
    { offset: "100%", color: edge }
  ];
}

const NATION_LABEL_POSITIONS: Record<NationId, [number, number]> = (() => {
  const result = {} as Record<NationId, [number, number]>;
  for (const nationId of NATION_IDS) {
    const provinces = PROVINCE_LIST.filter((province) => province.owner === nationId);
    const x = provinces.reduce((sum, province) => sum + province.label[0], 0) / provinces.length;
    const y = provinces.reduce((sum, province) => sum + province.label[1], 0) / provinces.length;
    result[nationId] = [Math.round(x), Math.round(y)];
  }
  return result;
})();

interface HeroMapProps {
  highlightNation?: NationId;
  showProvinceNames?: boolean;
  showNationNames?: boolean;
  className?: string;
}

/** Decorative, non-interactive map used on the menu and setup screens. */
export function HeroMap({
  highlightNation,
  showProvinceNames = false,
  showNationNames = true,
  className = ""
}: HeroMapProps) {
  const highlighted = highlightNation !== undefined;

  return (
    <svg
      className={`hero-map-svg ${className}`}
      viewBox={`0 0 ${WORLD.width} ${WORLD.height}`}
      role="img"
      aria-label="Political map of Elyria"
    >
      <defs>
        <radialGradient id="hero-sea" cx="48%" cy="42%" r="78%">
          <stop offset="0%" stopColor="#28505f" />
          <stop offset="55%" stopColor="#17333f" />
          <stop offset="100%" stopColor="#0d1f28" />
        </radialGradient>
        <linearGradient id="hero-land-sheen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff8e6" stopOpacity="0.22" />
          <stop offset="55%" stopColor="#fff8e6" stopOpacity="0.02" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.2" />
        </linearGradient>
        <filter id="hero-coast-shadow" x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#040c11" floodOpacity="0.55" />
        </filter>
        <pattern id="hero-graticule" width="120" height="95" patternUnits="userSpaceOnUse">
          <path d="M120 0H0V95" fill="none" stroke="rgba(231,214,179,0.07)" strokeWidth="1" />
        </pattern>
        {PROVINCE_LIST.map((province) => (
          <radialGradient key={`hero-grad-${province.id}`} id={`hero-prov-grad-${province.id}`} cx="50%" cy="50%" r="58%">
            {heroGradientStops(province).map((stop) => (
              <stop key={stop.offset} offset={stop.offset} stopColor={stop.color} />
            ))}
          </radialGradient>
        ))}
        {PROVINCE_LIST.map((province) => (
          <clipPath key={`hero-clip-${province.id}`} id={`hero-prov-clip-${province.id}`}>
            <path d={province.path} />
          </clipPath>
        ))}
      </defs>

      <rect width={WORLD.width} height={WORLD.height} fill="url(#hero-sea)" />
      <rect width={WORLD.width} height={WORLD.height} fill="url(#hero-graticule)" />

      {/* Soft sea rings around the coast for an engraved-atlas feel */}
      <path d={WORLD.coastPath} fill="none" stroke="rgba(157, 202, 205, 0.12)" strokeWidth="26" strokeLinejoin="round" />
      <path d={WORLD.coastPath} fill="none" stroke="rgba(157, 202, 205, 0.1)" strokeWidth="12" strokeLinejoin="round" />

      {/* Faint shelf of the old continent; the province tiles float on the sea with channels between them */}
      <path d={WORLD.coastPath} fill="rgba(120, 172, 178, 0.08)" />
      <g filter="url(#hero-coast-shadow)">
        {WORLD.islands.map((island, index) => (
          <path key={index} d={island} fill="#cdbc98" stroke="#0b1920" strokeWidth="2" strokeLinejoin="round" />
        ))}
      </g>

      <g filter="url(#hero-coast-shadow)">
        {PROVINCE_LIST.map((province) => {
          const isFocus = highlightNation === province.owner;
          return (
            <g key={province.id} opacity={highlighted ? (isFocus ? 1 : 0.22) : 1}>
              <path
                d={province.path}
                fill={`url(#hero-prov-grad-${province.id})`}
                stroke={highlighted && isFocus ? "#fff5dd" : "#12222b"}
                strokeWidth={highlighted && isFocus ? 3.2 : 1.8}
                strokeLinejoin="round"
              />
              <g clipPath={`url(#hero-prov-clip-${province.id})`}>
                {province.terrainDecor.map((item, index) => (
                  <TerrainGlyph
                    key={`${province.id}-motif-${index}`}
                    kind={item.kind}
                    x={item.x}
                    y={item.y}
                    scale={item.scale}
                    rotation={item.rotation}
                    flip={item.flip}
                  />
                ))}
              </g>
              <path
                d={province.path}
                fill="none"
                stroke={highlighted && isFocus ? "#fff5dd" : "#12222b"}
                strokeWidth={highlighted && isFocus ? 3.2 : 1.8}
                strokeLinejoin="round"
                pointerEvents="none"
              />
            </g>
          );
        })}
      </g>

      {/* Capitals: shown only on a highlighted dossier map so the decorative map stays uncluttered. */}
      {PROVINCE_LIST.filter(
        (province) => province.capitalOf !== null && highlighted && province.owner === highlightNation
      ).map((province) => {
        return (
          <g key={province.id}>
            <circle cx={province.label[0]} cy={province.label[1]} r="24" fill="#0e1e26" fillOpacity="0.35" />
            <path
              d={starPath(province.label[0], province.label[1] - 1, 15, 6.5, 5)}
              fill="#f6e4ba"
              stroke="#0e1e26"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </g>
        );
      })}

      {showProvinceNames
        ? PROVINCE_LIST.map((province) => {
            const dim = highlighted && province.owner !== highlightNation;
            return (
              <text
                key={province.id}
                x={province.label[0]}
                y={province.label[1] + 36}
                textAnchor="middle"
                className="hero-map-province-label"
                opacity={dim ? 0.28 : 0.95}
              >
                {province.name}
              </text>
            );
          })
        : null}

      {showNationNames
        ? NATION_IDS.filter((nationId) => !highlighted || highlightNation === nationId).map((nationId) => {
            const nation = NATIONS[nationId];
            const [x, y] = NATION_LABEL_POSITIONS[nationId];
            const single = highlighted && highlightNation === nationId;
            return (
              <g key={nationId}>
                <text
                  x={x}
                  y={y - (single ? 54 : 34)}
                  textAnchor="middle"
                  className={`hero-map-nation-label ${single ? "is-single" : ""}`}
                  style={{ fill: nationColorLight(nationId) }}
                >
                  {nation.shortName.toUpperCase()}
                </text>
              </g>
            );
          })
        : null}
    </svg>
  );
}

function starPath(cx: number, cy: number, outer: number, inner: number, points: number): string {
  const coords: string[] = [];
  for (let i = 0; i < points * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (Math.PI / points) * i - Math.PI / 2;
    coords.push(`${(cx + Math.cos(angle) * radius).toFixed(1)},${(cy + Math.sin(angle) * radius).toFixed(1)}`);
  }
  return `M${coords.join("L")}Z`;
}
