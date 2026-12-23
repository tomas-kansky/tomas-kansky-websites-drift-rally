import * as CANNON from 'cannon-es';
import type {
  ControlInput,
  CourseData,
  GearLabel,
  SpawnPose,
  VehicleTelemetry,
  WheelVisualState,
} from '../types/game';
import {
  buildHeightfieldMatrix,
  getTrackProximity,
  ROAD_HALF_WIDTH,
  ROAD_SHOULDER_WIDTH,
  TERRAIN_ELEMENT_SIZE,
  TERRAIN_HALF_SIZE,
} from './terrain';

const MAX_ENGINE_FORCE = 5200;
const MAX_REVERSE_FORCE = 2600;
const MAX_BRAKE_FORCE = 115;
const HANDBRAKE_REAR_BRAKE = 42;
const FRONT_DRIVE_SHARE = 0.42;
const REAR_DRIVE_SHARE = 0.58;
const NORMAL_FRONT_FRICTION = 2.55;
const NORMAL_REAR_FRICTION = 2.2;
const HANDBRAKE_REAR_FRICTION = 0.68;
const WHEEL_RADIUS = 0.39;
const MAX_SPEED_MS = 40; // ~144 km/h

interface WheelMeta {
  readonly isFront: boolean;
  readonly side: 'left' | 'right';
}

const WHEEL_META: readonly WheelMeta[] = [
  { isFront: true, side: 'left' },
  { isFront: true, side: 'right' },
  { isFront: false, side: 'left' },
  { isFront: false, side: 'right' },
];

function computeGearAndRpm(forwardSpeedMs: number, throttle: number): {
  readonly gearLabel: GearLabel;
  readonly rpmNormalized: number;
} {
  const speedKmh = Math.abs(forwardSpeedMs) * 3.6;
  if (forwardSpeedMs < -1.1) {
    return {
      gearLabel: 'R',
      rpmNormalized: Math.min(1, 0.22 + speedKmh / 48),
    };
  }
  if (speedKmh < 1.8 && throttle < 0.05) {
    return { gearLabel: 'N', rpmNormalized: 0.14 };
  }
  if (speedKmh < 28) {
    return { gearLabel: '1', rpmNormalized: Math.min(1, 0.28 + (speedKmh / 28) * 0.68) };
  }
  if (speedKmh < 54) {
    return {
      gearLabel: '2',
      rpmNormalized: Math.min(1, 0.36 + ((speedKmh - 28) / 26) * 0.6),
    };
  }
  if (speedKmh < 82) {
    return {
      gearLabel: '3',
      rpmNormalized: Math.min(1, 0.42 + ((speedKmh - 54) / 28) * 0.54),
    };
  }
  if (speedKmh < 112) {
    return {
      gearLabel: '4',
      rpmNormalized: Math.min(1, 0.48 + ((speedKmh - 82) / 30) * 0.48),
    };
  }
  return {
    gearLabel: '5',
    rpmNormalized: Math.min(1, 0.52 + ((speedKmh - 112) / 38) * 0.45),
  };
}

export class RallyPhysicsWorld {
  public readonly world: CANNON.World;
  public readonly vehicle: CANNON.RaycastVehicle;
  public readonly chassisBody: CANNON.Body;
  public readonly terrainBody: CANNON.Body;
  public readonly heightfieldMatrix: number[][];

  private readonly tmpForward = new CANNON.Vec3();
  private readonly tmpRight = new CANNON.Vec3();
  private readonly tmpUp = new CANNON.Vec3();
  private readonly tmpWorldUp = new CANNON.Vec3(0, 1, 0);
  private readonly spawn: SpawnPose;

  private lastIsBraking = false;
  private smoothSteer = 0;

