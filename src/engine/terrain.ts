import type { Vec3Like } from '../types/game';

export const TERRAIN_HALF_SIZE = 140;
export const TERRAIN_SEGMENTS = 140;
export const TERRAIN_ELEMENT_SIZE = (TERRAIN_HALF_SIZE * 2) / TERRAIN_SEGMENTS;
export const ROAD_HALF_WIDTH = 7.5;
export const ROAD_SHOULDER_WIDTH = 16;
export const TRACK_SAMPLES = 128;

export interface TrackSample {
  readonly t: number;
  readonly x: number;
  readonly z: number;
  readonly tx: number;
  readonly tz: number;
  readonly arcLength: number;
}

export interface TrackProximity {
  readonly distance: number;
  readonly closestX: number;
  readonly closestZ: number;
  readonly tangentX: number;
  readonly tangentZ: number;
  readonly progress: number;
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function trackCenterPoint(t: number): { readonly x: number; readonly z: number } {
  const wrapped = ((t % 1) + 1) % 1;
  const theta = wrapped * Math.PI * 2;
  const x = 84 * Math.cos(theta) + 15 * Math.sin(2 * theta);
  const z = 76 * Math.sin(theta) + 13 * Math.cos(3 * theta);
  return { x, z };
}

export function trackTangent(t: number): { readonly tx: number; readonly tz: number } {
  const eps = 1 / 1024;
  const p0 = trackCenterPoint(t - eps);
  const p1 = trackCenterPoint(t + eps);
  const dx = p1.x - p0.x;
  const dz = p1.z - p0.z;
  const len = Math.hypot(dx, dz) || 1;
  return { tx: dx / len, tz: dz / len };
}

function buildTrackSamples(): {
  readonly samples: readonly TrackSample[];
  readonly totalLength: number;
} {
  const points: { x: number; z: number }[] = [];
  for (let i = 0; i < TRACK_SAMPLES; i++) {
    points.push(trackCenterPoint(i / TRACK_SAMPLES));
  }

  let totalLength = 0;
  const samples: TrackSample[] = [];
  for (let i = 0; i < TRACK_SAMPLES; i++) {
    const curr = points[i];
    const next = points[(i + 1) % TRACK_SAMPLES];
    const prev = points[(i - 1 + TRACK_SAMPLES) % TRACK_SAMPLES];
    if (i > 0) {
      totalLength += Math.hypot(curr.x - prev.x, curr.z - prev.z);
    }
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    samples.push({
      t: i / TRACK_SAMPLES,
      x: curr.x,
      z: curr.z,
      tx: dx / len,
      tz: dz / len,
      arcLength: totalLength,
    });
  }
  const first = points[0];
  const last = points[TRACK_SAMPLES - 1];
  totalLength += Math.hypot(first.x - last.x, first.z - last.z);

  return { samples, totalLength };
}

const TRACK_DATA = buildTrackSamples();

export const TRACK_LOOP_SAMPLES: readonly TrackSample[] = TRACK_DATA.samples;
export const TRACK_TOTAL_LENGTH_M: number = TRACK_DATA.totalLength;

export function getTrackProximity(x: number, z: number): TrackProximity {
  let bestDistSq = Infinity;
  let bestClosestX = TRACK_LOOP_SAMPLES[0].x;
  let bestClosestZ = TRACK_LOOP_SAMPLES[0].z;
  let bestTx = TRACK_LOOP_SAMPLES[0].tx;
  let bestTz = TRACK_LOOP_SAMPLES[0].tz;
  let bestProgress = 0;

  const count = TRACK_LOOP_SAMPLES.length;
  for (let i = 0; i < count; i++) {
    const a = TRACK_LOOP_SAMPLES[i];
    const b = TRACK_LOOP_SAMPLES[(i + 1) % count];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const abLenSq = abx * abx + abz * abz || 1;
    const apx = x - a.x;
    const apz = z - a.z;
    const u = clamp01((apx * abx + apz * abz) / abLenSq);
    const cx = a.x + abx * u;
    const cz = a.z + abz * u;
    const dx = x - cx;
    const dz = z - cz;
    const distSq = dx * dx + dz * dz;

    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestClosestX = cx;
      bestClosestZ = cz;
      const segLen = Math.sqrt(abLenSq);
      bestTx = abx / segLen;
      bestTz = abz / segLen;
      bestProgress = (i + u) / count;
    }
  }

  return {
    distance: Math.sqrt(bestDistSq),
    closestX: bestClosestX,
    closestZ: bestClosestZ,
    tangentX: bestTx,
    tangentZ: bestTz,
    progress: bestProgress,
  };
}

export function sampleTerrainHeight(x: number, z: number): number {
  const macro =
    9.0 * Math.sin(x * 0.016) * Math.cos(z * 0.015) +
    5.0 * Math.cos((x - z) * 0.019) +
    10.5;

  const detail =
    2.2 * Math.sin(x * 0.055) * Math.cos(z * 0.052) +
    1.1 * Math.sin(x * 0.11 + z * 0.09);

  const r = Math.hypot(x, z);
  const rim = r > 108 ? Math.pow((r - 108) / 32, 2.0) * 24 : 0;

  const proximity = getTrackProximity(x, z);
  const roadBlend = smoothstep(ROAD_HALF_WIDTH, ROAD_SHOULDER_WIDTH, proximity.distance);

  // Subtle snow berm just outside the groomed road edge for visual & tactile cues
  const bermDist = proximity.distance - 9.2;
  const berm = 0.45 * Math.exp(-(bermDist * bermDist) / 2.2);

  return macro + detail * roadBlend + berm + rim;
}

export function sampleTerrainNormal(x: number, z: number): Vec3Like {
  const eps = 0.5;
  const hL = sampleTerrainHeight(x - eps, z);
  const hR = sampleTerrainHeight(x + eps, z);
  const hD = sampleTerrainHeight(x, z - eps);
  const hU = sampleTerrainHeight(x, z + eps);

  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / len, y: ny / len, z: nz / len };
}

/**
 * Returns the exact height matrix expected by `CANNON.Heightfield` when placed at
 * `(-TERRAIN_HALF_SIZE, 0, +TERRAIN_HALF_SIZE)` with rotation `Rx(-Math.PI / 2)`.
 *
 * Mapping:
 *   worldX = -TERRAIN_HALF_SIZE + i * TERRAIN_ELEMENT_SIZE
 *   worldZ = +TERRAIN_HALF_SIZE - j * TERRAIN_ELEMENT_SIZE
 *   worldY = matrix[i][j]
 */
export function buildHeightfieldMatrix(): number[][] {
  const matrix: number[][] = [];
  for (let i = 0; i <= TERRAIN_SEGMENTS; i++) {
    const col: number[] = [];
    const worldX = -TERRAIN_HALF_SIZE + i * TERRAIN_ELEMENT_SIZE;
    for (let j = 0; j <= TERRAIN_SEGMENTS; j++) {
      const worldZ = TERRAIN_HALF_SIZE - j * TERRAIN_ELEMENT_SIZE;
      col.push(sampleTerrainHeight(worldX, worldZ));
    }
    matrix.push(col);
  }
  return matrix;
}
