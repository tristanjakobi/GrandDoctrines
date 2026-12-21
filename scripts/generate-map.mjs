// Generates the baked province geometry + adjacency for the world of Elyria.
// Run with: npm run generate:map
//
// Province borders come from a Voronoi diagram of hand-placed province seeds,
// clipped to a hand-drawn coastline. The output (src/game/data/map.generated.json)
// is deterministic and checked into the repository, so the app ships with zero
// geometry dependencies at runtime.

import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Delaunay } from "d3-delaunay";
import polygonClipping from "polygon-clipping";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dirname, "../src/game/data/map.generated.json");

const WIDTH = 1200;
const HEIGHT = 760;

/** Raw coastline control points, clockwise starting at the north-west. */
const COAST_CONTROL = [
  [42, 250], [48, 190], [92, 146], [118, 96], [184, 70], [246, 86], [308, 62],
  [372, 82], [430, 58], [500, 72], [560, 44], [630, 68], [700, 55], [776, 82],
  [850, 64], [926, 96], [1002, 80], [1072, 112], [1134, 160], [1152, 226],
  [1116, 280], [1148, 346], [1120, 410], [1152, 472], [1120, 528], [1070, 556],
  [1048, 620], [986, 650], [940, 702], [864, 690], [820, 736], [744, 704],
  [690, 742], [620, 714], [560, 744], [490, 714], [424, 742], [356, 706],
  [296, 690], [246, 652], [190, 622], [160, 566], [108, 540], [76, 482],
  [60, 420], [88, 360], [56, 306]
];

/** Islands are purely decorative. */
const ISLANDS = [
  [[[1040, 678], [1086, 660], [1122, 684], [1110, 716], [1062, 722], [1028, 702]]],
  [[[34, 608], [66, 596], [88, 618], [76, 648], [44, 644]]],
  [[[1128, 66], [1160, 52], [1182, 78], [1160, 100], [1132, 92]]]
];

const SEEDS = [
  // Valoria (north-west)
  { id: "aldenmark", name: "Aldenmark", owner: "valoria", capitalOf: "valoria", terrain: "plains", vp: 3, gold: 7, manpower: 4, seed: [192, 186] },
  { id: "highcliff", name: "Highcliff", owner: "valoria", terrain: "hills", vp: 2, gold: 4, manpower: 2, seed: [302, 128] },
  { id: "westmere", name: "Westmere", owner: "valoria", terrain: "forest", vp: 1, gold: 4, manpower: 3, seed: [172, 300] },
  { id: "fairwood", name: "Fairwood", owner: "valoria", terrain: "forest", vp: 2, gold: 5, manpower: 3, seed: [302, 246] },
  // Norlund (north-centre)
  { id: "norhaven", name: "Norhaven", owner: "norlund", capitalOf: "norlund", terrain: "plains", vp: 3, gold: 6, manpower: 4, seed: [498, 122] },
  { id: "skerry", name: "Skerry", owner: "norlund", terrain: "hills", vp: 2, gold: 4, manpower: 2, seed: [612, 106] },
  { id: "ostmark", name: "Ostmark", owner: "norlund", terrain: "forest", vp: 2, gold: 5, manpower: 3, seed: [612, 206] },
  { id: "hildal", name: "Hildal", owner: "norlund", terrain: "forest", vp: 1, gold: 4, manpower: 3, seed: [498, 218] },
  // Krovia (north-east)
  { id: "dravik", name: "Dravik", owner: "krovia", capitalOf: "krovia", terrain: "hills", vp: 3, gold: 6, manpower: 3, seed: [880, 142] },
  { id: "varnhold", name: "Varnhold", owner: "krovia", terrain: "forest", vp: 1, gold: 4, manpower: 2, seed: [1000, 166] },
  { id: "volgrad", name: "Volgrad", owner: "krovia", terrain: "plains", vp: 2, gold: 5, manpower: 3, seed: [1000, 286] },
  { id: "karsk", name: "Karsk", owner: "krovia", terrain: "mountain", vp: 2, gold: 4, manpower: 2, seed: [884, 266] },
  // Aurelia (south-west)
  { id: "solmere", name: "Solmere", owner: "aurelia", capitalOf: "aurelia", terrain: "plains", vp: 3, gold: 7, manpower: 4, seed: [202, 450] },
  { id: "rosella", name: "Rosella", owner: "aurelia", terrain: "hills", vp: 2, gold: 4, manpower: 3, seed: [318, 456] },
  { id: "marcelle", name: "Marcelle", owner: "aurelia", terrain: "forest", vp: 2, gold: 5, manpower: 3, seed: [236, 586] },
  { id: "goldvale", name: "Goldvale", owner: "aurelia", terrain: "plains", vp: 1, gold: 5, manpower: 3, seed: [360, 572] },
  // Qaresh (south-east)
  { id: "azmar", name: "Azmar", owner: "qaresh", capitalOf: "qaresh", terrain: "desert", vp: 3, gold: 6, manpower: 3, seed: [884, 588] },
  { id: "qasr", name: "Qasr", owner: "qaresh", terrain: "desert", vp: 2, gold: 4, manpower: 2, seed: [770, 492] },
  { id: "samara", name: "Samara", owner: "qaresh", terrain: "plains", vp: 1, gold: 4, manpower: 3, seed: [892, 478] },
  { id: "zafar", name: "Zafar", owner: "qaresh", terrain: "desert", vp: 2, gold: 5, manpower: 2, seed: [766, 604] },
  // Free Provinces (neutral)
  { id: "windgap", name: "Windgap", owner: "neutral", terrain: "hills", vp: 2, gold: 3, manpower: 2, militia: 5, seed: [408, 152] },
  { id: "frostwood", name: "Frostwood", owner: "neutral", terrain: "forest", vp: 1, gold: 2, manpower: 2, militia: 5, seed: [714, 150] },
  { id: "heartland", name: "Heartland", owner: "neutral", terrain: "plains", vp: 2, gold: 4, manpower: 3, militia: 5, seed: [420, 326] },
  { id: "kingsmere", name: "Kingsmere", owner: "neutral", terrain: "plains", vp: 2, gold: 4, manpower: 3, militia: 6, resource: "gold", seed: [576, 352] },
  { id: "greymarch", name: "Greymarch", owner: "neutral", terrain: "hills", vp: 2, gold: 3, manpower: 2, militia: 6, resource: "manpower", seed: [726, 362] },
  { id: "westreach", name: "Westreach", owner: "neutral", terrain: "forest", vp: 1, gold: 3, manpower: 2, militia: 4, resource: "gold", seed: [112, 386] },
  { id: "eastwatch", name: "Eastwatch", owner: "neutral", terrain: "hills", vp: 2, gold: 4, manpower: 2, militia: 5, resource: "gold", seed: [1014, 412] },
  { id: "redbasin", name: "Redbasin", owner: "neutral", terrain: "plains", vp: 2, gold: 4, manpower: 3, militia: 5, resource: "manpower", seed: [548, 520] },
  { id: "sunreach", name: "Sunreach", owner: "neutral", terrain: "hills", vp: 1, gold: 3, manpower: 2, militia: 4, seed: [410, 650] },
  { id: "saltcoast", name: "Saltcoast", owner: "neutral", terrain: "plains", vp: 1, gold: 3, manpower: 3, militia: 4, resource: "manpower", seed: [640, 626] }
];

