export type GameMode = 'time-attack' | 'free-roam';

export type CameraMode = 'chase' | 'hood';

export type MedalTier = 'gold' | 'silver' | 'bronze';

export type RunStatus = 'ready' | 'running' | 'finished';

export type GearLabel = 'R' | 'N' | '1' | '2' | '3' | '4' | '5';

export interface Vec3Like {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface QuatLike {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
}

export interface ControlInput {
  /** 0..1 forward throttle */
  readonly throttle: number;
  /** 0..1 brake (or reverse when nearly stopped / moving backwards) */
  readonly brake: number;
  /** -1 = left, +1 = right */
  readonly steer: number;
  /** Rear handbrake for snow drifts */
  readonly handbrake: boolean;
}

export interface CheckpointGate {
  readonly index: number;
  readonly t: number;
  readonly position: Vec3Like;
  readonly forward: { readonly x: number; readonly z: number };
  readonly triggerRadius: number;
}

export interface SceneryProp {
  readonly kind: 'pine' | 'rock';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scale: number;
  readonly rotationY: number;
  readonly colliderRadius: number;
  readonly colliderHeight: number;
}

export interface SpawnPose {
  readonly position: Vec3Like;
  readonly yaw: number;
  readonly quaternion: QuatLike;
}

export interface CourseData {
  readonly spawn: SpawnPose;
  readonly checkpoints: readonly CheckpointGate[];
  readonly scenery: readonly SceneryProp[];
  readonly trackLengthM: number;
  readonly goldTimeMs: number;
  readonly silverTimeMs: number;
}

export interface WheelVisualState {
  readonly position: Vec3Like;
  readonly quaternion: QuatLike;
  readonly sliding: boolean;
  readonly groundContact: boolean;
  readonly suspensionLength: number;
  readonly isFront: boolean;
  readonly side: 'left' | 'right';
}

export interface VehicleTelemetry {
  readonly speedKmh: number;
  readonly forwardSpeedMs: number;
  readonly lateralSpeedMs: number;
  readonly rpmNormalized: number;
  readonly gearLabel: GearLabel;
  readonly driftAngleDeg: number;
  readonly isDrifting: boolean;
  readonly isAirborne: boolean;
  readonly wheelsOnGround: number;
  readonly slopeDeg: number;
  readonly position: Vec3Like;
  readonly quaternion: QuatLike;
  readonly velocity: Vec3Like;
  readonly forward: Vec3Like;
  readonly wheels: readonly WheelVisualState[];
  readonly isBraking: boolean;
  readonly offTrackFactor: number;
}

export interface SessionSnapshot {
  readonly mode: GameMode;
  readonly status: RunStatus;
  readonly elapsedMs: number;
  readonly clearedGates: number;
  readonly totalGates: number;
  readonly nextGateIndex: number;
  readonly splitTimesMs: readonly number[];
  readonly driftScore: number;
  readonly currentDriftChain: number;
  readonly maxSpeedKmh: number;
  readonly longestJumpM: number;
  readonly medal: MedalTier | null;
  readonly isNewBestTime: boolean;
  readonly nextGateDistanceM: number;
  readonly nextGateBearingDeg: number;
  readonly bannerMessage: string | null;
}

export interface RallyStats {
  readonly bestTimeMs: number | null;
  readonly bestMedal: MedalTier | null;
  readonly bestDriftScore: number;
  readonly topSpeedKmh: number;
  readonly longestJumpM: number;
  readonly completedRuns: number;
  readonly cameraMode: CameraMode;
}

export interface HudFrameState {
  readonly telemetry: VehicleTelemetry;
  readonly session: SessionSnapshot;
  readonly stats: RallyStats;
  readonly cameraMode: CameraMode;
}
