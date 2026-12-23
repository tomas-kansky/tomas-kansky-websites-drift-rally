import type { CheckpointGate, CourseData, SceneryProp, SpawnPose } from '../types/game';
import {
  getTrackProximity,
  sampleTerrainHeight,
  TERRAIN_HALF_SIZE,
  TRACK_TOTAL_LENGTH_M,
  trackCenterPoint,
  trackTangent,
} from './terrain';

export const CHECKPOINT_COUNT = 8;
export const CHECKPOINT_TRIGGER_RADIUS = 8.0;
export const SPAWN_Y_OFFSET = 0.85;
export const SEEDED_PRNG_INIT = 20261223;

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function yawToQuat(yaw: number): {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
} {
  const half = yaw * 0.5;
  return {
    x: 0,
    y: Math.sin(half),
    z: 0,
    w: Math.cos(half),
  };
}

function buildSpawnPose(): SpawnPose {
  const center = trackCenterPoint(0);
  const tangent = trackTangent(0);
  const y = sampleTerrainHeight(center.x, center.z) + SPAWN_Y_OFFSET;
  // Local +Z points along (sin(yaw), 0, cos(yaw))
  const yaw = Math.atan2(tangent.tx, tangent.tz);
  return {
    position: { x: center.x, y, z: center.z },
    yaw,
    quaternion: yawToQuat(yaw),
  };
}

function buildCheckpoints(): CheckpointGate[] {
  const gates: CheckpointGate[] = [];
  for (let i = 0; i < CHECKPOINT_COUNT; i++) {
    // Gate 8 sits just before t = 1.0 to cleanly complete the full alpine loop
    const t = i === CHECKPOINT_COUNT - 1 ? 0.985 : (i + 1) / CHECKPOINT_COUNT;
    const center = trackCenterPoint(t);
    const tangent = trackTangent(t);
    const y = sampleTerrainHeight(center.x, center.z);
    gates.push({
      index: i,
      t,
      position: { x: center.x, y, z: center.z },
      forward: { x: tangent.tx, z: tangent.tz },
      triggerRadius: CHECKPOINT_TRIGGER_RADIUS,
    });
  }
  return gates;
}

function buildScenery(
  spawn: SpawnPose,
  checkpoints: readonly CheckpointGate[],
): SceneryProp[] {
  const rand = createMulberry32(SEEDED_PRNG_INIT);
  const props: SceneryProp[] = [];

  const isClearOfCourse = (x: number, z: number, minGapToExisting: number): boolean => {
    const prox = getTrackProximity(x, z);
    if (prox.distance <= 11.5) return false;

    if (Math.hypot(x - spawn.position.x, z - spawn.position.z) <= 13.0) {
      return false;
    }

    for (const gate of checkpoints) {
      if (Math.hypot(x - gate.position.x, z - gate.position.z) <= 13.0) {
        return false;
      }
    }

    for (const existing of props) {
      if (Math.hypot(x - existing.x, z - existing.z) < minGapToExisting) {
        return false;
      }
    }

    return true;
  };

  const maxScatterRadius = TERRAIN_HALF_SIZE - 12;

  // Alpine evergreen pines (target ~130)
  let attempts = 0;
  let pineCount = 0;
  while (pineCount < 130 && attempts < 2200) {
    attempts++;
    const x = (rand() * 2 - 1) * maxScatterRadius;
    const z = (rand() * 2 - 1) * maxScatterRadius;
    if (Math.hypot(x, z) > maxScatterRadius) continue;
    if (!isClearOfCourse(x, z, 5.2)) continue;

    const scale = 0.8 + rand() * 0.72;
    const y = sampleTerrainHeight(x, z);
    props.push({
      kind: 'pine',
      x,
      y,
      z,
      scale,
      rotationY: rand() * Math.PI * 2,
      colliderRadius: 0.65 * scale,
      colliderHeight: 6.0 * scale,
    });
    pineCount++;
  }

  // Alpine rocks (target ~32)
  attempts = 0;
  let rockCount = 0;
  while (rockCount < 32 && attempts < 900) {
    attempts++;
    const x = (rand() * 2 - 1) * maxScatterRadius;
    const z = (rand() * 2 - 1) * maxScatterRadius;
    if (Math.hypot(x, z) > maxScatterRadius) continue;
    if (!isClearOfCourse(x, z, 4.8)) continue;

    const scale = 0.75 + rand() * 0.9;
    const y = sampleTerrainHeight(x, z);
    props.push({
      kind: 'rock',
      x,
      y,
      z,
      scale,
      rotationY: rand() * Math.PI * 2,
      colliderRadius: 1.15 * scale,
      colliderHeight: 1.8 * scale,
    });
    rockCount++;
  }

  return props;
}

export function createCourseData(): CourseData {
  const spawn = buildSpawnPose();
  const checkpoints = buildCheckpoints();
  const scenery = buildScenery(spawn, checkpoints);

  const goldTimeMs = Math.round((TRACK_TOTAL_LENGTH_M / 18.5) * 1000);
  const silverTimeMs = Math.round((TRACK_TOTAL_LENGTH_M / 14.5) * 1000);

  return {
    spawn,
    checkpoints,
    scenery,
    trackLengthM: TRACK_TOTAL_LENGTH_M,
    goldTimeMs,
    silverTimeMs,
  };
}
