import type {
  ControlInput,
  CourseData,
  GameMode,
  MedalTier,
  RallyStats,
  RunStatus,
  SessionSnapshot,
  VehicleTelemetry,
} from '../types/game';

export interface SessionUpdateResult {
  readonly snapshot: SessionSnapshot;
  readonly statsChanged: boolean;
  readonly nextStats: RallyStats;
  readonly gateClearedEvent: number | null;
  readonly runFinishedEvent: boolean;
}

function computeMedal(elapsedMs: number, course: CourseData): MedalTier {
  if (elapsedMs <= course.goldTimeMs) return 'gold';
  if (elapsedMs <= course.silverTimeMs) return 'silver';
  return 'bronze';
}

function medalRank(medal: MedalTier | null): number {
  if (medal === 'gold') return 3;
  if (medal === 'silver') return 2;
  if (medal === 'bronze') return 1;
  return 0;
}

function normalizeAngleDeg(rad: number): number {
  let deg = (rad * 180) / Math.PI;
  while (deg > 180) deg -= 360;
  while (deg < -180) deg += 360;
  return deg;
}

function computeBearingToGate(
  telemetry: VehicleTelemetry,
  targetX: number,
  targetZ: number,
): { readonly distanceM: number; readonly bearingDeg: number } {
  const dx = targetX - telemetry.position.x;
  const dz = targetZ - telemetry.position.z;
  const distanceM = Math.hypot(dx, dz);

  const fLen = Math.hypot(telemetry.forward.x, telemetry.forward.z) || 1;
  const fx = telemetry.forward.x / fLen;
  const fz = telemetry.forward.z / fLen;

  // In right-handed Y-up coordinates:
  // forward = (fx, 0, fz), right = (-fz, 0, fx)
  const rightX = -fz;
  const rightZ = fx;
  const forwardDot = dx * fx + dz * fz;
  const rightDot = dx * rightX + dz * rightZ;

  // 0 deg = straight ahead, +90 deg = right, -90 deg = left
  return {
    distanceM,
    bearingDeg: normalizeAngleDeg(Math.atan2(rightDot, forwardDot)),
  };
}

export function formatRaceTime(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms));
  const minutes = Math.floor(clamped / 60000);
  const seconds = Math.floor((clamped % 60000) / 1000);
  const hundredths = Math.floor((clamped % 1000) / 10);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export function formatMedalLabel(medal: MedalTier): string {
  if (medal === 'gold') return 'Zlatá';
  if (medal === 'silver') return 'Stříbrná';
  return 'Bronzová';
}

export class RallySessionController {
  private readonly course: CourseData;
  private mode: GameMode;
  private status: RunStatus = 'ready';
  private elapsedMs = 0;
  private clearedGates = 0;
  private splitTimesMs: number[] = [];
  private driftScore = 0;
  private driftChainRaw = 0;
  private driftChainTimer = 0;
  private maxSpeedKmh = 0;
  private longestJumpM = 0;
  private medal: MedalTier | null = null;
  private isNewBestTime = false;

  private airStartPos: { x: number; z: number } | null = null;
  private wasAirborne = false;

  private bannerMessage: string | null = null;
  private bannerRemainingMs = 0;

  constructor(course: CourseData, initialMode: GameMode = 'time-attack') {
    this.course = course;
    this.mode = initialMode;
  }

  public getMode(): GameMode {
    return this.mode;
  }

  public getStatus(): RunStatus {
    return this.status;
  }

  public reset(mode: GameMode = this.mode): void {
    this.mode = mode;
    this.status = mode === 'free-roam' ? 'running' : 'ready';
    this.elapsedMs = 0;
    this.clearedGates = 0;
    this.splitTimesMs = [];
    this.driftScore = 0;
    this.driftChainRaw = 0;
    this.driftChainTimer = 0;
    this.maxSpeedKmh = 0;
    this.longestJumpM = 0;
    this.medal = null;
    this.isNewBestTime = false;
    this.airStartPos = null;
    this.wasAirborne = false;
    this.bannerMessage = null;
    this.bannerRemainingMs = 0;
  }

  public triggerBanner(message: string, durationMs = 2200): void {
    this.bannerMessage = message;
    this.bannerRemainingMs = durationMs;
  }

