import { QUIZ_QUESTIONS, ULAM_ORDER, type UlamId } from '../data/plants';
import { getLevelConfig, type CollectibleId } from '../data/levels';

export type SceneName =
  | 'loading'
  | 'home'
  | 'help'
  | 'info'
  | 'htp'
  | 'adventure'
  | 'paused'
  | 'reward'
  | 'benefits'
  | 'finish'
  | 'quiz'
  | 'quizResult'
  | 'exited';

export interface ActiveQuizQuestion {
  id: string;
  ulamId: UlamId;
  correctAnswer: string;
  choices: string[];
}

export interface QuizState {
  questions: ActiveQuizQuestion[];
  questionIndex: number;
  timeRemaining: number; // seconds, starts at 90
  score: number; // 0..500
  health: number; // 5..0
  correctCount: number;
  answeredCurrent: boolean;
  selectedChoice: string | null;
  lastWasCorrect: boolean | null;
  finishedReason: 'completed' | 'timeout' | 'outOfHealth' | null;
}

export const MAX_HEALTH = 5;
export const QUIZ_DURATION_SECONDS = 90;
export const QUIZ_POINTS_PER_CORRECT = 100;

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createFreshQuizState(): QuizState {
  const questions: ActiveQuizQuestion[] = QUIZ_QUESTIONS.map((q) => ({
    id: q.id,
    ulamId: q.ulamId,
    correctAnswer: q.correctAnswer,
    choices: shuffleArray([q.correctAnswer, ...q.distractors]),
  }));
  return {
    questions,
    questionIndex: 0,
    timeRemaining: QUIZ_DURATION_SECONDS,
    score: 0,
    health: MAX_HEALTH,
    correctCount: 0,
    answeredCurrent: false,
    selectedChoice: null,
    lastWasCorrect: null,
    finishedReason: null,
  };
}

export class SessionStore {
  scene: SceneName = 'loading';
  previousScene: SceneName = 'home';
  currentLevel: 1 | 2 | 3 = 1;
  health: number = MAX_HEALTH;
  collectedItemIds: Set<CollectibleId> = new Set();
  unlockedUlamIds: UlamId[] = [];
  completedLevels: number[] = [];
  rewardQueue: UlamId[] = [];
  rewardIndex = 0;
  chestOpened = false;
  quiz: QuizState = createFreshQuizState();
  audioMuted = false;

  private listeners: Array<() => void> = [];

