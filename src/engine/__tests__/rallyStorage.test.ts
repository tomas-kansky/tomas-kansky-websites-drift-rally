import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RALLY_STATS,
  loadRallyStats,
  saveRallyStats,
  STORAGE_KEY,
} from '../../storage/rallyStorage';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe('rallyStorage', () => {
  it('returns default stats when storage is unavailable or empty', () => {
    expect(loadRallyStats(null)).toEqual(DEFAULT_RALLY_STATS);
    const storage = createMemoryStorage();
    expect(loadRallyStats(storage)).toEqual(DEFAULT_RALLY_STATS);
  });

  it('persists and restores valid rally stats', () => {
    const storage = createMemoryStorage();
    const saved = {
      bestTimeMs: 31450,
      bestMedal: 'gold' as const,
      bestDriftScore: 1420,
      topSpeedKmh: 128,
      longestJumpM: 21.4,
      completedRuns: 4,
      cameraMode: 'hood' as const,
    };

    saveRallyStats(storage, saved);
    expect(loadRallyStats(storage)).toEqual(saved);
  });

  it('falls back safely on corrupted JSON or invalid field types', () => {
    const storage = createMemoryStorage();
    storage.setItem(STORAGE_KEY, '{not-valid-json');
    expect(loadRallyStats(storage)).toEqual(DEFAULT_RALLY_STATS);

    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        bestTimeMs: -120,
        bestMedal: 'platinum',
        bestDriftScore: 'bad',
        topSpeedKmh: 99,
        longestJumpM: -5,
        completedRuns: 2,
        cameraMode: 'drone',
      }),
    );
    expect(loadRallyStats(storage)).toEqual({
      bestTimeMs: null,
      bestMedal: null,
      bestDriftScore: 0,
      topSpeedKmh: 99,
      longestJumpM: 0,
      completedRuns: 2,
      cameraMode: 'chase',
    });
  });
});