  public update(
    dtSec: number,
    input: ControlInput,
    telemetry: VehicleTelemetry,
    currentStats: RallyStats,
  ): SessionUpdateResult {
    const dtMs = dtSec * 1000;
    let statsChanged = false;
    let nextStats = currentStats;
    let gateClearedEvent: number | null = null;
    let runFinishedEvent = false;

    if (this.bannerRemainingMs > 0) {
      this.bannerRemainingMs = Math.max(0, this.bannerRemainingMs - dtMs);
      if (this.bannerRemainingMs === 0) {
        this.bannerMessage = null;
      }
    }

    // Start clock on first throttle/brake/movement in time-attack mode
    if (this.mode === 'time-attack' && this.status === 'ready') {
      const startedInput = input.throttle > 0.05 || input.brake > 0.05;
      if (startedInput || telemetry.speedKmh > 4) {
        this.status = 'running';
      }
    }

    if (this.status === 'running') {
      this.elapsedMs += dtMs;
    }

    // Track peak speed
    if (telemetry.speedKmh > this.maxSpeedKmh) {
      this.maxSpeedKmh = telemetry.speedKmh;
    }
    if (this.status === 'running' && telemetry.speedKmh > nextStats.topSpeedKmh + 0.5) {
      nextStats = { ...nextStats, topSpeedKmh: Math.round(telemetry.speedKmh) };
      statsChanged = true;
    }

    // Track airborne jumps
    if (telemetry.isAirborne && !this.wasAirborne && telemetry.speedKmh > 18) {
      this.wasAirborne = true;
      this.airStartPos = { x: telemetry.position.x, z: telemetry.position.z };
    } else if (!telemetry.isAirborne && this.wasAirborne) {
      this.wasAirborne = false;
      if (this.airStartPos) {
        const dist = Math.hypot(
          telemetry.position.x - this.airStartPos.x,
          telemetry.position.z - this.airStartPos.z,
        );
        if (dist >= 5.5) {
          if (dist > this.longestJumpM) {
            this.longestJumpM = dist;
          }
          if (dist > nextStats.longestJumpM + 0.1) {
            nextStats = { ...nextStats, longestJumpM: Math.round(dist * 10) / 10 };
            statsChanged = true;
          }
          this.triggerBanner(`SKOK ${dist.toFixed(1)} m`, 1800);
        }
      }
      this.airStartPos = null;
    }

    // Drift combo scoring
    if (this.status !== 'finished') {
      if (telemetry.isDrifting) {
        const angleFactor = Math.min(2.2, Math.abs(telemetry.driftAngleDeg) / 22);
        const speedFactor = Math.min(2.0, telemetry.speedKmh / 55);
        this.driftChainRaw += dtSec * 140 * angleFactor * speedFactor;
        this.driftChainTimer = 1.1;
      } else if (this.driftChainTimer > 0) {
        this.driftChainTimer -= dtSec;
        if (this.driftChainTimer <= 0) {
          const banked = Math.round(this.driftChainRaw);
          if (banked >= 30) {
            this.driftScore += banked;
            if (banked >= 150) {
              this.triggerBanner(`DRIFT KOMBO +${banked} b`, 1600);
            }
            if (this.driftScore > nextStats.bestDriftScore) {
              nextStats = { ...nextStats, bestDriftScore: this.driftScore };
              statsChanged = true;
            }
          }
          this.driftChainRaw = 0;
          this.driftChainTimer = 0;
        }
      }
    }

    // Sequential checkpoint detection in time-attack mode
    if (
      this.mode === 'time-attack' &&
      this.status !== 'finished' &&
      this.clearedGates < this.course.checkpoints.length
    ) {
      const nextGate = this.course.checkpoints[this.clearedGates];
      const dx = telemetry.position.x - nextGate.position.x;
      const dz = telemetry.position.z - nextGate.position.z;
      const horizDist = Math.hypot(dx, dz);
      const dy = Math.abs(telemetry.position.y - nextGate.position.y);

      if (horizDist <= nextGate.triggerRadius && dy <= 7.5) {
        if (this.status === 'ready') {
          this.status = 'running';
        }
        gateClearedEvent = nextGate.index;
        this.clearedGates += 1;
        this.splitTimesMs.push(this.elapsedMs);

        if (this.clearedGates >= this.course.checkpoints.length) {
          // Bank active drift chain on finish line
          if (this.driftChainRaw >= 20) {
            this.driftScore += Math.round(this.driftChainRaw);
            this.driftChainRaw = 0;
            this.driftChainTimer = 0;
          }

          this.status = 'finished';
          this.medal = computeMedal(this.elapsedMs, this.course);
          runFinishedEvent = true;

          const isBest =
            nextStats.bestTimeMs === null || this.elapsedMs < nextStats.bestTimeMs;
          this.isNewBestTime = isBest;

          const updatedBestMedal =
            medalRank(this.medal) > medalRank(nextStats.bestMedal)
              ? this.medal
              : nextStats.bestMedal;

          nextStats = {
            ...nextStats,
            bestTimeMs: isBest ? Math.round(this.elapsedMs) : nextStats.bestTimeMs,
            bestMedal: updatedBestMedal,
            bestDriftScore: Math.max(nextStats.bestDriftScore, this.driftScore),
            topSpeedKmh: Math.max(nextStats.topSpeedKmh, Math.round(this.maxSpeedKmh)),
            longestJumpM: Math.max(
              nextStats.longestJumpM,
              Math.round(this.longestJumpM * 10) / 10,
            ),
            completedRuns: nextStats.completedRuns + 1,
          };
          statsChanged = true;

          this.triggerBanner(
            `CÍL! ${formatMedalLabel(this.medal)} medaile · ${formatRaceTime(this.elapsedMs)}`,
            4000,
          );
        } else {
          this.triggerBanner(
            `Brána ${this.clearedGates}/${this.course.checkpoints.length} · Čistý průjezd!`,
            1800,
          );
        }
      }
    }

    return {
      snapshot: this.getSnapshot(telemetry),
      statsChanged,
      nextStats,
      gateClearedEvent,
      runFinishedEvent,
    };
  }

  public getSnapshot(telemetry: VehicleTelemetry): SessionSnapshot {
    const totalGates = this.course.checkpoints.length;
    const nextGateIndex = Math.min(this.clearedGates, totalGates - 1);
    const gate = this.course.checkpoints[nextGateIndex];
    const bearing = computeBearingToGate(telemetry, gate.position.x, gate.position.z);

    return {
      mode: this.mode,
      status: this.status,
      elapsedMs: this.elapsedMs,
      clearedGates: this.clearedGates,
      totalGates,
      nextGateIndex,
      splitTimesMs: [...this.splitTimesMs],
      driftScore: this.driftScore,
      currentDriftChain: Math.round(this.driftChainRaw),
      maxSpeedKmh: this.maxSpeedKmh,
      longestJumpM: this.longestJumpM,
      medal: this.medal,
      isNewBestTime: this.isNewBestTime,
      nextGateDistanceM: Math.round(bearing.distanceM),
      nextGateBearingDeg: bearing.bearingDeg,
      bannerMessage: this.bannerMessage,
    };
  }
}