  subscribe(fn: () => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  emit(): void {
    for (const l of this.listeners) l();
  }

  setScene(next: SceneName): void {
    if (this.scene !== next) {
      this.previousScene = this.scene;
      this.scene = next;
      this.emit();
    }
  }

  startNewAdventure(): void {
    this.currentLevel = 1;
    this.health = MAX_HEALTH;
    this.collectedItemIds.clear();
    this.unlockedUlamIds = [];
    this.completedLevels = [];
    this.rewardQueue = [];
    this.rewardIndex = 0;
    this.chestOpened = false;
    this.scene = 'adventure';
    this.emit();
  }

  enterLevel(levelId: 1 | 2 | 3): void {
    this.currentLevel = levelId;
    this.collectedItemIds.clear();
    this.rewardQueue = [];
    this.rewardIndex = 0;
    this.chestOpened = false;
    this.scene = 'adventure';
    this.emit();
  }

  collectItem(id: CollectibleId): boolean {
    if (this.collectedItemIds.has(id)) return false;
    this.collectedItemIds.add(id);
    this.emit();
    return true;
  }

  hasAllRequiredItems(): boolean {
    const cfg = getLevelConfig(this.currentLevel);
    return cfg.requiredItems.every((id) => this.collectedItemIds.has(id));
  }

  missingItemCount(): number {
    const cfg = getLevelConfig(this.currentLevel);
    return cfg.requiredItems.filter((id) => !this.collectedItemIds.has(id)).length;
  }

  applyDamage(): { died: boolean } {
    this.health = Math.max(0, this.health - 1);
    const died = this.health === 0;
    this.emit();
    return { died };
  }

  /** Respawn at current level entrance: restore health to 5, reset only current unfinished level items. */
  respawnCurrentLevel(): void {
    this.health = MAX_HEALTH;
    this.collectedItemIds.clear();
    this.chestOpened = false;
    this.emit();
  }

  /** Guards duplicate chest triggering; begins the reward queue for the current level. */
  triggerChestReward(): boolean {
    if (this.chestOpened || !this.hasAllRequiredItems()) return false;
    const cfg = getLevelConfig(this.currentLevel);
    this.chestOpened = true;
    this.rewardQueue = [...cfg.rewards];
    this.rewardIndex = 0;
    // Unlock the first plant in this reward sequence
    this.unlockUlam(this.rewardQueue[0]);
    this.scene = 'reward';
    this.emit();
    return true;
  }

  private unlockUlam(id: UlamId): void {
    if (!this.unlockedUlamIds.includes(id) && this.unlockedUlamIds.length < ULAM_ORDER.length) {
      this.unlockedUlamIds.push(id);
    }
  }

  getCurrentRewardUlam(): UlamId | null {
    return this.rewardQueue[this.rewardIndex] ?? null;
  }

  /** From Congratulations panel -> Plant Benefits panel */
  proceedToBenefits(): void {
    if (this.scene !== 'reward') return;
    this.scene = 'benefits';
    this.emit();
  }

  /** From Plant Benefits panel -> next reward in level, next level, or finish screen */
  confirmBenefits(): { action: 'nextReward' | 'nextLevel' | 'finish' } {
    if (this.scene !== 'benefits') return { action: 'finish' };

    if (this.rewardIndex + 1 < this.rewardQueue.length) {
      this.rewardIndex++;
      const nextUlam = this.rewardQueue[this.rewardIndex];
      this.unlockUlam(nextUlam);
      this.scene = 'reward';
      this.emit();
      return { action: 'nextReward' };
    }

    // Mark level completed only after all rewards in the level are confirmed
    if (!this.completedLevels.includes(this.currentLevel)) {
      this.completedLevels.push(this.currentLevel);
      this.completedLevels.sort((a, b) => a - b);
    }

    if (this.currentLevel < 3) {
      const nextLevel = (this.currentLevel + 1) as 2 | 3;
      this.enterLevel(nextLevel);
      return { action: 'nextLevel' };
    }

    this.scene = 'finish';
    this.emit();
    return { action: 'finish' };
  }

  isQuizUnlocked(): boolean {
    return this.unlockedUlamIds.length >= ULAM_ORDER.length;
  }

  startQuiz(): boolean {
    if (!this.isQuizUnlocked()) return false;
    this.quiz = createFreshQuizState();
    this.scene = 'quiz';
    this.emit();
    return true;
  }

  submitQuizAnswer(choice: string): { accepted: boolean; correct: boolean; finished: boolean } {
    if (this.scene !== 'quiz' || this.quiz.answeredCurrent || this.quiz.finishedReason) {
      return { accepted: false, correct: false, finished: false };
    }
    const q = this.quiz.questions[this.quiz.questionIndex];
    const correct = choice === q.correctAnswer;
    this.quiz.answeredCurrent = true;
    this.quiz.selectedChoice = choice;
    this.quiz.lastWasCorrect = correct;

    if (correct) {
      this.quiz.score = Math.min(500, this.quiz.score + QUIZ_POINTS_PER_CORRECT);
      this.quiz.correctCount++;
    } else {
      this.quiz.health = Math.max(0, this.quiz.health - 1);
    }

    const outOfHealth = this.quiz.health <= 0;
    this.emit();
    return { accepted: true, correct, finished: outOfHealth };
  }

  advanceQuizQuestion(): void {
    if (this.scene !== 'quiz') return;
    if (this.quiz.health <= 0) {
      this.quiz.finishedReason = 'outOfHealth';
      this.scene = 'quizResult';
      this.emit();
      return;
    }
    if (this.quiz.questionIndex + 1 >= this.quiz.questions.length) {
      this.quiz.finishedReason = 'completed';
      this.scene = 'quizResult';
      this.emit();
      return;
    }
    this.quiz.questionIndex++;
    this.quiz.answeredCurrent = false;
    this.quiz.selectedChoice = null;
    this.quiz.lastWasCorrect = null;
    this.emit();
  }

  tickQuizTimer(): boolean {
    if (this.scene !== 'quiz' || this.quiz.finishedReason) return false;
    this.quiz.timeRemaining = Math.max(0, this.quiz.timeRemaining - 1);
    if (this.quiz.timeRemaining === 0) {
      this.quiz.finishedReason = 'timeout';
      this.scene = 'quizResult';
      this.emit();
      return true;
    }
    return false;
  }
}
