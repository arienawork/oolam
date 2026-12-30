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

  const store = new SessionStore();
  const audio = new AudioController();
  const assets = new AssetStore();
  let engine: LevelEngine | null = null;
  let quizInterval: number | null = null;

  const stopQuizTimer = (): void => {
    if (quizInterval !== null) {
      window.clearInterval(quizInterval);
      quizInterval = null;
    }
  };

  const startQuizTimer = (): void => {
    stopQuizTimer();
    quizInterval = window.setInterval(() => {
      if (document.hidden || store.scene !== 'quiz') return;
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

  // Update HUD utility pills, touch controls, and overlays whenever store emits
  const isTouchCapable =
    'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;

  store.subscribe(() => {
    const inAdventure = store.scene === 'adventure';
    hudControls.classList.toggle('hidden', !inAdventure);
    touchControls.classList.toggle('hidden', !(inAdventure && isTouchCapable));
    btnMute.textContent = audio.isMuted() ? '🔇' : '🔊';

    if (store.scene !== 'quiz') {
      stopQuizTimer();
    }
    if (!inAdventure) {
      engine?.clearInputs();
    }
    overlays.render();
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
      store.setScene('paused');
    }
  });

  // Wire touch controls cleanly (pointer events prevent stuck keys!)
  const bindTouchBtn = (id: string, action: 'left' | 'right' | 'jump') => {
    const el = document.getElementById(id) as HTMLButtonElement;
    const press = (e: Event) => {
      e.preventDefault();
      el.classList.add('active');
      engine?.setTouchInput(action, true);
    };
    const release = (e: Event) => {
      e.preventDefault();
      el.classList.remove('active');
      engine?.setTouchInput(action, false);
    };
    el.addEventListener('pointerdown', press);
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('pointerleave', release);
  };
  bindTouchBtn('touch-left', 'left');
  bindTouchBtn('touch-right', 'right');
  bindTouchBtn('touch-jump', 'jump');

  // Show loading progress & preload all local assets
  overlays.renderLoading(0);
  await assets.loadAll((loaded, total) => {
    overlays.renderLoading((loaded / total) * 100);
  });

  engine = new LevelEngine(canvas, assets, store, audio);
  engine.startLoop();

  // Enter Home screen
  store.setScene('home');
  audio.setAmbient('home');

  // Expose debug handle on window strictly for automated QA inspection (non-intrusive)
  (window as unknown as Record<string, unknown>).__OOLAM_DEBUG__ = {
    store,
    engine,
  };
}

void bootstrap();
