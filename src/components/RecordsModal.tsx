import { formatMedalLabel, formatRaceTime } from '../engine/rallySession';
import type { RallyStats } from '../types/game';
import { ModalShell } from './ModalShell';

interface RecordsModalProps {
  readonly stats: RallyStats;
  readonly goldTimeMs: number;
  readonly silverTimeMs: number;
  readonly onClose: () => void;
}

export function RecordsModal({
  stats,
  goldTimeMs,
  silverTimeMs,
  onClose,
}: RecordsModalProps) {
  return (
    <ModalShell title="Osobní rekordy" eyebrow="Statistiky" onClose={onClose}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-[#E4E4DE] bg-[#F7F7F5] p-3.5">
            <p className="font-mono text-[10px] tracking-wider text-[#787F8E] uppercase">
              Nejlepší čas
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-[#111215] tabular-nums">
              {stats.bestTimeMs !== null ? formatRaceTime(stats.bestTimeMs) : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-[#E4E4DE] bg-[#F7F7F5] p-3.5">
            <p className="font-mono text-[10px] tracking-wider text-[#787F8E] uppercase">
              Nejlepší medaile
            </p>
            <p className="mt-1 font-display text-lg font-semibold text-[#111215]">
              {stats.bestMedal ? formatMedalLabel(stats.bestMedal) : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-[#E4E4DE] bg-[#F7F7F5] p-3.5">
            <p className="font-mono text-[10px] tracking-wider text-[#787F8E] uppercase">
              Nejlepší drift skóre
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-[#2563EB] tabular-nums">
              {stats.bestDriftScore} b
            </p>
          </div>
          <div className="rounded-xl border border-[#E4E4DE] bg-[#F7F7F5] p-3.5">
            <p className="font-mono text-[10px] tracking-wider text-[#787F8E] uppercase">
              Max. rychlost
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-[#111215] tabular-nums">
              {stats.topSpeedKmh} km/h
            </p>
          </div>
          <div className="rounded-xl border border-[#E4E4DE] bg-[#F7F7F5] p-3.5">
            <p className="font-mono text-[10px] tracking-wider text-[#787F8E] uppercase">
              Nejdelší skok
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-[#111215] tabular-nums">
              {stats.longestJumpM.toFixed(1)} m
            </p>
          </div>
          <div className="rounded-xl border border-[#E4E4DE] bg-[#F7F7F5] p-3.5">
            <p className="font-mono text-[10px] tracking-wider text-[#787F8E] uppercase">
              Dokončené jízdy
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-[#111215] tabular-nums">
              {stats.completedRuns}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-[#E4E4DE] bg-[#FFFFFF] p-3.5 text-xs text-[#525866]">
          <p className="font-mono text-[10px] tracking-wider text-[#787F8E] uppercase">
            Cílové časy pro medaile
          </p>
          <div className="mt-2 flex items-center justify-between font-mono tabular-nums">
            <span className="text-[#B45309]">Zlatá ≤ {formatRaceTime(goldTimeMs)}</span>
            <span className="text-[#525866]">Stříbrná ≤ {formatRaceTime(silverTimeMs)}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full cursor-pointer rounded-full bg-[#111215] px-4 py-2.5 text-sm font-medium text-[#F7F7F5] transition-colors hover:bg-[#2563EB]"
        >
          Zavřít
        </button>
      </div>
    </ModalShell>
  );
}
