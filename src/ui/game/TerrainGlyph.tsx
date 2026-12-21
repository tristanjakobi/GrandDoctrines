import type { TerrainDecorKind } from "../../game";

interface TerrainGlyphProps {
  kind: TerrainDecorKind;
  x?: number;
  y?: number;
  scale?: number;
  rotation?: number;
  flip?: boolean;
}

/**
 * Hand-drawn cartographic motifs used inside provinces on the strategic map.
 * Each glyph is drawn around (0, 0) with its base near y = 5, in dark ink tones
 * so it reads like engraved detail on the pale centre of a province.
 */
export function TerrainGlyph({ kind, x = 0, y = 0, scale = 1, rotation = 0, flip = false }: TerrainGlyphProps) {
  const sx = flip ? -scale : scale;
  const transform = `translate(${x} ${y}) rotate(${rotation}) scale(${sx} ${scale})`;

  return (
    <g transform={transform} className={`terrain-glyph glyph-${kind}`} pointerEvents="none" aria-hidden="true">
      {kind === "tree" ? <TreeGlyph /> : null}
      {kind === "hill" ? <HillGlyph /> : null}
      {kind === "peak" ? <PeakGlyph /> : null}
      {kind === "dune" ? <DuneGlyph /> : null}
      {kind === "cactus" ? <CactusGlyph /> : null}
      {kind === "grass" ? <GrassGlyph /> : null}
    </g>
  );
}

function TreeGlyph() {
  return (
    <g opacity={0.7}>
      <rect x={-1.7} y={-3.4} width={3.4} height={7.6} rx={1.1} fill="#4a3525" />
      <path
        d="M0 -24 L-8.5 -11.5 L-4.5 -11.5 L-10.5 -2.5 L10.5 -2.5 L4.5 -11.5 L8.5 -11.5 Z"
        fill="#2f644c"
        stroke="#14382b"
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
      <path d="M0 -24 L-8.5 -11.5 L-4.5 -11.5 L-10.5 -2.5 L0 -2.5 Z" fill="#1a4434" opacity={0.62} />
      <path d="M0 -19 L-3.4 -11 L0 -11 Z" fill="#7fb091" opacity={0.55} />
    </g>
  );
}

function HillGlyph() {
  return (
    <g opacity={0.74}>
      <path d="M-17 5 C-12 -11, -3 -12, 2 5 Z" fill="#7a6a49" opacity={0.32} />
      <path d="M-17 5 C-12 -11, -3 -12, 2 5" fill="none" stroke="#4a402c" strokeWidth={1.9} strokeLinecap="round" />
      <path d="M-1 5 C4 -8, 12 -8, 17 5 Z" fill="#7a6a49" opacity={0.24} />
      <path d="M-1 5 C4 -8, 12 -8, 17 5" fill="none" stroke="#4a402c" strokeWidth={1.8} strokeLinecap="round" />
      <path d="M-10.5 -1 C-8 -5, -5.5 -6, -3.5 -5" fill="none" stroke="#fff3d7" strokeWidth={1.2} strokeLinecap="round" opacity={0.6} />
      <path d="M5 -1 C7 -4, 10 -4, 12 -2" fill="none" stroke="#fff3d7" strokeWidth={1.1} strokeLinecap="round" opacity={0.48} />
    </g>
  );
}

function PeakGlyph() {
  return (
    <g opacity={0.8}>
      <path d="M-18 6 L-4 -18 L4 -5 L9 -12 L19 6 Z" fill="#56616a" />
      <path d="M-4 -18 L-5.5 -6 L-1.5 -8 L1.5 -4.5 L4 -5 Z" fill="#f8f1e2" opacity={0.94} />
      <path d="M-4 -18 L19 6 L8 6 L-1 -5 Z" fill="#303b43" opacity={0.6} />
      <path
        d="M-18 6 L-4 -18 L4 -5 L9 -12 L19 6"
        fill="none"
        stroke="#1d2a32"
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <path d="M4.5 -5.5 L8.5 -1.5" fill="none" stroke="#f5eedf" strokeWidth={1.1} strokeLinecap="round" opacity={0.45} />
    </g>
  );
}

function DuneGlyph() {
  return (
    <g opacity={0.72}>
      <path d="M-19 5 C-12 -8, -4 -8, 3 5 C8 -2, 14 -2, 20 5 Z" fill="#a17a44" opacity={0.2} />
      <path
        d="M-19 5 C-12 -8, -4 -8, 3 5 C8 -2, 14 -2, 20 5"
        fill="none"
        stroke="#73512a"
        strokeWidth={2}
        strokeLinecap="round"
      />
      <path d="M-9 7.5 C-5 2.5, 0 2.5, 4 7.5" fill="none" stroke="#8a6538" strokeWidth={1.4} strokeLinecap="round" opacity={0.65} />
      <path d="M10 7.5 C13 4.5, 16 4.5, 19 7.5" fill="none" stroke="#8a6538" strokeWidth={1.2} strokeLinecap="round" opacity={0.5} />
    </g>
  );
}

function CactusGlyph() {
  return (
    <g opacity={0.76}>
      <path
        d="M0 6 L0 -10 M0 -3 L-5 -3 L-5 -7 M0 1 L5 1 L5 -4"
        fill="none"
        stroke="#35533b"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M-0.8 -8.5 L-0.8 3.5" fill="none" stroke="#7ba786" strokeWidth={0.9} strokeLinecap="round" opacity={0.62} />
    </g>
  );
}

function GrassGlyph() {
  return (
    <g opacity={0.62}>
      <path
        d="M-6 4 C-6 0 -7 -2 -9 -5 M0 4 C0 -1 0 -4 1 -8 M6 4 C6 0 7 -2 9 -5 M-2.5 4 C-2.5 1.5 -3 0 -4 -2 M3 4 C3 2 3.5 1 4.5 0"
        fill="none"
        stroke="#4f5d3a"
        strokeWidth={1.8}
        strokeLinecap="round"
      />
      <path d="M-9 6.2 H9" fill="none" stroke="#4f5d3a" strokeWidth={1} strokeLinecap="round" opacity={0.38} />
    </g>
  );
}

/** The lead motif used for compact terrain icons in panels and legends. */
export const TERRAIN_LEAD_MOTIF: Record<string, TerrainDecorKind> = {
  plains: "grass",
  forest: "tree",
  hills: "hill",
  mountain: "peak",
  desert: "dune"
};
