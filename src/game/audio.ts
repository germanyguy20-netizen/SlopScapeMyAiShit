// Synthesized Web Audio SFX engine + uploaded MP3 track controller for all levels and exit climaxes.

export interface MusicTrackConfig {
  id: 'new_death' | 'former_gardens' | 'death_defiance';
  title: string;
  src: string;
  exitStart: number;
}

export interface EarlyMusicTrackConfig {
  id: 'kenophobia' | 'dimension' | 'new_death_early';
  title: string;
  src: string;
}

export const EARLY_MUSIC_TRACKS: readonly EarlyMusicTrackConfig[] = [
  {
    id: 'kenophobia',
    title: 'Kenophobia',
    src: '/assets/aistudio/DIGITAL_DESCENDANT_-_Kenophobia__SPOTISAVER__0586c979.mp3',
  },
  {
    id: 'dimension',
    title: 'Dimension',
    src: '/assets/aistudio/DIGITAL_DESCENDANT_-_Dimension__SPOTISAVER__5a8931a9.mp3',
  },
  {
    id: 'new_death_early',
    title: 'A Delightful New Death (Early)',
    src: '/assets/aistudio/DIGITAL_DESCENDANT_-_A_Delightful_New_Death__SPOTISAVER__4b41e7cb.mp3',
  },
] as const;

export const MUSIC_TRACKS: readonly MusicTrackConfig[] = [
  {
    id: 'new_death',
    title: 'A Delightful New Death',
    src: '/assets/aistudio/A_Delightful_New_Death_86286f96.mp3',
    exitStart: 286, // 4:46
  },
  {
    id: 'former_gardens',
    title: 'Former Gardens',
    src: '/assets/aistudio/Former_Gardens_d883c9ee.mp3',
    exitStart: 319, // 5:19
  },
  {
    id: 'death_defiance',
    title: 'Death Defiance',
    src: '/assets/aistudio/Death_Defiance_c57cae57.mp3',
    exitStart: 290, // 4:50
  },
] as const;

export const BOSS_MUSIC_TRACK = {
  id: 'find_your_flame',
  title: 'Find your Flame',
  src: '/assets/aistudio/DIGITAL_DESCENDANT_hongmika_-_Find_your_Flame__SPOTISAVER__.mp3',
} as const;

type MusicPool = 'early' | 'late' | 'boss';
type MusicMode = 'none' | 'early' | 'main' | 'exit' | 'boss';

