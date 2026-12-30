/**
 * Lightweight Web Audio synthesizer for OoLam.
 * Provides charming, non-intrusive SFX & subtle ambient chimes with a mute toggle
 * and graceful handling of browser autoplay policies.
 */
export class AudioController {
  private ctx: AudioContext | null = null;
  private muted = false;
  private ambientTimer: number | null = null;
  private ambientMode: 'none' | 'home' | 'adventure' | 'quiz' = 'none';
  private ambientStep = 0;

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopAmbientLoop();
    } else if (this.ambientMode !== 'none') {
      this.startAmbientLoop();
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  unlock(): void {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  setAmbient(mode: 'none' | 'home' | 'adventure' | 'quiz'): void {
    if (this.ambientMode === mode) return;
    this.ambientMode = mode;
    this.ambientStep = 0;
    this.stopAmbientLoop();
    if (!this.muted && mode !== 'none') {
      this.startAmbientLoop();
    }
  }

  private startAmbientLoop(): void {
    this.stopAmbientLoop();
    // Play a very soft marimba-like pentatonic note every ~900ms
    const scales: Record<'home' | 'adventure' | 'quiz', number[]> = {
      home: [392.0, 440.0, 523.25, 587.33, 659.25, 587.33, 523.25, 440.0],
      adventure: [329.63, 392.0, 440.0, 523.25, 440.0, 392.0, 493.88, 392.0],
      quiz: [440.0, 493.88, 523.25, 587.33, 523.25, 493.88],
    };

    this.ambientTimer = window.setInterval(() => {
      if (this.muted || this.ambientMode === 'none' || !this.ctx || this.ctx.state !== 'running') return;
      const notes = scales[this.ambientMode];
      const freq = notes[this.ambientStep % notes.length];
      this.ambientStep++;
      this.playTone(freq, 0.28, 'sine', 0.025, 0.01);
    }, 920);
  }

  private stopAmbientLoop(): void {
    if (this.ambientTimer !== null) {
      window.clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.12,
    attack = 0.008,
    slideTo?: number,
    delay = 0
  ): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick(): void {
    this.playTone(540, 0.07, 'triangle', 0.1, 0.005, 680);
  }

  playJump(): void {
    this.playTone(260, 0.14, 'triangle', 0.13, 0.006, 520);
  }

  playPickup(): void {
    this.playTone(523.25, 0.1, 'triangle', 0.14, 0.005, undefined, 0);
    this.playTone(659.25, 0.1, 'triangle', 0.14, 0.005, undefined, 0.065);
    this.playTone(783.99, 0.16, 'sine', 0.15, 0.005, undefined, 0.13);
  }

  playLocked(): void {
    this.playTone(220, 0.11, 'square', 0.06, 0.005, 180);
    this.playTone(170, 0.14, 'square', 0.05, 0.005, 145, 0.1);
  }

  playDamage(): void {
    this.playTone(240, 0.18, 'sawtooth', 0.11, 0.004, 95);
  }

  playSplash(): void {
    this.playTone(320, 0.16, 'sine', 0.12, 0.004, 110);
    this.playTone(190, 0.14, 'triangle', 0.09, 0.004, 80, 0.07);
  }

  playRespawn(): void {
    this.playTone(330, 0.12, 'triangle', 0.11, 0.006, undefined, 0);
    this.playTone(440, 0.14, 'triangle', 0.11, 0.006, undefined, 0.1);
    this.playTone(554.37, 0.2, 'sine', 0.12, 0.006, undefined, 0.2);
  }

  playChestOpen(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, 'triangle', 0.14, 0.006, undefined, idx * 0.08);
    });
  }

  playQuizCorrect(): void {
    this.playTone(587.33, 0.11, 'triangle', 0.14, 0.005, undefined, 0);
    this.playTone(880.0, 0.22, 'sine', 0.15, 0.005, undefined, 0.09);
  }

  playQuizWrong(): void {
    this.playTone(260, 0.15, 'sawtooth', 0.09, 0.005, 200, 0);
    this.playTone(195, 0.22, 'sawtooth', 0.09, 0.005, 150, 0.12);
  }

  playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 659.25, 1046.5];
    const times = [0, 0.1, 0.2, 0.3, 0.42];
    notes.forEach((n, i) => {
      this.playTone(n, 0.25, 'triangle', 0.14, 0.008, undefined, times[i]);
    });
  }
}
