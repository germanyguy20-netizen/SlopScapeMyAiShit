// Synthesized Web Audio SFX engine for punchy game feedback with zero external assets.

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private beatTimer = 0;
  private beatIndex = 0;

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noiseBurst(duration: number, volume: number, cutoff = 1600): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, this.ctx.currentTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start();
  }

  jump(isDouble = false): void {
    if (isDouble) {
      this.tone(360, 620, 0.11, 'triangle', 0.09);
    } else {
      this.tone(190, 380, 0.09, 'triangle', 0.08);
    }
  }

  jumpPad(): void {
    this.tone(180, 740, 0.22, 'sawtooth', 0.07);
    this.tone(320, 920, 0.18, 'triangle', 0.08, 0.03);
  }

  gift(combo: number): void {
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    const base = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))];
    this.tone(base, base * 1.01, 0.14, 'triangle', 0.11);
    this.tone(base * 1.5, base * 1.52, 0.18, 'sine', 0.08, 0.045);
  }

  portalSpawn(): void {
    this.tone(392, 587, 0.25, 'triangle', 0.11);
    this.tone(587, 784, 0.35, 'sine', 0.1, 0.08);
    this.tone(784, 1175, 0.45, 'triangle', 0.08, 0.16);
  }

  levelClear(): void {
    [523, 659, 784, 1047].forEach((f, idx) => {
      this.tone(f, f * 1.02, 0.22, 'triangle', 0.1, idx * 0.07);
    });
  }

  parryAttempt(): void {
    this.tone(420, 220, 0.09, 'sine', 0.07);
  }

  parrySuccess(): void {
    this.tone(1180, 620, 0.22, 'square', 0.09);
    this.tone(1560, 1320, 0.32, 'triangle', 0.12, 0.01);
    this.tone(140, 55, 0.26, 'sine', 0.18);
  }

  dash(): void {
    this.noiseBurst(0.11, 0.08, 2200);
    this.tone(480, 180, 0.1, 'sawtooth', 0.05);
  }

  flash(): void {
    this.noiseBurst(0.24, 0.12, 3400);
    this.tone(880, 220, 0.28, 'triangle', 0.1);
  }

  timeSlow(): void {
    this.tone(520, 130, 0.42, 'sine', 0.12);
    this.tone(260, 80, 0.48, 'triangle', 0.08, 0.05);
  }

  hit(): void {
    this.noiseBurst(0.2, 0.16, 850);
    this.tone(180, 52, 0.28, 'sawtooth', 0.16);
  }

  telegraph(kind: 'dash' | 'stop' | 'jump' | 'laser' | 'eye' | 'qte' | 'mine'): void {
    switch (kind) {
      case 'dash':
        this.tone(440, 720, 0.14, 'sawtooth', 0.05);
        break;
      case 'stop':
        this.tone(680, 640, 0.12, 'square', 0.06);
        this.tone(510, 480, 0.12, 'square', 0.05, 0.12);
        break;
      case 'jump':
        this.tone(280, 660, 0.2, 'triangle', 0.08);
        break;
      case 'laser':
        this.tone(760, 920, 0.16, 'sine', 0.05);
        break;
      case 'eye':
        this.tone(540, 310, 0.15, 'triangle', 0.07);
        break;
      case 'qte':
        this.tone(740, 990, 0.08, 'square', 0.05);
        break;
      case 'mine':
        this.tone(360, 320, 0.07, 'sine', 0.05);
        break;
    }
  }

  popEye(): void {
    this.tone(580, 1080, 0.09, 'triangle', 0.1);
    this.noiseBurst(0.06, 0.06, 2600);
  }

  qteHit(): void {
    this.tone(880, 1320, 0.1, 'triangle', 0.09);
  }

  qteMiss(): void {
    this.tone(220, 150, 0.12, 'square', 0.06);
  }

  laserFire(): void {
    this.noiseBurst(0.24, 0.12, 1800);
    this.tone(280, 70, 0.26, 'sawtooth', 0.09);
  }

  explosion(): void {
    this.noiseBurst(0.28, 0.14, 700);
    this.tone(150, 42, 0.3, 'triangle', 0.15);
  }

  bossPhase(): void {
    this.tone(110, 65, 0.65, 'sawtooth', 0.14);
    this.tone(220, 330, 0.5, 'square', 0.08, 0.08);
    this.noiseBurst(0.38, 0.12, 1100);
  }

  bossHit(): void {
    this.tone(320, 95, 0.24, 'sawtooth', 0.13);
    this.tone(920, 480, 0.18, 'triangle', 0.1);
  }

  victory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, idx) => {
      this.tone(f, f * 1.01, 0.42, 'triangle', 0.11, idx * 0.09);
    });
  }

  tickPulse(dt: number, intensity: number, active: boolean): void {
    if (!active || this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const tempo = 0.56 - Math.min(0.24, intensity * 0.24);
    this.beatTimer -= dt;
    if (this.beatTimer <= 0) {
      this.beatTimer = tempo;
      const step = this.beatIndex % 4;
      this.beatIndex++;
      if (step === 0) {
        this.tone(72 + intensity * 14, 48, 0.09, 'sine', 0.055 + intensity * 0.03);
      } else if (step === 2 && intensity > 0.3) {
        this.tone(96, 56, 0.07, 'sine', 0.04);
      } else if (intensity > 0.65) {
        this.tone(140, 110, 0.04, 'triangle', 0.02);
      }
    }
  }
}
