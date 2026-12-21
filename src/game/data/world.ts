import rawMap from "./map.generated.json";
import { VICTORY_VP_SHARE } from "../constants";
import type { NationId, OwnerId, ProvinceDefinition, WorldGeometry } from "../types";

const world = rawMap as unknown as WorldGeometry;

export const WORLD = {
  width: world.width,
  height: world.height,
  coastPath: world.coastPath,
  islands: world.islands
};

export const PROVINCE_LIST: ProvinceDefinition[] = world.provinces;
export const PROVINCES: Record<string, ProvinceDefinition> = Object.fromEntries(
  PROVINCE_LIST.map((province) => [province.id, province])
);
export const PROVINCE_IDS: string[] = PROVINCE_LIST.map((province) => province.id);

export const TOTAL_VP = PROVINCE_LIST.reduce((sum, province) => sum + province.vp, 0);
export const VICTORY_VP_REQUIRED = Math.ceil(TOTAL_VP * VICTORY_VP_SHARE);

export function provinceDef(id: string): ProvinceDefinition {
  const province = PROVINCES[id];
  if (!province) {
    throw new Error(`Unknown province: ${id}`);
  }
  return province;
}

export function neighborsOf(id: string): ProvinceDefinition[] {
  return provinceDef(id).neighbors.map(provinceDef);
}

export function capitalProvinceOf(nationId: NationId): ProvinceDefinition {
  const capital = PROVINCE_LIST.find((province) => province.capitalOf === nationId);
  if (!capital) {
    throw new Error(`No capital defined for ${nationId}`);
  }
  return capital;
}

export function provincesOwnedBy(owner: OwnerId): ProvinceDefinition[] {
  return PROVINCE_LIST.filter((province) => province.owner === owner);
}

export function isLandNeighbor(fromId: string, toId: string): boolean {
  return provinceDef(fromId).neighbors.includes(toId);
}
