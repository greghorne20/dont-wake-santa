import './style.css';
import { unlockAudio } from './audio';
import { type Calibration, DEFAULT_CALIBRATION, parseCalibration } from './calibration';
import { config } from './config';
import { enterFullscreenPortrait, isLikelyDesktop, requestWakeLock, suppressGestures } from './platform';
import { hasMotionApi, MotionSensor, requestMotionPermission } from './sensor';
import { loadJSON, saveJSON } from './storage';
import { applyCalibration } from './tuning';
import { calibrateScreen } from './ui/calibrate';
import type { Screen, ScreenHandle } from './ui/dom';
import { errorScreen, type SensorProblem } from './ui/error';
import { practiceScreen } from './ui/practice';
import { titleScreen } from './ui/title';

const root = document.getElementById('app')!;
const debugMode = new URLSearchParams(location.search).has('debug');
const sensor = new MotionSensor();

let saved = loadJSON(config.storageKeys.calibration, parseCalibration);
applyCalibration(saved ?? DEFAULT_CALIBRATION);

let current: ScreenHandle | null = null;
function show(screen: Screen): void {
  current?.destroy();
  root.replaceChildren();
  root.scrollTop = 0;
  current = screen(root);
}

const fail = (problem: SensorProblem) => show(errorScreen(problem));

function showCalibrate(): void {
  show(
    calibrateScreen({
      sensor,
      onDone: (c: Calibration) => {
        saved = c;
        saveJSON(config.storageKeys.calibration, c);
        applyCalibration(c);
        showPractice();
      },
      onSkip: () => {
        applyCalibration(saved ?? DEFAULT_CALIBRATION);
        showPractice();
      },
    }),
  );
}

function showPractice(): void {
  show(practiceScreen({ sensor, onRecalibrate: showCalibrate }));
}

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
    if (saved) showPractice();
    else showCalibrate();
  });
}

suppressGestures();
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