const MAIN_VOLUME = 0.168;
const EXIT_VOLUME = 0.216;
const BOSS_VOLUME = 0.216;

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private earlyAudioEls: (HTMLAudioElement | null)[] = EARLY_MUSIC_TRACKS.map(() => null);
  private lateAudioEls: (HTMLAudioElement | null)[] = MUSIC_TRACKS.map(() => null);
  private bossAudioEls: (HTMLAudioElement | null)[] = [null];
  private currentPool: MusicPool | null = null;
  private currentTrackIdx: number | null = null;
  private lastEarlyTrackIdx = -1;
  private lastMainTrackIdx = -1;
  private musicMode: MusicMode = 'none';
  private musicPaused = false;
  private seekToken = 0;

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMusicMuteState();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.syncMusicMuteState();
    return this.muted;
  }

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    // Retry active track playback if autoplay was blocked prior to user gesture
    if (this.musicMode !== 'none' && !this.musicPaused && !this.muted) {
      const el = this.getActiveAudio();
      if (el && el.paused) {
        el.play().catch(() => {});
      }
    }
  }

  preloadMusic(): void {
    if (typeof Audio === 'undefined') return;
    for (let i = 0; i < EARLY_MUSIC_TRACKS.length; i++) {
      this.getOrCreateAudio('early', i);
    }
    for (let i = 0; i < MUSIC_TRACKS.length; i++) {
      this.getOrCreateAudio('late', i);
    }
    this.getOrCreateAudio('boss', 0);
  }

  playLevelMusic(level: number): void {
    if (level >= 10) {
      this.startTrack('boss', 0, 'boss', 0);
      return;
    }
    if (level < 6) {
      const preferred = Math.max(0, level - 1) % EARLY_MUSIC_TRACKS.length;
      const idx = this.pickTrackIndex(EARLY_MUSIC_TRACKS.length, preferred, this.lastEarlyTrackIdx);
      this.lastEarlyTrackIdx = idx;
      this.startTrack('early', idx, 'early', 0);
      return;
    }
    const preferred = (level - 6) % MUSIC_TRACKS.length;
    const idx = this.pickTrackIndex(MUSIC_TRACKS.length, preferred, this.lastMainTrackIdx);
    this.lastMainTrackIdx = idx;
    this.startTrack('late', idx, 'main', 0);
  }

  playExitMusic(): void {
    if (this.musicMode !== 'main' || this.currentPool !== 'late' || this.currentTrackIdx === null) {
      return;
    }
    const idx = this.currentTrackIdx;
    const startSec = MUSIC_TRACKS[idx].exitStart;
    this.startTrack('late', idx, 'exit', startSec);
  }

  pauseMusic(): void {
    this.musicPaused = true;
    const el = this.getActiveAudio();
    if (el && !el.paused) {
      el.pause();
    }
  }

  resumeMusic(): void {
    this.musicPaused = false;
    if (this.musicMode === 'none' || this.muted) return;
    const el = this.getActiveAudio();
    if (el && el.paused) {
      el.play().catch(() => {});
    }
  }

  stopMusic(): void {
    this.seekToken += 1;
    this.musicMode = 'none';
    this.musicPaused = false;
    this.forEachAudio((el) => {
      if (!el.paused) el.pause();
    });
    this.currentPool = null;
    this.currentTrackIdx = null;
  }

  private getPoolEls(pool: MusicPool): (HTMLAudioElement | null)[] {
    if (pool === 'early') return this.earlyAudioEls;
    if (pool === 'late') return this.lateAudioEls;
    return this.bossAudioEls;
  }

  private getActiveAudio(): HTMLAudioElement | null {
    if (this.currentPool === null || this.currentTrackIdx === null) return null;
    return this.getPoolEls(this.currentPool)[this.currentTrackIdx] ?? null;
  }

  private forEachAudio(fn: (el: HTMLAudioElement, pool: MusicPool, idx: number) => void): void {
    for (let i = 0; i < this.earlyAudioEls.length; i++) {
      const el = this.earlyAudioEls[i];
      if (el) fn(el, 'early', i);
    }
    for (let i = 0; i < this.lateAudioEls.length; i++) {
      const el = this.lateAudioEls[i];
      if (el) fn(el, 'late', i);
    }
    for (let i = 0; i < this.bossAudioEls.length; i++) {
      const el = this.bossAudioEls[i];
      if (el) fn(el, 'boss', i);
    }
  }

  private pickTrackIndex(length: number, preferredIdx: number, avoidIdx: number): number {
    if (preferredIdx !== avoidIdx || length <= 1) return preferredIdx;
    return this.pickRandomTrackIndex(length, avoidIdx);
  }

  private pickRandomTrackIndex(length: number, avoidIdx: number): number {
    const candidates: number[] = [];
    for (let i = 0; i < length; i++) {
      if (i !== avoidIdx) candidates.push(i);
    }
    if (candidates.length === 0) return 0;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  private getOrCreateAudio(pool: MusicPool, idx: number): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    const poolEls = this.getPoolEls(pool);
    const existing = poolEls[idx];
    if (existing) return existing;

    const src =
      pool === 'early'
        ? EARLY_MUSIC_TRACKS[idx].src
        : pool === 'late'
          ? MUSIC_TRACKS[idx].src
          : BOSS_MUSIC_TRACK.src;
    const exitStart = pool === 'late' ? MUSIC_TRACKS[idx].exitStart : null;
    const el = new Audio(src);
    el.preload = 'auto';
    el.muted = this.muted;
    el.volume = MAIN_VOLUME;

    el.addEventListener('timeupdate', () => {
      if (exitStart === null) return;
      if (this.currentPool !== pool || this.currentTrackIdx !== idx || this.musicMode !== 'main') return;
      // Keep late-level playback inside the main section (before the exit climax)
      if (el.currentTime >= exitStart - 0.35) {
        try {
          el.currentTime = 0;
        } catch {
          // ignore seek error before metadata
        }
      }
    });

    el.addEventListener('ended', () => {
      if (this.currentPool !== pool || this.currentTrackIdx !== idx || this.musicMode === 'none' || this.musicPaused) {
        return;
      }
      const restartAt = this.musicMode === 'exit' && exitStart !== null ? exitStart : 0;
      try {
        el.currentTime = restartAt;
      } catch {
        // ignore seek error
      }
      if (!this.muted) {
        el.play().catch(() => {});
      }
    });

    poolEls[idx] = el;
    return el;
  }

  private startTrack(pool: MusicPool, idx: number, mode: Exclude<MusicMode, 'none'>, startSec: number): void {
    const token = ++this.seekToken;
    const targetVolume = mode === 'exit' ? EXIT_VOLUME : mode === 'boss' ? BOSS_VOLUME : MAIN_VOLUME;

    // Pause any other playing track across all pools immediately
    this.forEachAudio((other, otherPool, otherIdx) => {
      if (otherPool === pool && otherIdx === idx) return;
      if (!other.paused) {
        other.pause();
      }
    });

    this.currentPool = pool;
    this.currentTrackIdx = idx;
    this.musicMode = mode;
    this.musicPaused = false;

    const el = this.getOrCreateAudio(pool, idx);
    if (!el) return;

    el.volume = targetVolume;
    el.muted = this.muted;

    const seekAndPlay = () => {
      if (
        this.seekToken !== token ||
        this.currentPool !== pool ||
        this.currentTrackIdx !== idx ||
        this.musicMode !== mode
      ) {
        return;
      }
      try {
        const clampedStart =
          Number.isFinite(el.duration) && el.duration > 0
            ? Math.min(Math.max(0, startSec), Math.max(0, el.duration - 1))
            : startSec;
        if (Math.abs(el.currentTime - clampedStart) > 0.4) {
          el.currentTime = clampedStart;
        }
      } catch {
        // ignore seek failure if media not seekable yet
      }
      if (!this.musicPaused && !this.muted) {
        el.play().catch(() => {});
      }
    };

    if (el.readyState >= 1) {
      seekAndPlay();
    } else {
      const onLoaded = () => {
        el.removeEventListener('loadedmetadata', onLoaded);
        seekAndPlay();
      };
      el.addEventListener('loadedmetadata', onLoaded);
      // Kick off loading if not started
      if (el.networkState === 0) {
        el.load();
      }
    }
  }

  private syncMusicMuteState(): void {
    this.forEachAudio((el) => {
      el.muted = this.muted;
    });
    if (this.musicMode === 'none' || this.musicPaused) return;
    const active = this.getActiveAudio();
    if (!active) return;
    if (this.muted) {
      if (!active.paused) active.pause();
    } else if (active.paused) {
      active.play().catch(() => {});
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

  heal(): void {
    this.tone(523.25, 659.25, 0.18, 'sine', 0.12);
    this.tone(659.25, 880, 0.24, 'triangle', 0.1, 0.07);
    this.tone(1046.5, 1174.66, 0.28, 'sine', 0.08, 0.14);
  }

  leverFlip(): void {
    this.noiseBurst(0.08, 0.11, 1400);
    this.tone(190, 95, 0.09, 'square', 0.09);
    this.tone(420, 660, 0.18, 'triangle', 0.1, 0.05);
  }

  plateLock(): void {
    this.tone(330, 523.25, 0.22, 'triangle', 0.12);
    this.tone(659.25, 987.77, 0.3, 'sine', 0.11, 0.06);
    this.noiseBurst(0.14, 0.08, 2100);
  }

  clockChime(secsLeft: number): void {
    const pitchBoost = secsLeft <= 1 ? 1.18 : secsLeft === 2 ? 1.08 : 1.0;
    this.tone(196 * pitchBoost, 188 * pitchBoost, 0.72, 'triangle', 0.19);
    this.tone(392 * pitchBoost, 378 * pitchBoost, 0.56, 'sine', 0.13);
    this.tone(587 * pitchBoost, 560 * pitchBoost, 0.38, 'sine', 0.07);
    this.noiseBurst(0.06, 0.07, 1500);
  }

  bossSlam(): void {
    this.noiseBurst(0.32, 0.19, 680);
    this.tone(135, 38, 0.42, 'sawtooth', 0.18);
    this.tone(90, 32, 0.48, 'sine', 0.2);
  }

  bossShieldBreak(): void {
    this.noiseBurst(0.28, 0.15, 3200);
    this.tone(880, 1760, 0.18, 'triangle', 0.13);
    this.tone(659, 1318, 0.28, 'sine', 0.11, 0.04);
    this.tone(160, 48, 0.44, 'sawtooth', 0.16);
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
}
