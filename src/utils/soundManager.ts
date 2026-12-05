// Comprehensive 16-bit SNES style Web Audio sound effects engine (SoundManager)

class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const savedMute = localStorage.getItem('royal_pixel_muted');
        if (savedMute !== null) {
          this.muted = JSON.parse(savedMute);
        }
      } catch {
        // ignore
      }
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('royal_pixel_muted', JSON.stringify(muted));
      } catch {
        // ignore
      }
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    const next = !this.muted;
    this.setMuted(next);
    if (!next) {
      this.playUiClick();
    }
    return next;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'square',
    gainPeak = 0.05,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // ignore audio context failures
    }
  }

  private playNoise(duration: number, filterFreq = 1000, gainPeak = 0.04): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const bufferSize = ctx.sampleRate * duration;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(filterFreq, ctx.currentTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainPeak, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      noise.start();
    } catch {
      // ignore
    }
  }

  playStep(): void {
    this.playTone(220, 0.03, 'triangle', 0.02);
  }

  playUiClick(): void {
    this.playTone(660, 0.045, 'triangle', 0.04, 0);
  }

  playConfirm(): void {
    this.playTone(523.25, 0.07, 'square', 0.05, 0);
    this.playTone(783.99, 0.12, 'square', 0.05, 0.06);
  }

  playCancel(): void {
    this.playTone(392.0, 0.07, 'triangle', 0.06, 0);
    this.playTone(261.63, 0.12, 'triangle', 0.06, 0.06);
  }

  playPlayerJoin(): void {
    // No-op per previous request
  }

  playButtonClick(): void {
    this.playUiClick();
  }

  playChipBet(): void {
    this.playTone(1200, 0.04, 'square', 0.04, 0);
    this.playTone(1800, 0.05, 'square', 0.05, 0.02);
    this.playNoise(0.06, 2400, 0.03);
  }

  playWin(amount = 100): void {
    const peak = amount >= 1000 ? 0.07 : 0.05;
    this.playTone(523.25, 0.08, 'square', peak, 0);
    this.playTone(659.25, 0.08, 'square', peak, 0.07);
    this.playTone(783.99, 0.08, 'square', peak, 0.14);
    this.playTone(1046.5, 0.22, 'square', peak + 0.01, 0.21);
  }

  playLose(): void {
    this.playTone(349.23, 0.1, 'sawtooth', 0.05, 0);
    this.playTone(329.63, 0.1, 'sawtooth', 0.05, 0.09);
    this.playTone(293.66, 0.2, 'sawtooth', 0.05, 0.18);
  }

  playSlotSpin(): void {
    this.playTone(880, 0.03, 'square', 0.03);
  }

  playSlotStop(): void {
    this.playTone(440, 0.08, 'sawtooth', 0.06);
    this.playNoise(0.05, 800, 0.05);
  }

  playCardFlip(): void {
    this.playNoise(0.08, 1600, 0.04);
  }

  playRouletteSpin(): void {
    this.playTone(1400, 0.025, 'triangle', 0.03);
  }

  playHorseRaceStart(): void {
    this.playTone(392.0, 0.15, 'sawtooth', 0.06, 0);
    this.playTone(523.25, 0.15, 'sawtooth', 0.06, 0.14);
    this.playTone(659.25, 0.3, 'sawtooth', 0.07, 0.28);
  }

  playLoanCash(): void {
    this.playTone(783.99, 0.08, 'square', 0.05, 0);
    this.playTone(1046.5, 0.15, 'square', 0.06, 0.07);
    this.playCoins();
  }

  playCoins(): void {
    this.playTone(987.77, 0.06, 'square', 0.05, 0);
    this.playTone(1318.51, 0.14, 'square', 0.05, 0.055);
  }

  playGuardAlert(): void {
    this.playTone(880, 0.12, 'sawtooth', 0.06, 0);
    this.playTone(440, 0.12, 'sawtooth', 0.06, 0.12);
  }

  playBusted(): void {
    this.playGuardAlert();
  }

  playExpelled(): void {
    this.playBusted();
  }

  playVictoryFanfare(): void {
    this.playTone(523.25, 0.12, 'square', 0.06, 0);
    this.playTone(659.25, 0.12, 'square', 0.06, 0.12);
    this.playTone(783.99, 0.12, 'square', 0.06, 0.24);
    this.playTone(1046.5, 0.4, 'square', 0.07, 0.36);
  }

  playTrucoCall(): void {
    this.playTone(880, 0.1, 'square', 0.06, 0);
    this.playTone(1320, 0.2, 'square', 0.07, 0.09);
  }
}

export const retroSfx = new SoundManager();
