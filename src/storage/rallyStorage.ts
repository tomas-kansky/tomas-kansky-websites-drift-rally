import type { CameraMode, MedalTier, RallyStats } from '../types/game';

export const STORAGE_KEY = 'tk-drift-rally:v1';

export const DEFAULT_RALLY_STATS: RallyStats = {
  bestTimeMs: null,
  bestMedal: null,
  bestDriftScore: 0,
  topSpeedKmh: 0,
  longestJumpM: 0,
  completedRuns: 0,
  cameraMode: 'chase',
};

function isValidMedal(value: unknown): value is MedalTier {
  return value === 'gold' || value === 'silver' || value === 'bronze';
}

function isValidCameraMode(value: unknown): value is CameraMode {
  return value === 'chase' || value === 'hood';
}

function toFiniteNonNegative(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

export function loadRallyStats(storage: Storage | null | undefined): RallyStats {
  if (!storage) return { ...DEFAULT_RALLY_STATS };
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RALLY_STATS };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_RALLY_STATS };

    const record = parsed as Record<string, unknown>;
    const rawBestTime = record.bestTimeMs;
    const bestTimeMs =
      typeof rawBestTime === 'number' && Number.isFinite(rawBestTime) && rawBestTime > 0
        ? Math.round(rawBestTime)
        : null;

    return {
      bestTimeMs,
      bestMedal: isValidMedal(record.bestMedal) ? record.bestMedal : null,
      bestDriftScore: Math.round(toFiniteNonNegative(record.bestDriftScore, 0)),
      topSpeedKmh: Math.round(toFiniteNonNegative(record.topSpeedKmh, 0)),
      longestJumpM: Math.round(toFiniteNonNegative(record.longestJumpM, 0) * 10) / 10,
      completedRuns: Math.round(toFiniteNonNegative(record.completedRuns, 0)),
      cameraMode: isValidCameraMode(record.cameraMode) ? record.cameraMode : 'chase',
    };
  } catch {
    return { ...DEFAULT_RALLY_STATS };
  }
}

export function saveRallyStats(
  storage: Storage | null | undefined,
  stats: RallyStats,
): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota or private browsing failures gracefully
  }
}
