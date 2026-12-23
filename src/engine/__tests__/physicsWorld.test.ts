import * as CANNON from 'cannon-es';
import { describe, expect, it } from 'vitest';
import type { ControlInput } from '../../types/game';
import { createCourseData } from '../course';
import { RallyPhysicsWorld } from '../physicsWorld';
import { sampleTerrainHeight } from '../terrain';

const IDLE: ControlInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };

function stepSeconds(world: RallyPhysicsWorld, seconds: number, input: ControlInput) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  let telemetry = world.getTelemetry(input.throttle);
  for (let i = 0; i < steps; i++) {
    telemetry = world.step(dt, input);
  }
  return telemetry;
}

describe('RallyPhysicsWorld', () => {
  it('aligns cannon-es Heightfield raycasts with sampleTerrainHeight across all 4 quadrants', () => {
    const course = createCourseData();
    const physics = new RallyPhysicsWorld(course);

    // Offset slightly off exact Heightfield internal diagonal seams (fx + fy = elementSize)
    const xs = [-95.3, -44.7, 0.25, 45.4, 94.6];
    const zs = [-94.3, -45.2, -0.35, 44.7, 95.2];
    const result = new CANNON.RaycastResult();
    for (const x of xs) {
      for (const z of zs) {
        result.reset();
        const from = new CANNON.Vec3(x, 120, z);
        const to = new CANNON.Vec3(x, -40, z);
        physics.world.rayTest(from, to, result);
        expect(result.hasHit).toBe(true);
        if (result.body === physics.terrainBody) {
          const expectedY = sampleTerrainHeight(x, z);
          expect(Math.abs(result.hitPointWorld.y - expectedY)).toBeLessThan(0.15);
        }
      }
    }
  });

  it('settles stably on all 4 wheels at spawn without flipping', () => {
    const course = createCourseData();
    const physics = new RallyPhysicsWorld(course);
    const telemetry = stepSeconds(physics, 1.0, IDLE);

    expect(telemetry.wheelsOnGround).toBe(4);
    expect(telemetry.speedKmh).toBeLessThan(5);
    const up = physics.chassisBody.quaternion.vmult(new CANNON.Vec3(0, 1, 0));
    expect(up.y).toBeGreaterThan(0.8);
  });

  it('accelerates forward along spawn tangent when throttle is pressed', () => {
    const course = createCourseData();
    const physics = new RallyPhysicsWorld(course);
    stepSeconds(physics, 0.4, IDLE);

    const startX = physics.chassisBody.position.x;
    const startZ = physics.chassisBody.position.z;
    const telemetry = stepSeconds(physics, 2.2, {
      throttle: 1,
      brake: 0,
      steer: 0,
      handbrake: false,
    });

    const dx = telemetry.position.x - startX;
    const dz = telemetry.position.z - startZ;
    const forwardProjection =
      dx * Math.sin(course.spawn.yaw) + dz * Math.cos(course.spawn.yaw);

    expect(telemetry.speedKmh).toBeGreaterThan(22);
    expect(forwardProjection).toBeGreaterThan(8);
  });

  it('steers left on negative steer and right on positive steer symmetrically', () => {
    const course = createCourseData();

    const leftWorld = new RallyPhysicsWorld(course);
    stepSeconds(leftWorld, 0.4, IDLE);
    const startLeftRightVec = leftWorld.chassisBody.quaternion.vmult(
      new CANNON.Vec3(1, 0, 0),
    );
    const startLeftPos = leftWorld.chassisBody.position.clone();
    const leftTel = stepSeconds(leftWorld, 1.8, {
      throttle: 1,
      brake: 0,
      steer: -1,
      handbrake: false,
    });
    const leftDisp = new CANNON.Vec3(
      leftTel.position.x - startLeftPos.x,
      0,
      leftTel.position.z - startLeftPos.z,
    );
    // +X is local LEFT -> left steer should move in +X direction
    expect(leftDisp.dot(startLeftRightVec)).toBeGreaterThan(1.0);

    const rightWorld = new RallyPhysicsWorld(course);
    stepSeconds(rightWorld, 0.4, IDLE);
    const startRightVec = rightWorld.chassisBody.quaternion.vmult(
      new CANNON.Vec3(1, 0, 0),
    );
    const startRightPos = rightWorld.chassisBody.position.clone();
    const rightTel = stepSeconds(rightWorld, 1.8, {
      throttle: 1,
      brake: 0,
      steer: 1,
      handbrake: false,
    });
    const rightDisp = new CANNON.Vec3(
      rightTel.position.x - startRightPos.x,
      0,
      rightTel.position.z - startRightPos.z,
    );
    // right steer should move in -X direction
    expect(rightDisp.dot(startRightVec)).toBeLessThan(-1.0);
  });

  it('reverses from standstill when brake input is held', () => {
    const course = createCourseData();
    const physics = new RallyPhysicsWorld(course);
    stepSeconds(physics, 0.4, IDLE);
    const telemetry = stepSeconds(physics, 1.6, {
      throttle: 0,
      brake: 1,
      steer: 0,
      handbrake: false,
    });

    expect(telemetry.forwardSpeedMs).toBeLessThan(-1.5);
    expect(telemetry.gearLabel).toBe('R');
  });

  it('produces larger drift slip angle when handbrake is engaged during a turn', () => {
    const course = createCourseData();

    const gripWorld = new RallyPhysicsWorld(course);
    stepSeconds(gripWorld, 0.3, IDLE);
    stepSeconds(gripWorld, 2.0, { throttle: 1, brake: 0, steer: 0, handbrake: false });
    const gripTel = stepSeconds(gripWorld, 0.85, {
      throttle: 0.7,
      brake: 0,
      steer: 1,
      handbrake: false,
    });

    const driftWorld = new RallyPhysicsWorld(course);
    stepSeconds(driftWorld, 0.3, IDLE);
    stepSeconds(driftWorld, 2.0, { throttle: 1, brake: 0, steer: 0, handbrake: false });
    const driftTel = stepSeconds(driftWorld, 0.85, {
      throttle: 0.7,
      brake: 0,
      steer: 1,
      handbrake: true,
    });

    expect(Math.abs(driftTel.driftAngleDeg)).toBeGreaterThan(
      Math.abs(gripTel.driftAngleDeg),
    );
  });
});
