import './styles.css';
import { AudioController } from './audio/AudioController';
import { AssetStore } from './engine/AssetLoader';
import { LevelEngine } from './engine/LevelEngine';
import { SessionStore } from './state/SessionStore';
import { OverlayManager } from './ui/OverlayManager';

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const overlayRoot = document.getElementById('overlay-root') as HTMLElement;
  const hudControls = document.getElementById('hud-controls') as HTMLElement;
  const touchControls = document.getElementById('touch-controls') as HTMLElement;
  const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
  const btnPause = document.getElementById('btn-pause') as HTMLButtonElement;
  const btnFullscreen = document.getElementById('btn-fullscreen') as HTMLButtonElement;
  const rotateOverlay = document.getElementById('rotate-overlay') as HTMLElement;
  const rotateDismiss = document.getElementById('rotate-dismiss') as HTMLButtonElement;

  const store = new SessionStore();
  const audio = new AudioController();
  const assets = new AssetStore();
  let engine: LevelEngine | null = null;
  let quizInterval: number | null = null;

  let sawTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  let portraitDismissed = false;
  let pausedByRotate = false;

  const isTouchViewport = (): boolean =>
    sawTouch || window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 920;

  const isPortraitMobile = (): boolean => {
    const portrait = window.innerHeight > window.innerWidth;
    if (!portrait) return false;
    return window.innerWidth <= 900 && (sawTouch || window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 640);
  };

  const syncResponsiveUI = (): void => {
    const inAdventure = store.scene === 'adventure';
    const showTouch = inAdventure && isTouchViewport();
    hudControls.classList.toggle('hidden', !inAdventure);
    touchControls.classList.toggle('hidden', !showTouch);

    // Show fullscreen button on devices that support it (helpful on Android/tablet browsers)
    const canFullscreen =
      typeof document.documentElement.requestFullscreen === 'function' && isTouchViewport();
    btnFullscreen.classList.toggle('hidden', !canFullscreen);

    // Portrait rotate-phone prompt
    const portraitNow = isPortraitMobile();
    if (!portraitNow) {
      portraitDismissed = false;
      rotateOverlay.classList.remove('is-visible');
      if (pausedByRotate) {
        pausedByRotate = false;
        if (store.scene === 'paused') {
          store.setScene('adventure');
        }
      }
    } else if (!portraitDismissed) {
      rotateOverlay.classList.add('is-visible');
      engine?.clearInputs();
      if (store.scene === 'adventure') {
        pausedByRotate = true;
        store.setScene('paused');
      }
    } else {
      rotateOverlay.classList.remove('is-visible');
    }
  };

  const stopQuizTimer = (): void => {
    if (quizInterval !== null) {
      window.clearInterval(quizInterval);
      quizInterval = null;
    }
  };

  const startQuizTimer = (): void => {
    stopQuizTimer();
    quizInterval = window.setInterval(() => {
      if (document.hidden || store.scene !== 'quiz' || rotateOverlay.classList.contains('is-visible')) {
        return;
      }
      const ended = store.tickQuizTimer();
      if (ended) {
        stopQuizTimer();
        overlays.clearQuizTimers();
      } else {
        overlays.updateQuizTimerDisplay();
      }
    }, 1000);
  };

  const overlays = new OverlayManager(overlayRoot, store, audio, {
    onStartAdventure: () => {
      stopQuizTimer();
      overlays.clearQuizTimers();
      store.startNewAdventure();
      engine?.loadLevel(1);
      audio.setAmbient('adventure');
    },
    onEnterLevel: (levelId) => {
      engine?.loadLevel(levelId);
      audio.setAmbient('adventure');
    },
    onRestartCurrentLevel: () => {
      store.respawnCurrentLevel();
      store.setScene('adventure');
      engine?.loadLevel(store.currentLevel);
    },
    onResumeGame: () => {
      pausedByRotate = false;
      store.setScene('adventure');
    },
    onStartQuiz: () => {
      overlays.clearQuizTimers();
      if (store.startQuiz()) {
        audio.setAmbient('quiz');
        startQuizTimer();
      }
    },
    onReturnHome: () => {
      stopQuizTimer();
      overlays.clearQuizTimers();
      pausedByRotate = false;
      engine?.clearInputs();
      store.setScene('home');
      audio.setAmbient('home');
    },
    onToggleMute: () => {
      const muted = audio.toggleMute();
      store.audioMuted = muted;
      btnMute.textContent = muted ? '🔇' : '🔊';
    },
  });

  store.subscribe(() => {
    btnMute.textContent = audio.isMuted() ? '🔇' : '🔊';
    if (store.scene !== 'quiz') {
      stopQuizTimer();
    }
    if (store.scene !== 'adventure') {
      engine?.clearInputs();
    }
    overlays.render();
    syncResponsiveUI();
  });

  // Wire HUD buttons
  btnMute.addEventListener('click', () => {
    audio.unlock();
    const muted = audio.toggleMute();
    store.audioMuted = muted;
    btnMute.textContent = muted ? '🔇' : '🔊';
  });

  btnPause.addEventListener('click', () => {
    if (store.scene === 'adventure') {
      audio.playClick();
      engine?.clearInputs();
      pausedByRotate = false;
      store.setScene('paused');
    }
  });

  btnFullscreen.addEventListener('click', async () => {
    audio.unlock();
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        const orientation = screen.orientation as ScreenOrientation & {
          lock?: (mode: string) => Promise<void>;
        };
        if (orientation?.lock) {
          await orientation.lock('landscape').catch(() => {});
        }
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if fullscreen is not permitted by browser
    }
  });

  rotateDismiss.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    portraitDismissed = true;
    rotateOverlay.classList.remove('is-visible');
    if (pausedByRotate) {
      pausedByRotate = false;
      if (store.scene === 'paused') {
        store.setScene('adventure');
      }
    }
  });

  // Multi-touch safe pointer tracking per touch button
  const bindTouchBtn = (id: string, action: 'left' | 'right' | 'jump') => {
    const el = document.getElementById(id) as HTMLButtonElement;
    let activePointerId: number | null = null;

    const release = (e?: PointerEvent) => {
      if (e && activePointerId !== null && e.pointerId !== activePointerId) return;
      activePointerId = null;
      el.classList.remove('active');
      engine?.setTouchInput(action, false);
    };

    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      sawTouch = true;
      activePointerId = e.pointerId;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on synthetic events
      }
      el.classList.add('active');
      engine?.setTouchInput(action, true);
    });

    el.addEventListener('pointerup', (e) => {
      e.preventDefault();
      release(e);
    });
    el.addEventListener('pointercancel', (e) => release(e));
    el.addEventListener('lostpointercapture', () => release());
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  };

  bindTouchBtn('touch-left', 'left');
  bindTouchBtn('touch-right', 'right');
  bindTouchBtn('touch-jump', 'jump');

  // Detect touch dynamically & listen for resize/orientation changes
  window.addEventListener(
    'touchstart',
    () => {
      if (!sawTouch) {
        sawTouch = true;
        syncResponsiveUI();
      }
    },
    { passive: true }
  );
  window.addEventListener('resize', syncResponsiveUI);
  window.addEventListener('orientationchange', () => {
    window.setTimeout(syncResponsiveUI, 120);
  });

  // Show loading progress & preload all local assets
  overlays.renderLoading(0);
  syncResponsiveUI();
  await assets.loadAll((loaded, total) => {
    overlays.renderLoading((loaded / total) * 100);
  });

  engine = new LevelEngine(canvas, assets, store, audio);
  engine.startLoop();

  // Enter Home screen
  store.setScene('home');
  audio.setAmbient('home');

  (window as unknown as Record<string, unknown>).__OOLAM_DEBUG__ = {
    store,
    engine,
  };
}

void bootstrap();
