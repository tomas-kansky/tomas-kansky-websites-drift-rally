import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createCourseData } from '../engine/course';
import { RallyPhysicsWorld } from '../engine/physicsWorld';
import { RallySessionController } from '../engine/rallySession';
import { SnowRallyRenderer } from '../renderer/SnowRallyRenderer';
import { loadRallyStats, saveRallyStats } from '../storage/rallyStorage';
import type {
  CameraMode,
  ControlInput,
  GameMode,
  HudFrameState,
  RallyStats,
} from '../types/game';

export type TouchControlKey = 'throttle' | 'brake' | 'left' | 'right' | 'handbrake';

function detectEmbedMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (new URLSearchParams(window.location.search).get('embed') === '1') return true;
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function useRallyGame() {
  const course = useMemo(() => createCourseData(), []);
  const isEmbed = useMemo(() => detectEmbedMode(), []);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const physicsRef = useRef<RallyPhysicsWorld | null>(null);
  const sessionRef = useRef<RallySessionController | null>(null);
  const rendererRef = useRef<SnowRallyRenderer | null>(null);
  const statsRef = useRef<RallyStats>(loadRallyStats(typeof window !== 'undefined' ? window.localStorage : null));
  const cameraModeRef = useRef<CameraMode>(statsRef.current.cameraMode);

  const keysRef = useRef<Set<string>>(new Set());
  const touchRef = useRef<Record<TouchControlKey, boolean>>({
    throttle: false,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
  });

  const [isCanvasFocused, setIsCanvasFocused] = useState(!isEmbed);
  const isCanvasFocusedRef = useRef(!isEmbed);

  const [hudState, setHudState] = useState<HudFrameState | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const setFocusActive = useCallback((active: boolean) => {
    isCanvasFocusedRef.current = active;
    setIsCanvasFocused(active);
    if (!active) {
      keysRef.current.clear();
    }
  }, []);

  const resetRun = useCallback((targetMode?: GameMode) => {
    const physics = physicsRef.current;
    const session = sessionRef.current;
    const renderer = rendererRef.current;
    if (!physics || !session) return;

    const nextMode = targetMode ?? session.getMode();
    physics.resetVehicle(course.spawn);
    session.reset(nextMode);
    renderer?.resetEffects();
    const telemetry = physics.getTelemetry(0, 0);
    setHudState({
      telemetry,
      session: session.getSnapshot(telemetry),
      stats: statsRef.current,
      cameraMode: cameraModeRef.current,
    });
  }, [course]);

  const toggleCamera = useCallback(() => {
    const next: CameraMode = cameraModeRef.current === 'chase' ? 'hood' : 'chase';
    cameraModeRef.current = next;
    statsRef.current = { ...statsRef.current, cameraMode: next };
    saveRallyStats(window.localStorage, statsRef.current);
    const physics = physicsRef.current;
    const session = sessionRef.current;
    if (physics && session) {
      const telemetry = physics.getTelemetry(0, 0);
      setHudState({
        telemetry,
        session: session.getSnapshot(telemetry),
        stats: statsRef.current,
        cameraMode: next,
      });
    }
  }, []);

  const setTouchControl = useCallback((key: TouchControlKey, pressed: boolean) => {
    touchRef.current[key] = pressed;
  }, []);

  const readInput = useCallback((): ControlInput => {
    const keys = keysRef.current;
    const touch = touchRef.current;

    const throttle =
      keys.has('KeyW') || keys.has('ArrowUp') || touch.throttle ? 1 : 0;
    const brake =
      keys.has('KeyS') || keys.has('ArrowDown') || touch.brake ? 1 : 0;
    const left = keys.has('KeyA') || keys.has('ArrowLeft') || touch.left ? 1 : 0;
    const right = keys.has('KeyD') || keys.has('ArrowRight') || touch.right ? 1 : 0;
    const handbrake = keys.has('Space') || touch.handbrake;

    return {
      throttle,
      brake,
      steer: right - left,
      handbrake,
    };
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const physics = new RallyPhysicsWorld(course);
    const session = new RallySessionController(course, 'time-attack');
    physicsRef.current = physics;
    sessionRef.current = session;

    let renderer: SnowRallyRenderer;
    try {
      renderer = new SnowRallyRenderer(container, course, physics.heightfieldMatrix);
      rendererRef.current = renderer;
    } catch {
      setWebglError(
        'Prohlížeč nepovolil inicializaci WebGL 3D scény. Zkus prosím hardwarovou akceleraci nebo jiný prohlížeč.',
      );
      return;
    }

    const initialTelemetry = physics.getTelemetry(0, 0);
    setHudState({
      telemetry: initialTelemetry,
      session: session.getSnapshot(initialTelemetry),
      stats: statsRef.current,
      cameraMode: cameraModeRef.current,
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const isDriveKey =
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space' ||
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD';

      if (isEmbed && !isCanvasFocusedRef.current && isDriveKey) {
        return;
      }

      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }

      if (e.repeat) {
        keysRef.current.add(code);
        return;
      }

      if (code === 'KeyR') {
        resetRun();
        return;
      }
      if (code === 'KeyC') {
        toggleCamera();
        return;
      }

      keysRef.current.add(code);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const handleWindowBlur = () => {
      keysRef.current.clear();
      touchRef.current = {
        throttle: false,
        brake: false,
        left: false,
        right: false,
        handbrake: false,
      };
      if (isEmbed) {
        setFocusActive(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);

    let rafId = 0;
    let lastTimeMs = performance.now();
    let elapsedSec = 0;
    let lastHudPushMs = 0;

    const tick = (nowMs: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dtSec = Math.min((nowMs - lastTimeMs) / 1000, 0.05);
      lastTimeMs = nowMs;
      elapsedSec += dtSec;

      const input = readInput();
      const telemetry = physics.step(dtSec, input);
      const update = session.update(dtSec, input, telemetry, statsRef.current);

      if (update.statsChanged) {
        statsRef.current = update.nextStats;
        saveRallyStats(window.localStorage, statsRef.current);
      }

      renderer.render(
        dtSec,
        elapsedSec,
        telemetry,
        cameraModeRef.current,
        update.snapshot.nextGateIndex,
        update.snapshot.clearedGates,
        update.snapshot.mode === 'free-roam',
      );

      // Push HUD snapshots at ~24 Hz (or immediately on gate clear / run finish)
      if (
        nowMs - lastHudPushMs >= 42 ||
        update.gateClearedEvent !== null ||
        update.runFinishedEvent
      ) {
        lastHudPushMs = nowMs;
        setHudState({
          telemetry,
          session: update.snapshot,
          stats: statsRef.current,
          cameraMode: cameraModeRef.current,
        });
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
      renderer.dispose();
      rendererRef.current = null;
      physicsRef.current = null;
      sessionRef.current = null;
    };
  }, [course, isEmbed, readInput, resetRun, setFocusActive, toggleCamera]);

  return {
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
  };
}
