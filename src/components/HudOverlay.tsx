import { ArrowUp, ChevronLeft, ChevronRight, Flag, Play } from 'lucide-react';
import type { PointerEvent } from 'react';
import { formatRaceTime } from '../engine/rallySession';
import type { TouchControlKey } from '../hooks/useRallyGame';
import type { HudFrameState } from '../types/game';

interface HudOverlayProps {
  readonly hudState: HudFrameState;
  readonly isEmbed: boolean;
  readonly isCanvasFocused: boolean;
  readonly onFocusCanvas: () => void;
  readonly onTouchControl: (key: TouchControlKey, pressed: boolean) => void;
}

function bindTouchHandlers(
  key: TouchControlKey,
  onTouchControl: (key: TouchControlKey, pressed: boolean) => void,
) {
  return {
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      onTouchControl(key, true);
    },
    onPointerUp: () => onTouchControl(key, false),
    onPointerCancel: () => onTouchControl(key, false),
    onPointerLeave: () => onTouchControl(key, false),
  };
}

export function HudOverlay({
  hudState,
  isEmbed,
  isCanvasFocused,
  onFocusCanvas,
  onTouchControl,
}: HudOverlayProps) {
  const { telemetry, session, stats } = hudState;
  const isTimeAttack = session.mode === 'time-attack';
  const showStartHint = isTimeAttack && session.status === 'ready' && isCanvasFocused;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* Top row: Timer / Gates / Drift Score + Compass */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-left telemetry card */}
        <div className="rounded-xl border border-[#E4E4DE]/90 bg-[#FFFFFF]/88 px-3 py-2.5 shadow-sm backdrop-blur-md sm:px-4">
          {isTimeAttack ? (
            <>
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-xl font-bold text-[#111215] tabular-nums sm:text-2xl">
                  {formatRaceTime(session.elapsedMs)}
                </span>
                {stats.bestTimeMs !== null && (
                  <span className="hidden font-mono text-[10px] text-[#787F8E] tabular-nums sm:inline">
                    PB {formatRaceTime(stats.bestTimeMs)}
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex items-center gap-1">
                {Array.from({ length: session.totalGates }).map((_, idx) => {
                  const cleared = idx < session.clearedGates;
                  const active = idx === session.clearedGates && session.status !== 'finished';
                  return (
                    <span
                      key={idx}
                      className={`h-1.5 w-3.5 rounded-full transition-colors ${
                        cleared
                          ? 'bg-[#2563EB]'
                          : active
                            ? 'bg-[#F59E0B]'
                            : 'bg-[#D4D4CE]'
                      }`}
                    />
                  );
                })}
                <span className="ml-1.5 font-mono text-[10px] font-medium text-[#525866] tabular-nums">
                  {session.clearedGates}/{session.totalGates}
                </span>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Flag className="h-3.5 w-3.5 text-[#2563EB]" />
              <span className="font-mono text-xs font-semibold text-[#111215]">
                Volná jízda
              </span>
            </div>
          )}

          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] font-medium text-[#525866] tabular-nums">
              DRIFT {session.driftScore} b
            </span>
            {session.currentDriftChain >= 15 && (
              <span className="rounded-full bg-[#2563EB]/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#2563EB] tabular-nums">
                +{session.currentDriftChain}
              </span>
            )}
            {telemetry.isAirborne && (
              <span className="rounded-full bg-[#F59E0B]/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#B45309]">
                VZDUCH
              </span>
            )}
          </div>
        </div>

        {/* Top-center directional compass to active golden gate */}
        {isTimeAttack && session.status !== 'finished' && (
          <div className="hidden items-center gap-2 rounded-full border border-[#E4E4DE]/90 bg-[#FFFFFF]/88 px-3.5 py-2 shadow-sm backdrop-blur-md sm:flex">
            <span
              className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#F59E0B]/18 text-[#B45309]"
              style={{
                transform: `rotate(${session.nextGateBearingDeg.toFixed(1)}deg)`,
              }}
            >
              <ArrowUp className="h-3.5 w-3.5 stroke-[2.5]" />
            </span>
            <span className="font-mono text-xs font-semibold text-[#111215] tabular-nums">
              Brána {session.nextGateIndex + 1} · {session.nextGateDistanceM} m
            </span>
          </div>
        )}

        {/* Top-right compact badge on mobile for gate distance */}
        {isTimeAttack && session.status !== 'finished' && (
          <div className="flex items-center gap-1.5 rounded-full border border-[#E4E4DE]/90 bg-[#FFFFFF]/88 px-2.5 py-1.5 shadow-sm backdrop-blur-md sm:hidden">
            <span
              className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#F59E0B]/18 text-[#B45309]"
              style={{
                transform: `rotate(${session.nextGateBearingDeg.toFixed(1)}deg)`,
              }}
            >
              <ArrowUp className="h-3 w-3 stroke-[2.5]" />
            </span>
            <span className="font-mono text-[11px] font-semibold text-[#111215] tabular-nums">
              {session.nextGateDistanceM} m
            </span>
          </div>
        )}
      </div>

      {/* Center dynamic toast / ready hint / embed focus gate */}
      <div className="flex flex-col items-center justify-center gap-2">
        {isEmbed && !isCanvasFocused && (
          <button
            type="button"
            onClick={onFocusCanvas}
            className="pointer-events-auto inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#111215]/15 bg-[#111215]/90 px-5 py-3 font-display text-sm font-semibold text-[#F7F7F5] shadow-xl backdrop-blur-md transition-transform hover:scale-[1.03] hover:bg-[#2563EB]"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Klikni pro řízení · WASD / Šipky + Space</span>
          </button>
        )}

        {session.bannerMessage && (
          <div className="rounded-full border border-[#E4E4DE] bg-[#111215]/88 px-4 py-1.5 font-mono text-xs font-semibold text-[#F7F7F5] shadow-lg backdrop-blur-md">
            {session.bannerMessage}
          </div>
        )}

        {showStartHint && !session.bannerMessage && (
          <div className="rounded-full border border-[#E4E4DE]/90 bg-[#FFFFFF]/88 px-4 py-1.5 font-mono text-xs text-[#525866] shadow-sm backdrop-blur-md">
            Stiskni <kbd className="font-semibold text-[#111215]">W</kbd> nebo{' '}
            <kbd className="font-semibold text-[#111215]">↑</kbd> a časovač se spustí
          </div>
        )}
      </div>

      {/* Bottom row: Controls legend / Touch pads + Speedometer */}
      <div className="flex items-end justify-between gap-2">
        {/* Desktop key legend */}
        <div className="hidden items-center gap-2 rounded-xl border border-[#E4E4DE]/90 bg-[#FFFFFF]/85 px-3 py-2 font-mono text-[10px] text-[#525866] shadow-sm backdrop-blur-md md:flex">
          <span>
            <kbd className="rounded border border-[#D4D4CE] bg-[#F7F7F5] px-1.5 py-0.5 text-[#111215]">
              WASD / ↑↓←→
            </kbd>{' '}
            jízda
          </span>
          <span className="text-[#D4D4CE]">·</span>
          <span>
            <kbd className="rounded border border-[#D4D4CE] bg-[#F7F7F5] px-1.5 py-0.5 text-[#111215]">
              Space
            </kbd>{' '}
            drift
          </span>
          <span className="text-[#D4D4CE]">·</span>
          <span>
            <kbd className="rounded border border-[#D4D4CE] bg-[#F7F7F5] px-1.5 py-0.5 text-[#111215]">
              C
            </kbd>{' '}
            kamera
          </span>
          <span className="text-[#D4D4CE]">·</span>
          <span>
            <kbd className="rounded border border-[#D4D4CE] bg-[#F7F7F5] px-1.5 py-0.5 text-[#111215]">
              R
            </kbd>{' '}
            reset
          </span>
        </div>

        {/* Touch steering buttons (mobile / narrow viewports) */}
        <div className="pointer-events-auto flex items-center gap-1.5 md:hidden">
          <button
            type="button"
            aria-label="Zatočit vlevo"
            className="flex h-12 w-12 touch-none items-center justify-center rounded-xl border border-[#E4E4DE] bg-[#FFFFFF]/85 text-[#111215] shadow-sm backdrop-blur-md active:bg-[#2563EB] active:text-white"
            {...bindTouchHandlers('left', onTouchControl)}
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <button
            type="button"
            aria-label="Zatočit vpravo"
            className="flex h-12 w-12 touch-none items-center justify-center rounded-xl border border-[#E4E4DE] bg-[#FFFFFF]/85 text-[#111215] shadow-sm backdrop-blur-md active:bg-[#2563EB] active:text-white"
            {...bindTouchHandlers('right', onTouchControl)}
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </div>

        {/* Right side: Touch pedals (mobile) + Speedometer */}
        <div className="flex items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5 md:hidden">
            <button
              type="button"
              aria-label="Ruční brzda / Drift"
              className="flex h-12 touch-none items-center justify-center rounded-xl border border-[#E4E4DE] bg-[#FFFFFF]/85 px-2.5 font-mono text-[10px] font-semibold text-[#111215] shadow-sm backdrop-blur-md active:bg-[#F59E0B] active:text-white"
              {...bindTouchHandlers('handbrake', onTouchControl)}
            >
              DRIFT
            </button>
            <button
              type="button"
              aria-label="Brzda / Zpátečka"
              className="flex h-12 touch-none items-center justify-center rounded-xl border border-[#E4E4DE] bg-[#FFFFFF]/85 px-3 font-mono text-[10px] font-semibold text-[#111215] shadow-sm backdrop-blur-md active:bg-[#DC2626] active:text-white"
              {...bindTouchHandlers('brake', onTouchControl)}
            >
              BRZ
            </button>
            <button
              type="button"
              aria-label="Plyn"
              className="flex h-12 touch-none items-center justify-center rounded-xl border border-[#111215]/10 bg-[#111215]/90 px-3.5 font-mono text-[10px] font-semibold text-[#F7F7F5] shadow-sm backdrop-blur-md active:bg-[#2563EB]"
              {...bindTouchHandlers('throttle', onTouchControl)}
            >
              PLYN
            </button>
          </div>

          {/* Speedometer & Gear card */}
          <div className="min-w-[116px] rounded-xl border border-[#E4E4DE]/90 bg-[#FFFFFF]/88 px-3.5 py-2 shadow-sm backdrop-blur-md sm:min-w-[138px]">
            <div className="flex items-end justify-between gap-2">
              <div className="flex items-baseline gap-1">
                <span className="font-mono text-2xl leading-none font-bold text-[#111215] tabular-nums sm:text-3xl">
                  {Math.round(telemetry.speedKmh)}
                </span>
                <span className="font-mono text-[10px] text-[#787F8E]">km/h</span>
              </div>
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#111215] font-mono text-xs font-bold text-[#F7F7F5]">
                {telemetry.gearLabel}
              </span>
            </div>

            {/* RPM bar */}
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E4E4DE]">
              <div
                className="h-full rounded-full transition-[width] duration-75"
                style={{
                  width: `${Math.round(telemetry.rpmNormalized * 100)}%`,
                  backgroundColor:
                    telemetry.rpmNormalized > 0.85 ? '#EA580C' : '#2563EB',
                }}
              />
            </div>

            <div className="mt-1 flex items-center justify-between font-mono text-[9px] text-[#787F8E] tabular-nums">
              <span>AWD</span>
              <span>
                {telemetry.isDrifting
                  ? `SMYK ${Math.round(Math.abs(telemetry.driftAngleDeg))}°`
                  : `SKLON ${Math.round(telemetry.slopeDeg)}°`}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
