import {
  ArrowUpRight,
  Camera,
  HelpCircle,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import type { CameraMode, GameMode } from '../types/game';

interface HeaderProps {
  readonly mode: GameMode;
  readonly cameraMode: CameraMode;
  readonly isEmbed: boolean;
  readonly onSwitchMode: (mode: GameMode) => void;
  readonly onReset: () => void;
  readonly onToggleCamera: () => void;
  readonly onOpenRecords: () => void;
  readonly onOpenHelp: () => void;
}

export function Header({
  mode,
  cameraMode,
  isEmbed,
  onSwitchMode,
  onReset,
  onToggleCamera,
  onOpenRecords,
  onOpenHelp,
}: HeaderProps) {
  if (isEmbed) {
    return (
      <header className="z-30 flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[#E4E4DE] bg-[#F7F7F5]/95 px-3 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold tracking-tight text-[#111215]">
            <span>DRIFT RALLY</span>
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" />
          </span>
          <div className="inline-flex items-center rounded-full border border-[#E4E4DE] bg-[#FFFFFF] p-0.5">
            <button
              type="button"
              onClick={() => onSwitchMode('time-attack')}
              className={`cursor-pointer rounded-full px-2.5 py-0.5 font-mono text-[10px] font-medium transition-colors ${
                mode === 'time-attack'
                  ? 'bg-[#111215] text-[#F7F7F5]'
                  : 'text-[#525866] hover:text-[#111215]'
              }`}
            >
              Časovka
            </button>
            <button
              type="button"
              onClick={() => onSwitchMode('free-roam')}
              className={`cursor-pointer rounded-full px-2.5 py-0.5 font-mono text-[10px] font-medium transition-colors ${
                mode === 'free-roam'
                  ? 'bg-[#111215] text-[#F7F7F5]'
                  : 'text-[#525866] hover:text-[#111215]'
              }`}
            >
              Volná
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleCamera}
            title="Kamera [C]"
            aria-label="Přepnout kameru"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[#E4E4DE] bg-[#FFFFFF] text-[#111215] hover:border-[#111215]"
          >
            <Camera className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onReset}
            title="Reset [R]"
            aria-label="Resetovat jízdu"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[#E4E4DE] bg-[#FFFFFF] text-[#111215] hover:border-[#111215]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <a
            href="https://rally.tomas-kansky.cz"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-full bg-[#111215] px-2.5 py-1 font-mono text-[10px] font-medium text-[#F7F7F5] transition-colors hover:bg-[#2563EB]"
          >
            <span>Fullscreen</span>
            <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>
      </header>
    );
  }

  return (
    <header className="z-30 shrink-0 border-b border-[#E4E4DE] bg-[#F7F7F5]/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:h-16 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-display text-base font-bold tracking-tight text-[#111215] sm:text-lg">
              <span>DRIFT RALLY</span>
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" />
            </span>
            <span className="hidden rounded-full border border-[#E4E4DE] bg-[#FFFFFF] px-2 py-0.5 font-mono text-[10px] font-medium tracking-wider text-[#525866] uppercase sm:inline-block">
              3D fyzika
            </span>
          </div>

          <a
            href="https://tomas-kansky.cz"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden items-center gap-0.5 font-mono text-[11px] text-[#787F8E] transition-colors hover:text-[#2563EB] md:inline-flex"
          >
            <span>tomas-kansky.cz</span>
            <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>

        {/* Mode toggle */}
        <div
          role="group"
          aria-label="Herní režim"
          className="hidden items-center rounded-full border border-[#E4E4DE] bg-[#FFFFFF] p-0.5 sm:inline-flex"
        >
          <button
            type="button"
            onClick={() => onSwitchMode('time-attack')}
            aria-pressed={mode === 'time-attack'}
            className={`cursor-pointer rounded-full px-3.5 py-1 font-mono text-xs font-medium transition-colors ${
              mode === 'time-attack'
                ? 'bg-[#111215] text-[#F7F7F5]'
                : 'text-[#525866] hover:text-[#111215]'
            }`}
          >
            Časovka · 8 bran
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('free-roam')}
            aria-pressed={mode === 'free-roam'}
            className={`cursor-pointer rounded-full px-3.5 py-1 font-mono text-xs font-medium transition-colors ${
              mode === 'free-roam'
                ? 'bg-[#111215] text-[#F7F7F5]'
                : 'text-[#525866] hover:text-[#111215]'
            }`}
          >
            Volná jízda
          </button>
        </div>

        {/* Action controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleCamera}
            title={`Kamera: ${cameraMode === 'chase' ? 'Chase' : 'Kapota'} [C]`}
            aria-label="Přepnout kameru"
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[#E4E4DE] bg-[#FFFFFF] px-2.5 text-[#111215] transition-colors hover:border-[#111215] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            <Camera className="h-4 w-4" />
            <span className="hidden font-mono text-[11px] font-medium lg:inline">
              {cameraMode === 'chase' ? 'Chase' : 'Kapota'}
            </span>
          </button>
          <button
            type="button"
            onClick={onReset}
            title="Restart [R]"
            aria-label="Restartovat jízdu"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#E4E4DE] bg-[#FFFFFF] text-[#111215] transition-colors hover:border-[#111215] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onOpenRecords}
            title="Rekordy"
            aria-label="Osobní rekordy"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#E4E4DE] bg-[#FFFFFF] text-[#111215] transition-colors hover:border-[#111215] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            <Trophy className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onOpenHelp}
            title="Jak hrát"
            aria-label="Jak hrát"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#E4E4DE] bg-[#FFFFFF] text-[#111215] transition-colors hover:border-[#111215] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
