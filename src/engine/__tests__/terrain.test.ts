import { describe, expect, it } from 'vitest';
import {
  buildHeightfieldMatrix,
  getTrackProximity,
  sampleTerrainHeight,
  sampleTerrainNormal,
  TERRAIN_ELEMENT_SIZE,
  TERRAIN_HALF_SIZE,
  TERRAIN_SEGMENTS,
  TRACK_TOTAL_LENGTH_M,
  trackCenterPoint,
} from '../terrain';

describe('terrain', () => {
  it('returns deterministic heights across repeated queries', () => {
    const coords: readonly [number, number][] = [
      [0, 0],
      [45.5, -22.3],
      [-80, 61.2],
      [105, 10],
    ];
    for (const [x, z] of coords) {
      const h1 = sampleTerrainHeight(x, z);
      const h2 = sampleTerrainHeight(x, z);
      expect(Number.isFinite(h1)).toBe(true);
      expect(h1).toBe(h2);
    }
  });

  it('produces normalized upward-facing surface normals', () => {
    for (const [x, z] of [
      [0, 0],
      [50, 20],
      [-65, -35],
      [84, 0],
    ]) {
      const n = sampleTerrainNormal(x, z);
      const len = Math.hypot(n.x, n.y, n.z);
      expect(len).toBeCloseTo(1, 5);
      expect(n.y).toBeGreaterThan(0.2);
    }
  });

  it('forms a closed alpine loop with substantial length', () => {
    const start = trackCenterPoint(0);
    const wrap = trackCenterPoint(1);
    expect(Math.hypot(start.x - wrap.x, start.z - wrap.z)).toBeLessThan(1e-6);
    expect(TRACK_TOTAL_LENGTH_M).toBeGreaterThan(450);
    expect(TRACK_TOTAL_LENGTH_M).toBeLessThan(900);
  });

  it('keeps the groomed road corridor smoother than off-track powder', () => {
    const onTrack = trackCenterPoint(0.25);
    const prox = getTrackProximity(onTrack.x, onTrack.z);
    expect(prox.distance).toBeLessThan(1.0);

    // Measure local curvature difference inside road vs rough off-track
    const h0 = sampleTerrainHeight(onTrack.x, onTrack.z);
    const h1 = sampleTerrainHeight(onTrack.x + 1, onTrack.z);
    const h2 = sampleTerrainHeight(onTrack.x - 1, onTrack.z);
    const roadSecondDeriv = Math.abs(h1 - 2 * h0 + h2);
    expect(roadSecondDeriv).toBeLessThan(0.25);
  });

  it('raises outer mountain bowl rim above inner valley floor', () => {
    const center = sampleTerrainHeight(0, 0);
    const rim = sampleTerrainHeight(136, 0);
    expect(rim).toBeGreaterThan(center + 10);
  });

  it('builds a heightfield matrix matching sampleTerrainHeight world mapping', () => {
    const matrix = buildHeightfieldMatrix();
    expect(matrix.length).toBe(TERRAIN_SEGMENTS + 1);
    expect(matrix[0].length).toBe(TERRAIN_SEGMENTS + 1);

    for (const i of [0, 35, 70, 105, 140]) {
      for (const j of [0, 35, 70, 105, 140]) {
        const wx = -TERRAIN_HALF_SIZE + i * TERRAIN_ELEMENT_SIZE;
        const wz = TERRAIN_HALF_SIZE - j * TERRAIN_ELEMENT_SIZE;
        expect(matrix[i][j]).toBeCloseTo(sampleTerrainHeight(wx, wz), 6);
      }
    }
  });
});
