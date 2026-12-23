import { useCallback, useEffect, useState } from 'react';
import { FinishModal } from './components/FinishModal';
import { Header } from './components/Header';
import { HowToPlayModal } from './components/HowToPlayModal';
import { HudOverlay } from './components/HudOverlay';
import { RecordsModal } from './components/RecordsModal';
import { useRallyGame } from './hooks/useRallyGame';
import type { GameMode } from './types/game';

export function App() {
  const {
    mountRef,
    course,
    isEmbed,
    isCanvasFocused,
    setFocusActive,
    hudState,
    webglError,
    resetRun,
    toggleCamera,
    setTouchControl,
  } = useRallyGame();

  const [showHelp, setShowHelp] = useState(false);
  const [showRecords, setShowRecords] = useState(false);
  const [dismissedFinish, setDismissedFinish] = useState(false);

  const sessionStatus = hudState?.session.status;
  useEffect(() => {
    if (sessionStatus !== 'finished') {
      setDismissedFinish(false);
    }
  }, [sessionStatus]);

  const handleSwitchMode = useCallback(
    (mode: GameMode) => {
      setDismissedFinish(false);
      resetRun(mode);
    },
    [resetRun],
  );

  const handleRestart = useCallback(() => {
    setDismissedFinish(false);
    resetRun('time-attack');
  }, [resetRun]);

  const handleFreeRoamAfterFinish = useCallback(() => {
    setDismissedFinish(true);
    resetRun('free-roam');
  }, [resetRun]);

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#F7F7F5] text-[#111215]">
      <Header
        mode={hudState?.session.mode ?? 'time-attack'}
        cameraMode={hudState?.cameraMode ?? 'chase'}
        isEmbed={isEmbed}
        onSwitchMode={handleSwitchMode}
        onReset={() => {
          setDismissedFinish(false);
          resetRun();
        }}
        onToggleCamera={toggleCamera}
        onOpenRecords={() => setShowRecords(true)}
        onOpenHelp={() => setShowHelp(true)}
      />

      <main
        className="relative flex-1 overflow-hidden bg-[#DCE8F7] select-none"
        tabIndex={0}
        onMouseDown={() => setFocusActive(true)}
        onTouchStart={() => setFocusActive(true)}
      >
        <div ref={mountRef} className="h-full w-full" />

        {webglError && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#F7F7F5] p-6 text-center">
            <div className="max-w-sm rounded-2xl border border-[#E4E4DE] bg-[#FFFFFF] p-6 shadow-sm">
              <h1 className="font-display text-lg font-bold text-[#111215]">
                WebGL není dostupné
              </h1>
              <p className="mt-2 text-sm text-[#525866]">{webglError}</p>
            </div>
          </div>
        )}

        {hudState && !webglError && (
          <HudOverlay
            hudState={hudState}
            isEmbed={isEmbed}
            isCanvasFocused={isCanvasFocused}
            onFocusCanvas={() => setFocusActive(true)}
            onTouchControl={setTouchControl}
          />
        )}
      </main>

      {showHelp && <HowToPlayModal onClose={() => setShowHelp(false)} />}

      {showRecords && hudState && (
        <RecordsModal
          stats={hudState.stats}
          goldTimeMs={course.goldTimeMs}
          silverTimeMs={course.silverTimeMs}
          onClose={() => setShowRecords(false)}
        />
      )}

      {hudState &&
        hudState.session.status === 'finished' &&
        !dismissedFinish &&
        !showHelp &&
        !showRecords && (
          <FinishModal
            session={hudState.session}
            onRestart={handleRestart}
            onFreeRoam={handleFreeRoamAfterFinish}
            onClose={() => setDismissedFinish(true)}
          />
        )}
    </div>
  );
}
export default App;
