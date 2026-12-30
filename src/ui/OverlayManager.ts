import { ULAM_ORDER, ULAM_PLANTS, type UlamId } from '../data/plants';
import type { AudioController } from '../audio/AudioController';
import type { SessionStore } from '../state/SessionStore';

export interface OverlayCallbacks {
  onStartAdventure: () => void;
  onEnterLevel: (levelId: 1 | 2 | 3) => void;
  onRestartCurrentLevel: () => void;
  onResumeGame: () => void;
  onStartQuiz: () => void;
  onReturnHome: () => void;
  onToggleMute: () => void;
}

function formatTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export class OverlayManager {
  private root: HTMLElement;
  private store: SessionStore;
  private audio: AudioController;
  private cb: OverlayCallbacks;

  private selectedInfoUlam: UlamId = 'sabah_snake_grass';
  private helpQuizNotice: string | null = null;
  private htpReturnScene: 'help' | 'paused' = 'help';
  private exitConfirmOpen = false;
  private quizAdvanceTimer: number | null = null;

  constructor(
    root: HTMLElement,
    store: SessionStore,
    audio: AudioController,
    cb: OverlayCallbacks
  ) {
    this.root = root;
    this.store = store;
    this.audio = audio;
    this.cb = cb;
  }

  clearQuizTimers(): void {
    if (this.quizAdvanceTimer !== null) {
      window.clearTimeout(this.quizAdvanceTimer);
      this.quizAdvanceTimer = null;
    }
  }

  updateQuizTimerDisplay(): void {
    const el = this.root.querySelector<HTMLElement>('#quiz-timer-val');
    if (!el) return;
    const t = this.store.quiz.timeRemaining;
    el.textContent = formatTime(t);
    const parent = el.closest('.quiz-stat');
    parent?.classList.toggle('quiz-stat--urgent', t <= 15);
  }

  renderLoading(percent: number): void {
    this.root.innerHTML = `
      <div class="screen loading-screen">
        <h1 class="loading-title">Loading OoLam...</h1>
        <div class="loading-bar-track">
          <div class="loading-bar-fill" style="width:${Math.round(percent)}%"></div>
        </div>
        <p style="margin:0;font-weight:700;color:#40562f;">${Math.round(percent)}%</p>
      </div>
    `;
  }

  render(): void {
    const scene = this.store.scene;
    if (scene === 'loading') return;

    if (scene === 'adventure') {
      this.root.innerHTML = '';
      return;
    }

    switch (scene) {
      case 'home':
        this.renderHome();
        break;
      case 'help':
        this.renderHelpMenu();
        break;
      case 'info':
        this.renderInfoPanel();
        break;
      case 'htp':
        this.renderHowToPlay();
        break;
      case 'paused':
        this.renderPauseMenu();
        break;
      case 'reward':
        this.renderCongratsOverlay();
        break;
      case 'benefits':
        this.renderBenefitsOverlay();
        break;
      case 'finish':
        this.renderFinishOverlay();
        break;
      case 'quiz':
        this.renderQuiz();
        break;
      case 'quizResult':
        this.renderQuizResult();
        break;
      case 'exited':
        this.renderExited();
        break;
    }
  }

  // =========================================================================
  // HOME SCREEN
  // =========================================================================
  private renderHome(): void {
    const unlockedCount = this.store.unlockedUlamIds.length;
    const muteIcon = this.audio.isMuted() ? '🔇' : '🔊';

    this.root.innerHTML = `
      <div class="screen home-screen">
        <div class="home-top-bar">
          <button id="home-mute" class="icon-pill" type="button" aria-label="Toggle sound" title="Toggle Sound">
            ${muteIcon}
          </button>
          <button id="home-help" class="home-help-btn" type="button" aria-label="Help, Info, and Quiz menu" title="Info, Quiz & How to Play">
            <img src="./assets/ui/btn-help.png" alt="?" />
          </button>
        </div>

        <div class="home-center">
          <img class="home-logo" src="./assets/ui/logo.png" alt="OoLam" />
          <div class="home-buttons">
            <button id="home-play" class="img-btn img-btn-play" type="button" aria-label="Play Game">
              <img src="./assets/ui/btn-play.png" alt="PLAY" />
            </button>
            <button id="home-exit" class="img-btn img-btn-exit" type="button" aria-label="Exit Game">
              <img src="./assets/ui/btn-exit.png" alt="EXIT" />
            </button>
          </div>
          ${
            unlockedCount > 0
              ? `<div class="home-progress-badge">Session Progress: ${unlockedCount}/5 Ulam Unlocked ${
                  unlockedCount === 5 ? '· Quiz Ready!' : ''
                }</div>`
              : ''
          }
        </div>

        ${
          this.exitConfirmOpen
            ? `
          <div class="screen modal-backdrop" role="dialog" aria-modal="true" aria-label="Confirm Exit">
            <div class="wood-board wood-board--compact">
              <div>
                <h2 class="board-title">Quit OoLam?</h2>
                <p class="board-subtitle">Are you sure you want to exit the game?</p>
              </div>
              <p style="text-align:center;font-size:clamp(13px,1.7vw,17px);margin:0;">
                Your current session progress will stop if you leave.
              </p>
              <div class="board-footer-center">
                <button id="exit-cancel" class="wood-btn" type="button">Stay & Play</button>
                <button id="exit-confirm" class="wood-btn wood-btn--danger" type="button">Quit Game</button>
              </div>
            </div>
          </div>
        `
            : ''
        }
      </div>
    `;

    this.bindClick('home-mute', () => {
      this.cb.onToggleMute();
      this.render();
    });

    this.bindClick('home-help', () => {
      this.audio.playClick();
      this.helpQuizNotice = null;
      this.store.setScene('help');
    });

    this.bindClick('home-play', () => {
      this.audio.unlock();
      this.audio.playClick();
      this.exitConfirmOpen = false;
      this.cb.onStartAdventure();
    });

    this.bindClick('home-exit', () => {
      this.audio.playClick();
      this.exitConfirmOpen = true;
      this.render();
    });

    this.bindClick('exit-cancel', () => {
      this.audio.playClick();
      this.exitConfirmOpen = false;
      this.render();
    });

    this.bindClick('exit-confirm', () => {
      this.audio.playClick();
      this.exitConfirmOpen = false;
      this.audio.setAmbient('none');
      this.store.setScene('exited');
    });
  }

  // =========================================================================
  // ? PANEL (Info, Quiz, How to Play)
  // =========================================================================
  private renderHelpMenu(): void {
    const unlockedCount = this.store.unlockedUlamIds.length;
    const quizUnlocked = this.store.isQuizUnlocked();

    this.root.innerHTML = `
      <div class="screen forest-backdrop" role="dialog" aria-modal="true" aria-label="Menu Options">
        <div class="wood-board">
          <div>
            <h2 class="board-title">OoLam Guide & Menu</h2>
            <p class="board-subtitle">Explore unlocked ulam facts, read instructions, or take the final quiz</p>
          </div>

          <div class="help-grid">
            <button id="menu-info" class="help-card" type="button">
              <span class="help-card-icon">🌿</span>
              <span class="help-card-title">Info</span>
              <span class="help-card-desc">View ulam cards (${unlockedCount}/5 unlocked)</span>
            </button>

            <button id="menu-quiz" class="help-card" type="button">
              <span class="help-card-icon">${quizUnlocked ? '📝' : '🔒'}</span>
              <span class="help-card-title">Quiz</span>
              <span class="help-card-desc">${
                quizUnlocked ? '5-question ulam identification quiz' : 'Complete Levels 1–3 to unlock'
              }</span>
            </button>

            <button id="menu-htp" class="help-card" type="button">
              <span class="help-card-icon">🎮</span>
              <span class="help-card-title">How to Play</span>
              <span class="help-card-desc">Controls, collectibles, pests & treasure</span>
            </button>
          </div>

          ${this.helpQuizNotice ? `<div class="help-notice">${this.helpQuizNotice}</div>` : ''}

          <div class="board-footer-center">
            <button id="help-back" class="wood-btn" type="button">
              <img class="home-icon-inline" src="./assets/ui/btn-home.png" alt="" />
              Back to Home
            </button>
          </div>
        </div>
      </div>
    `;

    this.bindClick('menu-info', () => {
      this.audio.playClick();
      this.selectedInfoUlam = this.store.unlockedUlamIds[0] ?? 'sabah_snake_grass';
      this.store.setScene('info');
    });

    this.bindClick('menu-quiz', () => {
      if (this.store.isQuizUnlocked()) {
        this.audio.playClick();
        this.cb.onStartQuiz();
      } else {
        this.audio.playLocked();
        this.helpQuizNotice = `Complete all 3 adventure levels first to unlock all 5 ulam and access the Quiz! (${unlockedCount}/5 unlocked)`;
        this.render();
      }
    });

    this.bindClick('menu-htp', () => {
      this.audio.playClick();
      this.htpReturnScene = 'help';
      this.store.setScene('htp');
    });

    this.bindClick('help-back', () => {
      this.audio.playClick();
      this.cb.onReturnHome();
    });
  }

  // =========================================================================
  // INFO PANEL (5 Ulam Cards — Unlocked & Locked Placeholders)
  // =========================================================================
  private renderInfoPanel(): void {
    const selectedPlant = ULAM_PLANTS[this.selectedInfoUlam];
    const isSelectedUnlocked = this.store.unlockedUlamIds.includes(this.selectedInfoUlam);

    const tabsHtml = ULAM_ORDER.map((id) => {
      const p = ULAM_PLANTS[id];
      const unlocked = this.store.unlockedUlamIds.includes(id);
      const active = id === this.selectedInfoUlam;
      return `
        <button class="info-tab ${active ? 'selected' : ''}" data-ulam="${id}" type="button">
          <div class="info-tab-thumb ${unlocked ? '' : 'locked'}">
            ${unlocked ? `<img src="${p.image}" alt="${p.alt}" />` : '🔒'}
          </div>
          <span>${unlocked ? p.name : `Level ${p.levelUnlocked}`}</span>
        </button>
      `;
    }).join('');

    const detailHtml = isSelectedUnlocked
      ? `
        <div class="plant-photo-frame info-detail-photo">
          <img src="${selectedPlant.image}" alt="${selectedPlant.alt}" />
        </div>
        <div class="info-detail-text">
          <h3>${selectedPlant.name} (${selectedPlant.malayName})</h3>
          <div class="sci">${selectedPlant.scientificName}</div>
          <ol>
            ${selectedPlant.facts.map((f) => `<li>${f}</li>`).join('')}
          </ol>
        </div>
      `
      : `
        <div class="info-detail-text" style="align-items:center;text-align:center;padding:12px;">
          <div style="font-size:34px;">🔒</div>
          <h3>Locked Ulam</h3>
          <p style="margin:4px 0 0;color:#fff2c6;">
            Complete <strong>Level ${selectedPlant.levelUnlocked}</strong> and open its treasure box to unlock this ulam and view its 3 health-related facts!
          </p>
        </div>
      `;

    this.root.innerHTML = `
      <div class="screen forest-backdrop" role="dialog" aria-modal="true" aria-label="Ulam Info">
        <div class="wood-board">
          <div>
            <h2 class="board-title">Ulam Collection (${this.store.unlockedUlamIds.length}/5)</h2>
          </div>

          <div class="info-body">
            <div class="info-tabs">${tabsHtml}</div>
            <div class="info-detail">${detailHtml}</div>
          </div>

          <div class="board-footer-center">
            <button id="info-back" class="wood-btn" type="button">Back</button>
            <button id="info-home" class="wood-btn wood-btn--primary" type="button">
              <img class="home-icon-inline" src="./assets/ui/btn-home.png" alt="" />
              Home
            </button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelectorAll<HTMLButtonElement>('[data-ulam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.playClick();
        this.selectedInfoUlam = btn.dataset.ulam as UlamId;
        this.render();
      });
    });

    this.bindClick('info-back', () => {
      this.audio.playClick();
      this.store.setScene('help');
    });

    this.bindClick('info-home', () => {
      this.audio.playClick();
      this.cb.onReturnHome();
    });
  }

  // =========================================================================
  // HOW TO PLAY
  // =========================================================================
  private renderHowToPlay(): void {
    this.root.innerHTML = `
      <div class="screen forest-backdrop" role="dialog" aria-modal="true" aria-label="How to Play">
        <div class="wood-board">
          <div>
            <h2 class="board-title">How to Play OoLam</h2>
            <p class="board-subtitle">Explore all 3 village & forest levels to discover 5 traditional ulam</p>
          </div>

          <div class="htp-grid">
            <div class="htp-item">
              <h4>🎮 Move & Jump</h4>
              <p>Use <strong>← →</strong> or <strong>A / D</strong> to run, and <strong>Space / ↑ / W</strong> to jump. On mobile, use the on-screen buttons.</p>
            </div>
            <div class="htp-item">
              <h4>🍲 Collect All Items</h4>
              <p>Check the top-left HUD icons. Outlined icons turn <strong>full colour</strong> when collected. Gather every item in the level!</p>
            </div>
            <div class="htp-item">
              <h4>🐌 Avoid Pests & Water</h4>
              <p>Jump cleanly over <strong>snails</strong>, <strong>whiteflies</strong>, and blue water gaps. Contact costs 1 heart. At 0 hearts, you respawn at the level entrance.</p>
            </div>
            <div class="htp-item">
              <h4>🎁 Open the Treasure Box</h4>
              <p>Reach the treasure box after collecting all items to unlock new ulam, learn 3 health facts for each, and unlock the Final Quiz!</p>
            </div>
          </div>

          <div class="board-footer-center">
            <button id="htp-back" class="wood-btn" type="button">Back</button>
            ${
              this.htpReturnScene === 'help'
                ? `<button id="htp-home" class="wood-btn wood-btn--primary" type="button">
                     <img class="home-icon-inline" src="./assets/ui/btn-home.png" alt="" />
                     Home
                   </button>`
                : ''
            }
          </div>
        </div>
      </div>
    `;

    this.bindClick('htp-back', () => {
      this.audio.playClick();
      this.store.setScene(this.htpReturnScene);
    });

    this.bindClick('htp-home', () => {
      this.audio.playClick();
      this.cb.onReturnHome();
    });
  }

  // =========================================================================
  // PAUSE OVERLAY (Esc)
  // =========================================================================
  private renderPauseMenu(): void {
    this.root.innerHTML = `
      <div class="screen modal-backdrop" role="dialog" aria-modal="true" aria-label="Game Paused">
        <div class="wood-board wood-board--compact">
          <div>
            <h2 class="board-title">Game Paused</h2>
            <p class="board-subtitle">Level ${this.store.currentLevel} · Health: ${this.store.health}/5</p>
          </div>

          <div class="board-footer-center" style="flex-direction:column;gap:10px;">
            <button id="pause-resume" class="wood-btn wood-btn--primary" style="min-width:220px;" type="button">Resume Adventure</button>
            <button id="pause-restart" class="wood-btn" style="min-width:220px;" type="button">Restart Level ${this.store.currentLevel}</button>
            <button id="pause-htp" class="wood-btn" style="min-width:220px;" type="button">How to Play</button>
            <button id="pause-home" class="wood-btn wood-btn--danger" style="min-width:220px;" type="button">Return Home</button>
          </div>

          <div></div>
        </div>
      </div>
    `;

    this.bindClick('pause-resume', () => {
      this.audio.playClick();
      this.cb.onResumeGame();
    });

    this.bindClick('pause-restart', () => {
      this.audio.playClick();
      this.cb.onRestartCurrentLevel();
    });

    this.bindClick('pause-htp', () => {
      this.audio.playClick();
      this.htpReturnScene = 'paused';
      this.store.setScene('htp');
    });

    this.bindClick('pause-home', () => {
      this.audio.playClick();
      this.cb.onReturnHome();
    });
  }

  // =========================================================================
  // CONGRATULATIONS PANEL (Section 6.1)
  // =========================================================================
  private renderCongratsOverlay(): void {
    const ulamId = this.store.getCurrentRewardUlam();
    if (!ulamId) return;
    const plant = ULAM_PLANTS[ulamId];
    const unlockedCount = this.store.unlockedUlamIds.length;

    this.root.innerHTML = `
      <div class="screen modal-backdrop" role="dialog" aria-modal="true" aria-label="Congratulations">
        <div class="wood-board">
          <div class="congrats-body">
            <div class="congrats-text-col">
              <h2 class="congrats-heading">Congratulations,<br />You have obtained<br />${plant.name}</h2>
              <p class="congrats-malay">${plant.malayName} · <em>${plant.scientificName}</em></p>
              <p class="congrats-progress">Ulam unlocked: ${unlockedCount}/5</p>
            </div>
            <div class="plant-photo-frame congrats-photo">
              <img src="${plant.image}" alt="${plant.alt}" />
            </div>
          </div>

          <div class="board-footer-right">
            <span style="font-size:clamp(12px,1.4vw,15px);color:#fff2c6;font-weight:700;">View Health Facts</span>
            <button id="reward-continue" class="square-action-btn" type="button" aria-label="Continue to plant facts" title="Continue">
              <img src="./assets/ui/btn-continue.png" alt="Continue" />
            </button>
          </div>
        </div>
      </div>
    `;

    this.bindClick('reward-continue', () => {
      this.audio.playClick();
      this.store.proceedToBenefits();
    });
  }

  // =========================================================================
  // PLANT-INFORMATION PANEL (Section 6.2)
  // =========================================================================
  private renderBenefitsOverlay(): void {
    const ulamId = this.store.getCurrentRewardUlam();
    if (!ulamId) return;
    const plant = ULAM_PLANTS[ulamId];
    const hasMoreInLevel = this.store.rewardIndex + 1 < this.store.rewardQueue.length;
    const nextHint = hasMoreInLevel
      ? 'Next Reward'
      : this.store.currentLevel < 3
        ? `Continue to Level ${this.store.currentLevel + 1}`
        : 'Finish Adventure';

    this.root.innerHTML = `
      <div class="screen modal-backdrop" role="dialog" aria-modal="true" aria-label="${plant.name} health facts">
        <div class="wood-board">
          <div class="benefits-layout">
            <div class="plant-photo-frame benefits-photo">
              <img src="${plant.image}" alt="${plant.alt}" />
            </div>
            <h2 class="benefits-name">${plant.name} (${plant.malayName})</h2>
            <p class="benefits-sci">${plant.scientificName}</p>
            <ol class="facts-list">
              <li>1) ${plant.facts[0]}</li>
              <li>2) ${plant.facts[1]}</li>
              <li>3) ${plant.facts[2]}</li>
            </ol>
          </div>

          <div class="board-footer-right">
            <span style="font-size:clamp(12px,1.4vw,15px);color:#fff2c6;font-weight:700;">${nextHint}</span>
            <button id="benefits-confirm" class="square-action-btn" type="button" aria-label="${nextHint}" title="${nextHint}">
              <img src="./assets/ui/btn-check.png" alt="Confirm" />
            </button>
          </div>
        </div>
      </div>
    `;

    this.bindClick('benefits-confirm', () => {
      this.audio.playClick();
      const result = this.store.confirmBenefits();
      if (result.action === 'nextLevel') {
        this.cb.onEnterLevel(this.store.currentLevel);
      } else if (result.action === 'finish') {
        this.audio.playVictory();
      }
    });
  }

  // =========================================================================
  // ADVENTURE COMPLETE / FINISH SCREEN (5/5 ULAM -> Quiz OR Return Home)
  // =========================================================================
  private renderFinishOverlay(): void {
    const chips = ULAM_ORDER.map((id) => {
      const p = ULAM_PLANTS[id];
      return `
        <div class="finish-plant-chip">
          <img src="${p.image}" alt="${p.alt}" />
          <span>${p.name}</span>
        </div>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="screen forest-backdrop" role="dialog" aria-modal="true" aria-label="Adventure Complete">
        <div class="wood-board">
          <div>
            <h2 class="board-title">Adventure Complete!</h2>
            <p class="board-subtitle">You unlocked all 5/5 traditional ulam across Boiling, Frying, and Soup levels!</p>
          </div>

          <div class="finish-plants-row">${chips}</div>

          <div class="board-footer-center">
            <button id="finish-quiz" class="wood-btn wood-btn--gold" type="button">
              📝 Answer the Quiz
            </button>
            <button id="finish-home" class="wood-btn wood-btn--primary" type="button">
              <img class="home-icon-inline" src="./assets/ui/btn-home.png" alt="" />
              Return Home
            </button>
          </div>
        </div>
      </div>
    `;

    this.bindClick('finish-quiz', () => {
      this.audio.playClick();
      this.cb.onStartQuiz();
    });

    this.bindClick('finish-home', () => {
      this.audio.playClick();
      this.cb.onReturnHome();
    });
  }

  // =========================================================================
  // FINAL QUIZ (Section 7 Storyboard layout)
  // =========================================================================
  private renderQuiz(): void {
    const qState = this.store.quiz;
    const question = qState.questions[qState.questionIndex];
    const plant = ULAM_PLANTS[question.ulamId];
    const urgent = qState.timeRemaining <= 15;

    let feedbackHtml = '&nbsp;';
    let feedbackClass = '';
    if (qState.answeredCurrent) {
      if (qState.lastWasCorrect) {
        feedbackHtml = `✓ Correct! That is ${question.correctAnswer} (+100)`;
        feedbackClass = 'quiz-feedback--correct';
      } else {
        feedbackHtml = `✗ Not quite! The correct answer is ${question.correctAnswer}`;
        feedbackClass = 'quiz-feedback--wrong';
      }
    }

    const answersHtml = question.choices
      .map((choice, idx) => {
        let stateClass = '';
        if (qState.answeredCurrent) {
          if (choice === question.correctAnswer) stateClass = 'is-correct';
          else if (choice === qState.selectedChoice) stateClass = 'is-wrong';
        }
        return `
          <button
            class="quiz-answer-btn ${stateClass}"
            data-choice-idx="${idx}"
            type="button"
            ${qState.answeredCurrent ? 'disabled' : ''}
          >
            ${choice}
          </button>
        `;
      })
      .join('');

    this.root.innerHTML = `
      <div class="screen forest-backdrop" role="dialog" aria-modal="true" aria-label="Ulam Identification Quiz">
        <div class="wood-board wood-board--quiz">
          <div class="quiz-hud-row">
            <div class="quiz-stat ${urgent ? 'quiz-stat--urgent' : ''}" aria-label="Time remaining">
              <img src="./assets/ui/clock.png" alt="Time" />
              <span id="quiz-timer-val">${formatTime(qState.timeRemaining)}</span>
            </div>
            <div class="quiz-stat" aria-label="Score">
              <img src="./assets/ui/star.png" alt="Score" />
              <span>Score: ${qState.score}</span>
            </div>
            <div class="quiz-stat" aria-label="Quiz health">
              <img src="./assets/ui/heart.png" alt="Health" />
              <span>Health: ${qState.health}</span>
            </div>
            <div class="quiz-stat" aria-label="Question progress">
              <img src="./assets/ui/checklist.png" alt="Progress" />
              <span>${qState.questionIndex + 1}/${qState.questions.length}</span>
            </div>
          </div>

          <h2 class="quiz-question-bar">What is the name of this vegetable?</h2>

          <div class="quiz-photo-area">
            <div class="quiz-photo-box">
              <img src="${plant.image}" alt="Identify this traditional ulam plant" />
            </div>
            <div class="quiz-feedback ${feedbackClass}" aria-live="polite">${feedbackHtml}</div>
          </div>

          <div class="quiz-answers-grid">${answersHtml}</div>
        </div>
      </div>
    `;

    this.root.querySelectorAll<HTMLButtonElement>('[data-choice-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.choiceIdx);
        const choice = question.choices[idx];
        const res = this.store.submitQuizAnswer(choice);
        if (!res.accepted) return;

        if (res.correct) {
          this.audio.playQuizCorrect();
        } else {
          this.audio.playQuizWrong();
        }

        this.clearQuizTimers();
        this.quizAdvanceTimer = window.setTimeout(() => {
          this.quizAdvanceTimer = null;
          this.store.advanceQuizQuestion();
          if (this.store.scene === 'quizResult') {
            this.audio.playVictory();
          }
        }, 1250);
      });
    });
  }

  // =========================================================================
  // QUIZ RESULT
  // =========================================================================
  private renderQuizResult(): void {
    const q = this.store.quiz;
    let headline = 'Quiz Complete!';
    let sub = 'Great work identifying Malaysia’s traditional ulam!';
    if (q.finishedReason === 'timeout') {
      headline = "Time's Up!";
      sub = 'The 1:30 quiz timer ended. Here is your final score.';
    } else if (q.finishedReason === 'outOfHealth') {
      headline = 'Out of Quiz Health!';
      sub = 'Review the Ulam Info cards and try again anytime.';
    } else if (q.correctCount === 5) {
      headline = 'Perfect Score! 🌟';
      sub = 'You recognized all 5 traditional ulam accurately!';
    }

    this.root.innerHTML = `
      <div class="screen forest-backdrop" role="dialog" aria-modal="true" aria-label="Quiz Results">
        <div class="wood-board wood-board--compact">
          <div>
            <h2 class="board-title">${headline}</h2>
            <p class="board-subtitle">${sub}</p>
          </div>

          <div class="result-stats-row">
            <div class="result-stat-box">
              <div class="result-stat-value">${q.score} / 500</div>
              <div class="result-stat-label">Final Score</div>
            </div>
            <div class="result-stat-box">
              <div class="result-stat-value">${q.correctCount} / 5</div>
              <div class="result-stat-label">Correct Answers</div>
            </div>
            <div class="result-stat-box">
              <div class="result-stat-value">${formatTime(q.timeRemaining)}</div>
              <div class="result-stat-label">Time Left</div>
            </div>
          </div>

          <div class="board-footer-center">
            <button id="quiz-retry" class="wood-btn wood-btn--gold" type="button">Play Quiz Again</button>
            <button id="quiz-home" class="wood-btn wood-btn--primary" type="button">
              <img class="home-icon-inline" src="./assets/ui/btn-home.png" alt="" />
              Return Home
            </button>
          </div>
        </div>
      </div>
    `;

    this.bindClick('quiz-retry', () => {
      this.audio.playClick();
      this.cb.onStartQuiz();
    });

    this.bindClick('quiz-home', () => {
      this.audio.playClick();
      this.cb.onReturnHome();
    });
  }

  // =========================================================================
  // QUIT / EXITED STATE (Section 3.2 & AC-21)
  // =========================================================================
  private renderExited(): void {
    this.root.innerHTML = `
      <div class="screen forest-backdrop" role="dialog" aria-modal="true" aria-label="Game Exited">
        <div class="wood-board wood-board--compact">
          <div>
            <h2 class="board-title">Thanks for Playing OoLam!</h2>
            <p class="board-subtitle">The game session has ended safely.</p>
          </div>

          <p style="text-align:center;font-size:clamp(13px,1.7vw,17px);margin:0;line-height:1.45;">
            You can close this browser tab whenever you like, or return to the title screen to play again.
          </p>

          <div class="board-footer-center">
            <button id="exited-return" class="wood-btn wood-btn--primary" type="button">
              <img class="home-icon-inline" src="./assets/ui/btn-home.png" alt="" />
              Return to Title Screen
            </button>
          </div>
        </div>
      </div>
    `;

    this.bindClick('exited-return', () => {
      this.audio.playClick();
      this.cb.onReturnHome();
    });
  }

  private bindClick(id: string, handler: () => void): void {
    const el = this.root.querySelector<HTMLButtonElement>(`#${id}`);
    el?.addEventListener('click', handler);
  }
}
