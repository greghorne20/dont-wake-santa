import './style.css';
import { unlockAudio } from './audio';
import { type Calibration, DEFAULT_CALIBRATION, parseCalibration } from './calibration';
import { config } from './config';
import { type Action, cleanNames, type GameState, newGame, playerName, sensitivity, step } from './game';
import { enterFullscreenPortrait, isIOS, isLikelyDesktop, requestWakeLock, suppressGestures } from './platform';
import { hasMotionApi, MotionSensor, requestMotionPermission } from './sensor';
import { loadJSON, saveJSON } from './storage';
import { applyCalibration } from './tuning';
import { calibrateScreen } from './ui/calibrate';
import type { Screen, ScreenHandle } from './ui/dom';
import { errorScreen, type SensorProblem } from './ui/error';
import { passingScreen } from './ui/passing';
import { setupScreen } from './ui/setup';
import { titleScreen } from './ui/title';
import { caughtScreen } from './ui/caught';
import { instructionScreen } from './ui/instruction';
import { mountMuteButton } from './ui/mute';
import { readyScreen } from './ui/ready';
import { mountScene } from './ui/scene';
import { winnerScreen } from './ui/winner';
import { wokeScreen } from './ui/woke';

const root = document.getElementById('app')!;
const debugMode = new URLSearchParams(location.search).has('debug');
const sensor = new MotionSensor();
const rng = Math.random;

let saved = loadJSON(config.storageKeys.calibration, parseCalibration);
applyCalibration(saved ?? DEFAULT_CALIBRATION);

const parseNames = (v: unknown) => (Array.isArray(v) ? cleanNames(v.filter((n) => typeof n === 'string')) : null);
let names: string[] = loadJSON(config.storageKeys.players, parseNames) ?? [];
let game: GameState | null = null;

let current: ScreenHandle | null = null;
let shownAt = 0;
function show(screen: Screen): void {
  current?.destroy();
  current = null;
  root.replaceChildren();
  root.scrollTop = 0;
  shownAt = performance.now();
  current = screen(root);
}

// Buttons on consecutive screens share a spot, so ignore taps right after a screen
// change: a double tap, or lifting a finger after "Got him", must not press the next one.
const TAP_GUARD_MS = 450;
for (const type of ['click', 'pointerdown'] as const) {
  root.addEventListener(
    type,
    (e) => {
      if (performance.now() - shownAt < TAP_GUARD_MS) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    { capture: true },
  );
}

const fail = (problem: SensorProblem) => {
  game = null;
  show(errorScreen(problem));
};

// ---- Setup and calibration ----

function showSetup(): void {
  game = null;
  show(
    setupScreen({
      names,
      ios: isIOS(),
      calibrated: saved !== null,
      onContinue: (n) => {
        setNames(n);
        if (saved) startGame();
        else showCalibrate(startGame);
      },
      onRecalibrate: (n) => {
        setNames(n);
        showCalibrate(showSetup);
      },
    }),
  );
}

function setNames(n: string[]): void {
  names = n;
  saveJSON(config.storageKeys.players, names);
}

function showCalibrate(next: () => void): void {
  show(
    calibrateScreen({
      sensor,
      onDone: (c: Calibration) => {
        saved = c;
        saveJSON(config.storageKeys.calibration, c);
        applyCalibration(c);
        next();
      },
      onSkip: () => {
        applyCalibration(saved ?? DEFAULT_CALIBRATION);
        next();
      },
    }),
  );
}

// ---- Game ----

function startGame(): void {
  game = newGame(names, rng);
  render();
}

function dispatch(a: Action): void {
  if (!game) return;
  const next = step(game, a, rng);
  if (next === game) return;
  game = next;
  render();
}

function render(): void {
  const s = game;
  if (!s) return;
  switch (s.phase) {
    case 'ready':
      return show(readyScreen(s, () => dispatch({ type: 'showInstruction' })));
    case 'instruction':
      return show(
        instructionScreen(s, {
          skip: () => dispatch({ type: 'skip' }),
          go: () => dispatch({ type: 'go' }),
        }),
      );
    case 'passing':
      return show(
        passingScreen({
          sensor,
          receiver: playerName(s, s.receiver),
          lapMultiplier: sensitivity(s),
          onCaught: () => dispatch({ type: 'caught' }),
          onWoke: (reason) => dispatch({ type: 'woke', reason }),
          onCancel: () => dispatch({ type: 'cancel' }),
        }),
      );
    case 'caught':
      return show(caughtScreen(s, () => dispatch({ type: 'continue' })));
    case 'woke':
      return show(wokeScreen(s, () => dispatch({ type: 'continue' })));
    case 'winner':
      return show(winnerScreen(s, { playAgain: startGame, changePlayers: showSetup }));
  }
}

// ---- Start ----

/** The Start tap. Permission and audio unlock must happen before any await. */
function handleStart(): void {
  if (!window.isSecureContext) return fail('insecure');
  const permission = requestMotionPermission();
  unlockAudio();
  enterFullscreenPortrait();
  void requestWakeLock();
  if (!hasMotionApi()) return fail('unavailable');
  sensor.start();

  void permission.then(async (p) => {
    if (p === 'denied') return fail('denied');
    const ok = await sensor.waitForUsable(config.sensor.firstReadingTimeoutMs);
    if (!ok) return fail('unavailable');
    showSetup();
  });
}

suppressGestures();
mountScene();
mountMuteButton();
show(titleScreen({ desktop: isLikelyDesktop(), allowDesktop: debugMode, onStart: handleStart }));

if (debugMode) {
  void import('./debug').then(({ mountDebug }) =>
    mountDebug({
      sensor,
      getMeter: () => current?.meter?.() ?? null,
      forceCaught: () => current?.forceCaught?.(),
      forceWoke: () => current?.forceWoke?.(),
      forceUnavailable: () => {
        sensor.forceUnavailable(true);
        fail('unavailable');
      },
    }),
  );
}