function smoothClosed(points, iterations = 2) {
  let current = points;
  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const next = [];
    for (let i = 0; i < current.length; i += 1) {
      const p0 = current[i];
      const p1 = current[(i + 1) % current.length];
      next.push([p0[0] * 0.75 + p1[0] * 0.25, p0[1] * 0.75 + p1[1] * 0.25]);
      next.push([p0[0] * 0.25 + p1[0] * 0.75, p0[1] * 0.25 + p1[1] * 0.75]);
    }
    current = next;
  }
  return current;
}

function ringArea(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return Math.abs(sum) / 2;
}

function ringCentroid(ring) {
  let twiceArea = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[i + 1];
    const f = x0 * y1 - x1 * y0;
    twiceArea += f;
    cx += (x0 + x1) * f;
    cy += (y0 + y1) * f;
  }
  if (Math.abs(twiceArea) < 1e-6) {
    return ring[0];
  }
  return [cx / (3 * twiceArea), cy / (3 * twiceArea)];
}

function pointInPolygon([px, py], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersects = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function formatPoint([x, y]) {
  return `${x.toFixed(1)} ${y.toFixed(1)}`;
}

function multipolygonToPath(multiPolygon) {
  return multiPolygon
    .flatMap((polygon) => polygon.map((ring) => `M${ring.slice(0, -1).map(formatPoint).join("L")}Z`))
    .join("");
}

function ringToPath(ring) {
  return `M${ring.map(formatPoint).join("L")}Z`;
}

function round(n, digits = 1) {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

// ---------------------------------------------------------------------------
// Build geometry
// ---------------------------------------------------------------------------

const coast = smoothClosed(COAST_CONTROL, 2).map(([x, y]) => [round(x, 2), round(y, 2)]);
const coastRing = [...coast, coast[0]];

for (const item of SEEDS) {
  if (!pointInPolygon(item.seed, coastRing)) {
    throw new Error(`Seed ${item.id} lies outside the coastline`);
  }
}

const points = SEEDS.map((s) => s.seed);
const delaunay = Delaunay.from(points);
const voronoi = delaunay.voronoi([-40, -40, WIDTH + 40, HEIGHT + 40]);

const landGeometry = [[coastRing]]; // Polygon = [outerRing]

const cells = SEEDS.map((item, index) => {
  const raw = voronoi.cellPolygon(index);
  const ring = raw.map(([x, y]) => [round(x, 2), round(y, 2)]);
  const clipped = polygonClipping.intersection([[ring]], landGeometry);
  if (!clipped || clipped.length === 0) {
    throw new Error(`Province ${item.id} has no land`);
  }
  return clipped; // MultiPolygon: Polygon[] where Polygon = Ring[]
});

/**
 * Shrink every province toward its own centre so the tiles leave clear sea channels
 * between each other and the coast. Adjacency is still derived from the unshrunk
 * Voronoi cells above, so gameplay borders never change.
 */
const PROVINCE_INSET = 0.87;

function insetRing(ring, factor) {
  const [cx, cy] = ringCentroid(ring);
  const open = ring.slice(0, -1).map(([x, y]) => [
    round(cx + (x - cx) * factor, 2),
    round(cy + (y - cy) * factor, 2)
  ]);
  return [...open, open[0]];
}

function insetGeometry(multiPolygon, factor) {
  return multiPolygon.map((polygon) => polygon.map((ring) => insetRing(ring, factor)));
}

const tileCells = cells.map((geometry) => insetGeometry(geometry, PROVINCE_INSET));

function sharedVertex(a, b) {
  const bPoly = b.flat(2);
  for (const polygon of a) {
    for (const ring of polygon) {
      for (const [x, y] of ring) {
        for (const [bx, by] of bPoly) {
          if (Math.abs(x - bx) < 0.3 && Math.abs(y - by) < 0.3) return true;
        }
      }
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// Terrain motifs (baked so the runtime needs no geometry work)
// ---------------------------------------------------------------------------

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function hashString(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : clamp(((px - ax) * dx + (py - ay) * dy) / lengthSq, 0, 1);
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}

function distanceToRingEdge(px, py, ring) {
  let shortest = Infinity;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const distance = distanceToSegment(px, py, ring[i][0], ring[i][1], ring[i + 1][0], ring[i + 1][1]);
    if (distance < shortest) shortest = distance;
  }
  return shortest;
}

/** Motif mix per terrain type. Counts scale with province area; labels and tokens stay clear. */
const TERRAIN_MOTIF_SPECS = {
  forest: [
    { kind: "tree", baseCount: 0.44, minCount: 3, maxCount: 11, minScale: 0.66, maxScale: 1.02, spacing: 22, margin: 15, rotation: 3, flip: true }
  ],
  hills: [
    { kind: "hill", baseCount: 0.22, minCount: 2, maxCount: 5, minScale: 0.8, maxScale: 1.18, spacing: 32, margin: 18, rotation: 3, flip: true }
  ],
  mountain: [
    { kind: "peak", baseCount: 0.2, minCount: 2, maxCount: 5, minScale: 0.82, maxScale: 1.2, spacing: 35, margin: 19, rotation: 2, flip: true }
  ],
  desert: [
    { kind: "dune", baseCount: 0.3, minCount: 2, maxCount: 6, minScale: 0.82, maxScale: 1.18, spacing: 32, margin: 18, rotation: 4, flip: true },
    { kind: "cactus", baseCount: 0, minCount: 1, maxCount: 2, minScale: 0.72, maxScale: 0.94, spacing: 30, margin: 20, rotation: 2, flip: true }
  ],
  plains: [
    { kind: "grass", baseCount: 0.36, minCount: 3, maxCount: 8, minScale: 0.8, maxScale: 1.1, spacing: 25, margin: 18, rotation: 8, flip: true }
  ]
};

function generateTerrainDecor({ terrain, area, label, isCapital, ring, id }) {
  const rng = mulberry32(hashString(`${id}:decor-v1`));
  const specs = TERRAIN_MOTIF_SPECS[terrain] ?? TERRAIN_MOTIF_SPECS.plains;
  const xs = ring.map((point) => point[0]);
  const ys = ring.map((point) => point[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const placed = [];

  for (const spec of specs) {
    const target = clamp(Math.round(spec.baseCount > 0 ? area * spec.baseCount : spec.maxCount), spec.minCount, spec.maxCount);
    let count = 0;
    let attempts = 0;
    const maxAttempts = target * 260;
    while (count < target && attempts < maxAttempts) {
      attempts += 1;
      const x = minX + rng() * (maxX - minX);
      const y = minY + rng() * (maxY - minY);
      if (!pointInPolygon([x, y], ring)) continue;
      if (distanceToRingEdge(x, y, ring) < spec.margin) continue;

      // Keep the name label, VP/token corridor and capital star free of clutter.
      const dxLabel = (x - label[0]) / 54;
      const dyLabel = (y - (label[1] + 9)) / 43;
      if (dxLabel * dxLabel + dyLabel * dyLabel < 1) continue;
      if (isCapital) {
        const dxStar = (x - label[0]) / 26;
        const dyStar = (y - (label[1] - 34)) / 15;
        if (dxStar * dxStar + dyStar * dyStar < 1) continue;
      }

      const scale = spec.minScale + rng() * (spec.maxScale - spec.minScale);
      const direction = spec.flip && rng() < 0.5 ? -1 : 1;
      const spacing = spec.spacing * (0.74 + scale * 0.26);
      let tooClose = false;
      for (const item of placed) {
        const minDistance = item.spacing * 0.5 + spacing * 0.5;
        if (Math.hypot(x - item.x, y - item.y) < minDistance) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const rotation = (rng() * 2 - 1) * spec.rotation;
      placed.push({
        kind: spec.kind,
        x: round(x, 1),
        y: round(y, 1),
        scale: round(scale, 2),
        rotation: round(rotation, 1),
        flip: direction < 0,
        spacing
      });
      count += 1;
    }
  }

  return placed.map(({ spacing: _spacing, ...item }) => item);
}

const provinces = SEEDS.map((item, index) => {
  const rawGeometry = cells[index];
  const geometry = tileCells[index];
  const neighbors = [];
  const delaunayNeighbors = new Set(delaunay.neighbors(index));
  for (let other = 0; other < SEEDS.length; other += 1) {
    if (other === index) continue;
    if (!delaunayNeighbors.has(other)) continue;
    if (sharedVertex(rawGeometry, cells[other])) {
      neighbors.push(SEEDS[other].id);
    }
  }
  // Use the largest polygon part for centroid/label placement.
  let largest = geometry[0];
  let largestArea = -1;
  for (const polygon of geometry) {
    const area = ringArea(polygon[0]);
    if (area > largestArea) {
      largestArea = area;
      largest = polygon;
    }
  }
  let centroid = ringCentroid(largest[0]);
  const insideMain = pointInPolygon(centroid, largest[0]);
  const insideAny = geometry.some((polygon) => pointInPolygon(centroid, polygon[0]));
  const label = insideMain || insideAny ? centroid : item.seed;
  const cleaned = geometry
    .map((polygon) => polygon.map((ring) => ring.map(([x, y]) => [round(x, 2), round(y, 2)])))
    .filter((polygon) => ringArea(polygon[0]) > 25);
  const terrainDecor = generateTerrainDecor({
    terrain: item.terrain,
    area: largestArea / 1000,
    label,
    isCapital: Boolean(item.capitalOf),
    ring: largest[0],
    id: item.id
  });

  return {
    id: item.id,
    name: item.name,
    owner: item.owner,
    capitalOf: item.capitalOf ?? null,
    terrain: item.terrain,
    vp: item.vp,
    gold: item.gold,
    manpower: item.manpower,
    militia: item.militia ?? 0,
    resource: item.resource ?? null,
    seed: item.seed,
    label: [round(label[0], 1), round(label[1], 1)],
    neighbors: neighbors.sort(),
    area: round(largestArea / 1000, 1),
    path: multipolygonToPath(cleaned),
    terrainDecor
  };
});

// Basic connectivity sanity check.
const seen = new Set();
const queue = [provinces[0].id];
while (queue.length) {
  const id = queue.shift();
  if (seen.has(id)) continue;
  seen.add(id);
  const province = provinces.find((p) => p.id === id);
  for (const n of province.neighbors) if (!seen.has(n)) queue.push(n);
}
if (seen.size !== provinces.length) {
  console.warn(`Warning: province graph is not fully connected (${seen.size}/${provinces.length})`);
}

const output = {
  generatedBy: "scripts/generate-map.mjs",
  width: WIDTH,
  height: HEIGHT,
  coastPath: ringToPath(coast),
  islands: ISLANDS.map(([ring]) => ringToPath(ring)),
  provinces
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(output, null, 2));

console.log(`Wrote ${provinces.length} provinces to ${OUT}`);
for (const p of provinces) {
  console.log(`${p.id.padEnd(12)} ${p.terrain.padEnd(9)} motifs ${String(p.terrainDecor.length).padStart(2)}  area ${String(p.area).padStart(5)}  neighbors: ${p.neighbors.join(", ")}`);
}