  constructor(course: CourseData) {
    this.spawn = course.spawn;
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -13.5, 0),
    });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.defaultContactMaterial.friction = 0.25;
    this.world.defaultContactMaterial.restitution = 0.08;

    const groundMat = new CANNON.Material('snow');
    const wheelMat = new CANNON.Material('tire');
    const chassisMat = new CANNON.Material('chassis');
    const obstacleMat = new CANNON.Material('obstacle');

    this.world.addContactMaterial(
      new CANNON.ContactMaterial(wheelMat, groundMat, {
        friction: 0.32,
        restitution: 0.0,
        contactEquationStiffness: 1e4,
      }),
    );
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(chassisMat, groundMat, {
        friction: 0.12,
        restitution: 0.06,
      }),
    );
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(chassisMat, obstacleMat, {
        friction: 0.3,
        restitution: 0.22,
      }),
    );

    // Heightfield terrain
    this.heightfieldMatrix = buildHeightfieldMatrix();
    const heightfieldShape = new CANNON.Heightfield(this.heightfieldMatrix, {
      elementSize: TERRAIN_ELEMENT_SIZE,
    });
    this.terrainBody = new CANNON.Body({
      mass: 0,
      material: groundMat,
    });
    this.terrainBody.addShape(heightfieldShape);
    this.terrainBody.position.set(-TERRAIN_HALF_SIZE, 0, TERRAIN_HALF_SIZE);
    this.terrainBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(this.terrainBody);

    // Static colliders for pine trunks & alpine boulders
    for (const prop of course.scenery) {
      const body = new CANNON.Body({
        mass: 0,
        material: obstacleMat,
      });
      if (prop.kind === 'pine') {
        body.addShape(
          new CANNON.Cylinder(
            prop.colliderRadius * 0.8,
            prop.colliderRadius,
            prop.colliderHeight,
            8,
          ),
        );
        body.position.set(prop.x, prop.y + prop.colliderHeight * 0.45, prop.z);
      } else {
        body.addShape(new CANNON.Sphere(prop.colliderRadius));
        body.position.set(prop.x, prop.y + prop.colliderRadius * 0.45, prop.z);
      }
      this.world.addBody(body);
    }

    // Rally car chassis (local +Z forward, +Y up, +X left)
    this.chassisBody = new CANNON.Body({
      mass: 1200,
      material: chassisMat,
      linearDamping: 0.04,
      angularDamping: 0.22,
    });
    // Low main tub for stable rally center-of-mass
    this.chassisBody.addShape(
      new CANNON.Box(new CANNON.Vec3(0.95, 0.34, 2.05)),
      new CANNON.Vec3(0, 0.22, 0),
    );
    // Upper cabin box
    this.chassisBody.addShape(
      new CANNON.Box(new CANNON.Vec3(0.75, 0.25, 0.98)),
      new CANNON.Vec3(0, 0.68, -0.14),
    );

    this.vehicle = new CANNON.RaycastVehicle({
      chassisBody: this.chassisBody,
      indexRightAxis: 0,
      indexUpAxis: 1,
      indexForwardAxis: 2,
    });

    const baseWheelOptions = {
      radius: WHEEL_RADIUS,
      directionLocal: new CANNON.Vec3(0, -1, 0),
      suspensionStiffness: 42,
      suspensionRestLength: 0.44,
      frictionSlip: NORMAL_FRONT_FRICTION,
      dampingRelaxation: 3.9,
      dampingCompression: 4.9,
      maxSuspensionForce: 120000,
      rollInfluence: 0.06,
      axleLocal: new CANNON.Vec3(-1, 0, 0),
      maxSuspensionTravel: 0.34,
      customSlidingRotationalSpeed: -26,
      useCustomSlidingRotationalSpeed: true,
    };

    // Wheel order matches WHEEL_META: FL, FR, RL, RR
    // Remember: with +Z forward and +Y up in right-handed frame, +X is LEFT and -X is RIGHT.
    const wheelPoints: readonly CANNON.Vec3[] = [
      new CANNON.Vec3(0.92, -0.02, 1.32), // FL
      new CANNON.Vec3(-0.92, -0.02, 1.32), // FR
      new CANNON.Vec3(0.92, -0.02, -1.32), // RL
      new CANNON.Vec3(-0.92, -0.02, -1.32), // RR
    ];

    for (let i = 0; i < wheelPoints.length; i++) {
      this.vehicle.addWheel({
        ...baseWheelOptions,
        frictionSlip: i < 2 ? NORMAL_FRONT_FRICTION : NORMAL_REAR_FRICTION,
        chassisConnectionPointLocal: wheelPoints[i].clone(),
      });
    }

    this.vehicle.addToWorld(this.world);
    this.resetVehicle(course.spawn);
  }

  public resetVehicle(pose: SpawnPose = this.spawn): void {
    this.chassisBody.position.set(pose.position.x, pose.position.y, pose.position.z);
    this.chassisBody.quaternion.set(
      pose.quaternion.x,
      pose.quaternion.y,
      pose.quaternion.z,
      pose.quaternion.w,
    );
    this.chassisBody.velocity.set(0, 0, 0);
    this.chassisBody.angularVelocity.set(0, 0, 0);
    this.chassisBody.force.set(0, 0, 0);
    this.chassisBody.torque.set(0, 0, 0);
    this.chassisBody.wakeUp();
    this.smoothSteer = 0;
    this.lastIsBraking = false;

    for (let i = 0; i < 4; i++) {
      this.vehicle.applyEngineForce(0, i);
      this.vehicle.setBrake(0, i);
      this.vehicle.setSteeringValue(0, i);
      this.vehicle.wheelInfos[i].rotation = 0;
      this.vehicle.wheelInfos[i].deltaRotation = 0;
      this.vehicle.updateWheelTransform(i);
    }
  }

  public step(dtSec: number, input: ControlInput): VehicleTelemetry {
    const safeDt = Math.min(Math.max(dtSec, 0.001), 0.05);

    this.chassisBody.quaternion.vmult(new CANNON.Vec3(0, 0, 1), this.tmpForward);
    this.chassisBody.quaternion.vmult(new CANNON.Vec3(1, 0, 0), this.tmpRight);
    this.chassisBody.quaternion.vmult(new CANNON.Vec3(0, 1, 0), this.tmpUp);

    const forwardSpeedMs = this.chassisBody.velocity.dot(this.tmpForward);
    const speedMs = this.chassisBody.velocity.length();
    const speedKmh = speedMs * 3.6;

    // Slight drag penalty in deep off-track powder snow
    const proximity = getTrackProximity(
      this.chassisBody.position.x,
      this.chassisBody.position.z,
    );
    const offTrackFactor = Math.max(
      0,
      Math.min(1, (proximity.distance - ROAD_HALF_WIDTH) / (ROAD_SHOULDER_WIDTH - ROAD_HALF_WIDTH)),
    );

    // Smooth steering ramp + speed-sensitive steering angle
    const steerLerp = Math.min(1, safeDt * 12);
    this.smoothSteer += (input.steer - this.smoothSteer) * steerLerp;
    const steerFade = Math.max(0.42, 1 - speedKmh / 195);
    const maxSteerRad = 0.52 * steerFade;
    // Positive rotation around +Y turns local +Z toward +X (LEFT).
    // input.steer: -1 = left, +1 = right.
    const steerAngle = -this.smoothSteer * maxSteerRad;
    this.vehicle.setSteeringValue(steerAngle, 0);
    this.vehicle.setSteeringValue(steerAngle, 1);

    // Handbrake & rear drift friction modulation
    const rearGrip = input.handbrake ? HANDBRAKE_REAR_FRICTION : NORMAL_REAR_FRICTION;
    this.vehicle.wheelInfos[0].frictionSlip = NORMAL_FRONT_FRICTION * (1 - offTrackFactor * 0.14);
    this.vehicle.wheelInfos[1].frictionSlip = NORMAL_FRONT_FRICTION * (1 - offTrackFactor * 0.14);
    this.vehicle.wheelInfos[2].frictionSlip = rearGrip * (1 - offTrackFactor * 0.1);
    this.vehicle.wheelInfos[3].frictionSlip = rearGrip * (1 - offTrackFactor * 0.1);

    // Note: in cannon-es with indexRightAxis=0, indexForwardAxis=2,
    // forwardWS = surfNormal × (+X) = -Z. Therefore negative engineForce drives forward (+Z).
    let engineForceFront = 0;
    let engineForceRear = 0;
    let brakeFront = 0;
    let brakeRear = 0;
    let isBraking = false;

    const speedCapScale = forwardSpeedMs > MAX_SPEED_MS ? 0 : 1 - Math.max(0, forwardSpeedMs / (MAX_SPEED_MS + 10)) * 0.35;

    if (input.throttle > 0.01 && forwardSpeedMs >= -2.5) {
      const totalDrive = input.throttle * MAX_ENGINE_FORCE * speedCapScale;
      engineForceFront = -totalDrive * FRONT_DRIVE_SHARE;
      engineForceRear = -totalDrive * REAR_DRIVE_SHARE;
    } else if (input.throttle > 0.01 && forwardSpeedMs < -2.5) {
      // Braking while rolling backwards
      brakeFront = input.throttle * MAX_BRAKE_FORCE;
      brakeRear = input.throttle * MAX_BRAKE_FORCE;
      isBraking = true;
    }

    if (input.brake > 0.01) {
      if (forwardSpeedMs > 1.8) {
        brakeFront = input.brake * MAX_BRAKE_FORCE;
        brakeRear = input.brake * MAX_BRAKE_FORCE * 0.85;
        isBraking = true;
      } else {
        // Smart reverse from standstill
        const totalRev = input.brake * MAX_REVERSE_FORCE;
        engineForceFront = totalRev * 0.5;
        engineForceRear = totalRev * 0.5;
      }
    }

    if (input.handbrake) {
      brakeRear = Math.max(brakeRear, HANDBRAKE_REAR_BRAKE);
      // Slight yaw kick makes entering snowy hairpins effortless and fun
      if (Math.abs(input.steer) > 0.1 && speedKmh > 20 && this.vehicle.numWheelsOnGround >= 2) {
        this.chassisBody.angularVelocity.y += -input.steer * safeDt * 1.45;
      }
    }

    this.vehicle.applyEngineForce(engineForceFront, 0);
    this.vehicle.applyEngineForce(engineForceFront, 1);
    this.vehicle.applyEngineForce(engineForceRear, 2);
    this.vehicle.applyEngineForce(engineForceRear, 3);

    this.vehicle.setBrake(brakeFront, 0);
    this.vehicle.setBrake(brakeFront, 1);
    this.vehicle.setBrake(brakeRear, 2);
    this.vehicle.setBrake(brakeRear, 3);

    // Quadratic aerodynamic drag + deep powder snow resistance
    const dragFactor = 0.0019 + offTrackFactor * 0.0038;
    const vx = this.chassisBody.velocity.x;
    const vy = this.chassisBody.velocity.y;
    const vz = this.chassisBody.velocity.z;
    const dragMag = speedMs * dragFactor * this.chassisBody.mass;
    if (speedMs > 0.1) {
      this.chassisBody.applyForce(
        new CANNON.Vec3(-vx * dragMag, -vy * dragMag * 0.15, -vz * dragMag),
      );
    }

    // Gentle airborne pitch/roll leveling assist so hillcrest jumps land cleanly
    if (this.vehicle.numWheelsOnGround === 0) {
      const pitchError = this.tmpForward.y;
      const rollError = this.tmpRight.y;
      this.chassisBody.torque.x += pitchError * 1400;
      this.chassisBody.torque.z -= rollError * 1600;
      this.chassisBody.angularVelocity.x *= 0.985;
      this.chassisBody.angularVelocity.z *= 0.985;
    }

    // Soft outer mountain bowl containment (keeps car safely inside playable 280x280 arena)
    const radialDist = Math.hypot(
      this.chassisBody.position.x,
      this.chassisBody.position.z,
    );
    if (radialDist > 124) {
      const push = (radialDist - 124) * 3200;
      this.chassisBody.applyForce(
        new CANNON.Vec3(
          -(this.chassisBody.position.x / radialDist) * push,
          0,
          -(this.chassisBody.position.z / radialDist) * push,
        ),
      );
    }

    this.lastIsBraking = isBraking;
    this.world.step(1 / 60, safeDt, 3);

    // Refresh wheel transforms after step
    for (let i = 0; i < 4; i++) {
      this.vehicle.updateWheelTransform(i);
    }

    return this.getTelemetry(input.throttle, offTrackFactor);
  }

  public getTelemetry(throttle = 0, offTrackFactor = 0): VehicleTelemetry {
    this.chassisBody.quaternion.vmult(new CANNON.Vec3(0, 0, 1), this.tmpForward);
    this.chassisBody.quaternion.vmult(new CANNON.Vec3(1, 0, 0), this.tmpRight);
    this.chassisBody.quaternion.vmult(new CANNON.Vec3(0, 1, 0), this.tmpUp);

    const forwardSpeedMs = this.chassisBody.velocity.dot(this.tmpForward);
    // Right speed = velocity · (-tmpRight) because tmpRight is +X (left)
    const lateralSpeedMs = -this.chassisBody.velocity.dot(this.tmpRight);
    const speedMs = Math.hypot(
      this.chassisBody.velocity.x,
      this.chassisBody.velocity.y,
      this.chassisBody.velocity.z,
    );
    const speedKmh = speedMs * 3.6;

    const slipAngleRad =
      Math.hypot(forwardSpeedMs, lateralSpeedMs) > 2.5
        ? Math.atan2(lateralSpeedMs, Math.max(0.5, Math.abs(forwardSpeedMs)))
        : 0;
    const driftAngleDeg = (slipAngleRad * 180) / Math.PI;

    const wheels: WheelVisualState[] = [];
    for (let i = 0; i < 4; i++) {
      const info = this.vehicle.wheelInfos[i];
      const groundContact = Boolean(info.raycastResult.body);
      const wt = info.worldTransform;
      const meta = WHEEL_META[i];
      wheels.push({
        position: { x: wt.position.x, y: wt.position.y, z: wt.position.z },
        quaternion: {
          x: wt.quaternion.x,
          y: wt.quaternion.y,
          z: wt.quaternion.z,
          w: wt.quaternion.w,
        },
        sliding: info.sliding,
        groundContact,
        suspensionLength: info.suspensionLength,
        isFront: meta.isFront,
        side: meta.side,
      });
    }

    const wheelsOnGround = this.vehicle.numWheelsOnGround;
    const isAirborne = wheelsOnGround === 0;
    const isDrifting =
      wheelsOnGround >= 2 && speedKmh > 18 && Math.abs(driftAngleDeg) > 10;

    const slopeDeg = (Math.asin(Math.max(-1, Math.min(1, this.tmpForward.y))) * 180) / Math.PI;
    const { gearLabel, rpmNormalized } = computeGearAndRpm(forwardSpeedMs, throttle);

    // Ensure upright check telemetry stays finite
    const _upDot = this.tmpUp.dot(this.tmpWorldUp);
    void _upDot;

    return {
      speedKmh,
      forwardSpeedMs,
      lateralSpeedMs,
      rpmNormalized,
      gearLabel,
      driftAngleDeg,
      isDrifting,
      isAirborne,
      wheelsOnGround,
      slopeDeg,
      position: {
        x: this.chassisBody.position.x,
        y: this.chassisBody.position.y,
        z: this.chassisBody.position.z,
      },
      quaternion: {
        x: this.chassisBody.quaternion.x,
        y: this.chassisBody.quaternion.y,
        z: this.chassisBody.quaternion.z,
        w: this.chassisBody.quaternion.w,
      },
      velocity: {
        x: this.chassisBody.velocity.x,
        y: this.chassisBody.velocity.y,
        z: this.chassisBody.velocity.z,
      },
      forward: {
        x: this.tmpForward.x,
        y: this.tmpForward.y,
        z: this.tmpForward.z,
      },
      wheels,
      isBraking: this.lastIsBraking,
      offTrackFactor,
    };
  }
}
