import { Check, RotateCcw, Share2, Trophy } from 'lucide-react';
import { useState } from 'react';
import { formatMedalLabel, formatRaceTime } from '../engine/rallySession';
import type { SessionSnapshot } from '../types/game';
import { ModalShell } from './ModalShell';

interface FinishModalProps {
  readonly session: SessionSnapshot;
  readonly onRestart: () => void;
  readonly onFreeRoam: () => void;
  readonly onClose: () => void;
}

export function FinishModal({
  session,
  onRestart,
  onFreeRoam,
  onClose,
}: FinishModalProps) {
  const [copied, setCopied] = useState(false);

  const medal = session.medal ?? 'bronze';
  const medalBadgeStyle =
    medal === 'gold'
      ? 'border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#B45309]'
      : medal === 'silver'
        ? 'border-[#94A3B8]/40 bg-[#94A3B8]/15 text-[#334155]'
        : 'border-[#EA580C]/35 bg-[#EA580C]/10 text-[#C2410C]';

  const handleShare = async () => {
    const text = [
      `Drift Rally 3D — ${formatRaceTime(session.elapsedMs)} (${formatMedalLabel(medal)})`,
      `Brány: ${session.clearedGates}/${session.totalGates} · Drift skóre: ${session.driftScore} b · Max: ${Math.round(session.maxSpeedKmh)} km/h`,
      'https://rally.tomas-kansky.cz',
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <ModalShell
      title="Etapa dokončena"
      eyebrow={session.isNewBestTime ? 'Nový osobní rekord' : 'Výsledek časovky'}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-xl border border-[#E4E4DE] bg-[#F7F7F5] p-4">
          <div>
            <p className="font-mono text-[10px] tracking-wider text-[#787F8E] uppercase">
              Finální čas
            </p>
            <p className="mt-1 font-mono text-3xl font-bold text-[#111215] tabular-nums">
              {formatRaceTime(session.elapsedMs)}
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-xs font-semibold ${medalBadgeStyle}`}
          >
            <Trophy className="h-3.5 w-3.5" />
            <span>{formatMedalLabel(medal)}</span>
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-xl border border-[#E4E4DE] bg-[#FFFFFF] p-3">
            <p className="font-mono text-[10px] text-[#787F8E] uppercase">Drift skóre</p>
            <p className="mt-1 font-mono text-base font-semibold text-[#2563EB] tabular-nums">
              {session.driftScore}
            </p>
          </div>
          <div className="rounded-xl border border-[#E4E4DE] bg-[#FFFFFF] p-3">
            <p className="font-mono text-[10px] text-[#787F8E] uppercase">Max rychlost</p>
            <p className="mt-1 font-mono text-base font-semibold text-[#111215] tabular-nums">
              {Math.round(session.maxSpeedKmh)} km/h
            </p>
          </div>
          <div className="rounded-xl border border-[#E4E4DE] bg-[#FFFFFF] p-3">
            <p className="font-mono text-[10px] text-[#787F8E] uppercase">Nejdelší skok</p>
            <p className="mt-1 font-mono text-base font-semibold text-[#111215] tabular-nums">
              {session.longestJumpM.toFixed(1)} m
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-1 sm:flex-row">
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#111215] px-4 py-2.5 text-sm font-medium text-[#F7F7F5] transition-colors hover:bg-[#2563EB]"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Jet znovu [R]</span>
          </button>
          <button
            type="button"
            onClick={() => {
              void handleShare();
            }}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#D4D4CE] bg-[#FFFFFF] px-4 py-2.5 text-sm font-medium text-[#111215] transition-colors hover:border-[#2563EB] hover:text-[#2563EB]"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" />
                <span>Zkopírováno</span>
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4" />
                <span>Sdílet</span>
              </>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onFreeRoam}
          className="w-full cursor-pointer rounded-full border border-[#E4E4DE] bg-[#F7F7F5] px-4 py-2 text-xs font-medium text-[#525866] transition-colors hover:text-[#111215]"
        >
          Pokračovat ve volné jízdě
        </button>
      </div>
    </ModalShell>
  );
}
