import { SoundEngine } from './audio';
import { ABILITIES, ENEMIES, ENEMY_IDS, MODIFIER_IDS, MODIFIERS, QTE_KEYS } from './catalog';
import { pickLevelBlueprint } from './levels';
import {
  AbilityId,
  ActiveEyePopup,
  ActiveQtePrompt,
  BlotHudState,
  BlotSplatter,
  BossHudState,
  EnemyId,
  GamePhase,
  HudSnapshot,
  JumpPad,
  LevelBlueprint,
  ModifierId,
  Platform,
  SaveRecord,
  ScreenCheckCue,
  Vec2,
} from './types';

const SAVE_KEY = 'peregruz_save_v1';
const MAX_LEVELS = 10;
const CLOCK_MAX_WINDUP = 30;
const KONAMI_SEQUENCE = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'KeyB',
  'KeyA',
] as const;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
  lineWidth: number;
}

interface GiftEntity {
  id: number;
  x: number;
  y: number;
  baseY: number;
  phase: number;
  decoy?: boolean;
  life?: number;
  armTimer?: number;
}

interface HeartEntity {
  id: number;
  x: number;
  y: number;
  baseY: number;
  phase: number;
}

interface BossLeverEntity {
  id: number;
  x: number;
  y: number; // platform top surface Y
  pulled: boolean;
  anim: number; // 0 = locked left, 1 = pulled right
  label: string;
}

interface BossPlateEntity {
  id: number;
  x: number;
  y: number; // platform top surface Y
  w: number;
  progress: number; // 0..1
  completed: boolean;
  requiresLevers: boolean;
  unlocked: boolean;
  label: string;
}

interface DasherEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  state: 'orbit' | 'aim' | 'dash' | 'recover' | 'stun';
  timer: number;
  targetX: number;
  targetY: number;
  angle: number;
  hitDone: boolean;
}

interface GhostEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  stunTimer: number;
  knockTimer: number;
}

interface LaserBeam {
  axis: 'h' | 'v';
  pos: number; // y if h, x if v
  thickness: number;
  timer: number;
  warnDuration: number;
  fireDuration: number;
  fired: boolean;
  parried: boolean;
}

interface MineEntity {
  x: number;
  y: number;
  timer: number;
  maxTimer: number;
  radius: number;
  exploded: boolean;
}

interface SpikeEntity {
  x: number;
  y: number; // ground surface y
  w: number;
  h: number;
  timer: number;
  warnDuration: number;
  activeDuration: number;
}

interface GearEntity {
  id: number;
  x: number;
  y: number;
  baseY: number;
  phase: number;
  rot: number;
}

interface ClockEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  timeLeft: number;
  maxTime: number;
  unleashed: boolean;
  stunTimer: number;
  gearSpawnTimer: number;
  handAngle: number;
  lastBellSecond: number;
  bellPulse: number;
}

interface TrailSample {
  x: number;
  y: number;
  facing: number;
  t: number;
}

interface EchoEntity {
  delay: number;
  x: number;
  y: number;
  facing: number;
  active: boolean;
  cooldown: number;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  friendly: boolean;
  homingBoss?: boolean;
  life: number;
}

interface Afterimage {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  life: number;
  maxLife: number;
}

interface BossWave {
  x: number;
  y: number; // floor Y
  vx: number;
  w: number;
  h: number;
  life: number;
  parried: boolean;
}

interface BossEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  state:
    | 'hover'
    | 'aim_dash'
    | 'dash'
    | 'aim_slam'
    | 'slam'
    | 'charge_sweep'
    | 'sweep'
    | 'spiral'
    | 'cataclysm'
    | 'collapse_vortex'
    | 'guillotine'
    | 'exposed'
    | 'stagger'
    | 'dying';
  stateTimer: number;
  attackTimer: number;
  attentionTimer: number;
  giftTimer: number;
  hazardTimer: number;
  spiralShotTimer: number;
  targetX: number;
  targetY: number;
  dashHitDone: boolean;
  dashComboLeft: number;
  sweepAngle: number;
  sweepSpeed: number;
  sweepBeams: number;
  sweepParryCooldown: number;
  parriedSweepBeams: number[];
  phaseAttackStep: number;
  rot: number;
  flashTimer: number;
  shieldEyes: number;
  shieldQte: number;
  pulsePhase: number;
  lastAttack: string;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onSnapshot: (snap: HudSnapshot) => void;
  private sound = new SoundEngine();

  private rafId: number | null = null;
  private lastTs = 0;
  private uiEmitTimer = 0;
  private worldTime = 0;

  private phase: GamePhase = 'TITLE';
  private level = 1;
  private blueprint: LevelBlueprint = pickLevelBlueprint(1);
  private platforms: Platform[] = [];
  private jumpPads: JumpPad[] = [];

  // Camera
  private camX = 0;
  private camY = 0;
  private shakeTime = 0;
  private shakeMag = 0;
  private hitstop = 0;
  private viewW = 1280;
  private viewH = 720;
  private dpr = 1;

  // Player state
  private player = {
    x: 760,
    y: 700,
    w: 28,
    h: 42,
    vx: 0,
    vy: 0,
    facing: 1,
    grounded: false,
    wallDir: 0, // -1 left wall, 1 right wall
    coyote: 0,
    jumpBuffer: 0,
    jumpsLeft: 2,
    dropThrough: 0,
    invuln: 0,
    hp: 4,
    maxHp: 4,
    parryActive: 0,
    parrySuccessTimer: 0,
    dashActive: 0,
    dashDir: 1,
    squashX: 1,
    squashY: 1,
    scarf: [] as Vec2[],
  };

  // Input state
  private keys = new Set<string>();
  private jumpHeld = false;
  private controlInvertTimer = 0;

  // Gamepad state
  private gamepadConnected = false;
  private gpMoveX = 0;
  private gpDown = false;
  private gpJumpHeld = false;
  private prevGpButtons: boolean[] = [];
  private gpNavCooldown = 0;
  private handleGamepadConnectedBound: (e: GamepadEvent) => void;
  private handleGamepadDisconnectedBound: (e: GamepadEvent) => void;

  // Progression & Run stats
  private score = 0;
  private parryCount = 0;
  private combo = 0;
  private comboTimer = 0;
  private elapsedSec = 0;
  private deaths = 0;
  private lastDamageBy: string | null = null;
  private save: SaveRecord = { bestLevel: 1, bestScore: 0, bestTimeSec: null, victories: 0 };

  // Active enemies (map id -> tier/count)
  private enemyTiers = new Map<EnemyId, number>();
  private abilities = new Map<AbilityId, number>();
  private abilityCooldowns = new Map<AbilityId, number>();
  private timeSlowTimer = 0;
  private flashOverlay = 0;
  private damageOverlay = 0;
  private parryOverlay = 0;
  private parryImpactPoint: Vec2 | null = null;

  // Draft
  private draftEnemies: EnemyId[] = [];
  private draftEnemyPicks = 1;
  private draftAbilities: AbilityId[] = [];
  private draftModifiers: ModifierId[] = [];
  private activeModifiers = new Map<ModifierId, number>();
  private tempBoostedEnemies: EnemyId[] = [];
  private abilityDraftsUsed = 0;
  private darknessCanvas: HTMLCanvasElement | null = null;

  // Entities
  private nextId = 1;
  private gifts: GiftEntity[] = [];
  private hearts: HeartEntity[] = [];
  private giftsTotal = 4;
  private giftsCollected = 0;
  private tookDamageThisLevel = false;
  private lastLevelPerfect = false;
  private exitPos: Vec2 | null = null;
  private exitPulse = 0;

  private dashers: DasherEntity[] = [];
  private ghosts: GhostEntity[] = [];
  private lasers: LaserBeam[] = [];
  private mines: MineEntity[] = [];
  private spikes: SpikeEntity[] = [];
  private projectiles: Projectile[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private shockwaves: Shockwave[] = [];
  private afterimages: Afterimage[] = [];

  private eyePopups: ActiveEyePopup[] = [];
  private qtePrompts: ActiveQtePrompt[] = [];
  private stopCheck: ScreenCheckCue | null = null;
  private stopStillTimer = 0;
  private jumpCheck: ScreenCheckCue | null = null;
  private blot: BlotHudState | null = null;
  private blotTargetSplats: BlotSplatter[] = [];

  private clock: ClockEntity | null = null;
  private gears: GearEntity[] = [];
  private echoes: EchoEntity[] = [];
  private playerTrail: TrailSample[] = [];
  private trailSampleTimer = 0;

  // Spawn timers for enemies
  private enemyTimers = new Map<EnemyId, number>();
  private boss: BossEntity | null = null;
  private bossLevers: BossLeverEntity[] = [];
  private bossPlates: BossPlateEntity[] = [];
  private bossWaves: BossWave[] = [];
  private isTrainingBoss = false;
  private konamiIndex = 0;

  // Banner
  private bannerText: string | null = null;
  private bannerTone: HudSnapshot['bannerTone'] = 'neutral';
  private bannerTimer = 0;

  // Ambient dust / lamps
  private ambientMotes: Array<{ x: number; y: number; r: number; s: number; a: number }> = [];

  // Bound event listeners
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handleResizeBound: () => void;
  private handleContextMenuBound: (e: MouseEvent) => void;
  private handleMouseDownBound: (e: MouseEvent) => void;

  constructor(canvas: HTMLCanvasElement, onSnapshot: (snap: HudSnapshot) => void) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.onSnapshot = onSnapshot;

    this.loadSave();
    this.initAmbient();

    this.handleKeyDownBound = this.handleKeyDown.bind(this);
    this.handleKeyUpBound = this.handleKeyUp.bind(this);
    this.handleResizeBound = this.handleResize.bind(this);
    this.handleContextMenuBound = (e: MouseEvent) => {
      if (this.phase === 'PLAYING') {
        e.preventDefault();
      }
    };
    this.handleMouseDownBound = (e: MouseEvent) => {
      this.sound.unlock();
      if (this.phase === 'PLAYING' && e.button === 2) {
        e.preventDefault();
        this.triggerParry();
      }
    };

    this.handleGamepadConnectedBound = () => {
      this.gamepadConnected = true;
      this.sound.unlock();
      this.showBanner('Геймпад подключён', 'emerald', 2.0);
      this.emitSnapshot();
    };
    this.handleGamepadDisconnectedBound = () => {
      const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
      this.gamepadConnected = Array.from(pads).some((p) => p !== null);
      this.gpMoveX = 0;
      this.gpDown = false;
      this.gpJumpHeld = false;
      this.prevGpButtons = [];
      this.emitSnapshot();
    };

    window.addEventListener('keydown', this.handleKeyDownBound, { passive: false });
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('gamepadconnected', this.handleGamepadConnectedBound);
    window.addEventListener('gamepaddisconnected', this.handleGamepadDisconnectedBound);
    this.canvas.addEventListener('contextmenu', this.handleContextMenuBound);
    this.canvas.addEventListener('mousedown', this.handleMouseDownBound);

    if (typeof navigator.getGamepads === 'function') {
      this.gamepadConnected = Array.from(navigator.getGamepads()).some((p) => p !== null);
    }

    this.handleResize();
    this.setupTitleBackdrop();
    this.emitSnapshot();
    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('gamepadconnected', this.handleGamepadConnectedBound);
    window.removeEventListener('gamepaddisconnected', this.handleGamepadDisconnectedBound);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenuBound);
    this.canvas.removeEventListener('mousedown', this.handleMouseDownBound);
    this.sound.stopMusic();
  }

  private loadSave(): void {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SaveRecord>;
        this.save = {
          bestLevel: parsed.bestLevel ?? 1,
          bestScore: parsed.bestScore ?? 0,
          bestTimeSec: parsed.bestTimeSec ?? null,
          victories: parsed.victories ?? 0,
        };
      }
    } catch {
      // ignore storage errors
    }
  }

  private writeSave(): void {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.save));
    } catch {
      // ignore
    }
  }

  private initAmbient(): void {
    this.ambientMotes = [];
    for (let i = 0; i < 42; i++) {
      this.ambientMotes.push({
        x: Math.random() * 1600,
        y: Math.random() * 900,
        r: 1 + Math.random() * 2.2,
        s: 8 + Math.random() * 18,
        a: 0.08 + Math.random() * 0.2,
      });
    }
  }

  private setupTitleBackdrop(): void {
    this.blueprint = pickLevelBlueprint(1);
    this.platforms = this.blueprint.platforms.map((p) => ({
      ...p,
      moving: p.moving ? { ...p.moving, baseX: p.x, baseY: p.y } : undefined,
    }));
    this.jumpPads = this.blueprint.jumpPads.map((j) => ({ ...j }));
    this.gifts = this.blueprint.giftAnchors.slice(0, 6).map((a, idx) => ({
      id: this.nextId++,
      x: a.x,
      y: a.y,
      baseY: a.y,
      phase: idx * 1.1,
    }));
    this.player.x = this.blueprint.spawn.x;
    this.player.y = this.blueprint.spawn.y - this.player.h;
    this.initScarf();
  }

  private handleResize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.viewW = Math.max(320, rect.width || window.innerWidth);
    this.viewH = Math.max(240, rect.height || window.innerHeight);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.viewW * this.dpr);
    this.canvas.height = Math.round(this.viewH * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  // --- Public Controls called by React UI ---

  toggleMute(): void {
    this.sound.unlock();
    this.sound.toggleMute();
    this.emitSnapshot();
  }

  startNewRun(): void {
    this.sound.unlock();
    this.sound.preloadMusic();
    this.level = 1;
    this.score = 0;
    this.parryCount = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.elapsedSec = 0;
    this.deaths = 0;
    this.lastDamageBy = null;
    this.timeSlowTimer = 0;
    this.controlInvertTimer = 0;
    this.tookDamageThisLevel = false;
    this.lastLevelPerfect = false;
    this.isTrainingBoss = false;
    this.konamiIndex = 0;

    this.player.maxHp = 4;
    this.player.hp = 4;

    // No starting ability: unlocked only 3 times during the run (entering levels 3, 6, 9)
    this.abilities.clear();
    this.abilityCooldowns.clear();
    this.abilityDraftsUsed = 0;
    this.activeModifiers.clear();
    this.tempBoostedEnemies = [];
    this.draftModifiers = [];

    // Start with 2 random distinct enemies
    this.enemyTiers.clear();
    const pool = [...ENEMY_IDS];
    this.shuffle(pool);
    const starterPool = pool.slice(0, 2);
    for (const id of starterPool) {
      this.enemyTiers.set(id, 1);
    }

    this.loadLevel(1);
    this.phase = 'PLAYING';
    const names = starterPool.map((id) => ENEMIES[id].name).join(', ');
    this.showBanner(`Уровень 1 · Враги: ${names}`, 'amber', 2.8);
    this.emitSnapshot();
  }

  togglePause(): void {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.keys.clear();
      this.sound.pauseMusic();
      this.emitSnapshot();
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.lastTs = performance.now();
      this.sound.resumeMusic();
      this.emitSnapshot();
    }
  }

  returnToTitle(): void {
    this.phase = 'TITLE';
    this.isTrainingBoss = false;
    this.konamiIndex = 0;
    this.keys.clear();
    this.sound.stopMusic();
    this.clearTransients();
    this.setupTitleBackdrop();
    this.emitSnapshot();
  }

  startBossTraining(): void {
    this.sound.unlock();
    this.sound.preloadMusic();
    this.isTrainingBoss = true;
    this.konamiIndex = 0;
    this.level = MAX_LEVELS;
    this.score = 0;
    this.parryCount = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.elapsedSec = 0;
    this.deaths = 0;
    this.lastDamageBy = null;
    this.timeSlowTimer = 0;
    this.controlInvertTimer = 0;
    this.tookDamageThisLevel = false;
    this.lastLevelPerfect = false;

    this.player.maxHp = 4;
    this.player.hp = 4;

    // Balanced training kit matching a typical run entering Level 10
    this.abilities.clear();
    this.abilities.set('parry', 1);
    this.abilities.set('dash', 1);
    this.abilities.set('multijump', 1);
    this.abilityCooldowns.clear();
    this.abilityDraftsUsed = 3;
    this.activeModifiers.clear();
    this.tempBoostedEnemies = [];
    this.draftModifiers = [];
    this.enemyTiers.clear();

    this.loadLevel(MAX_LEVELS);
    this.phase = 'PLAYING';
    this.keys.clear();
    this.sound.bossPhase();
    this.showBanner('ТРЕНИРОВКА БОССА · Фаза 1: 6 подарков и 2 рычага!', 'amber', 3.6);
    this.emitSnapshot();
  }

  confirmDraft(
    selectedEnemies: EnemyId[],
    selectedAbility: AbilityId | null,
    selectedModifier: ModifierId | null = null
  ): void {
    this.sound.unlock();
    for (const id of selectedEnemies) {
      this.enemyTiers.set(id, (this.enemyTiers.get(id) ?? 0) + 1);
    }
    if (selectedAbility) {
      const nextLv = (this.abilities.get(selectedAbility) ?? 0) + 1;
      this.abilities.set(selectedAbility, nextLv);
      if (selectedAbility === 'vitality') {
        this.player.maxHp += 1;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1);
      }
    }
    // Previous level's escalation modifier expires after 1 level
    this.activeModifiers.clear();
    if (this.tempBoostedEnemies.length > 0) {
      for (const boostedId of this.tempBoostedEnemies) {
        const prevTier = this.enemyTiers.get(boostedId) ?? 1;
        if (prevTier > 1) {
          this.enemyTiers.set(boostedId, prevTier - 1);
        } else {
          this.enemyTiers.delete(boostedId);
        }
      }
      this.tempBoostedEnemies = [];
    }

    let eliteSquadApplied = false;
    if (selectedModifier) {
      this.activeModifiers.set(selectedModifier, 1);
      if (selectedModifier === 'double_trouble' && this.enemyTiers.size > 0) {
        const activeIds = Array.from(this.enemyTiers.keys());
        for (const targetId of activeIds) {
          this.enemyTiers.set(targetId, (this.enemyTiers.get(targetId) ?? 1) + 1);
        }
        this.tempBoostedEnemies = activeIds;
        eliteSquadApplied = true;
      }
    }
    this.level += 1;
    this.loadLevel(this.level);
    this.phase = 'PLAYING';

    if (this.level >= MAX_LEVELS) {
      this.sound.bossPhase();
      this.showBanner(
        selectedModifier
          ? `БОСС: АБСОЛЮТ · ${MODIFIERS[selectedModifier].name}!`
          : 'БОСС: АБСОЛЮТ · Собирай ядра и парируй!',
        'crimson',
        3.4,
      );
    } else if (eliteSquadApplied) {
      this.showBanner(`Уровень ${this.level} · Элитный отряд: все враги +1!`, 'crimson', 2.6);
    } else if (selectedModifier) {
      this.showBanner(`Уровень ${this.level} · Усложнение: ${MODIFIERS[selectedModifier].name}`, 'amber', 2.6);
    } else {
      this.showBanner(`Уровень ${this.level}: ${this.blueprint.name}`, 'amber', 2.4);
    }
    this.emitSnapshot();
  }

  clickEye(id: number): void {
    this.sound.unlock();
    const idx = this.eyePopups.findIndex((e) => e.id === id);
    if (idx === -1) return;
    const eye = this.eyePopups[idx];
    this.eyePopups.splice(idx, 1);
    this.sound.popEye();
    this.score += 55;
    this.bumpCombo();

    if (eye.isBoss && this.boss && this.boss.shieldEyes > 0) {
      this.boss.shieldEyes = Math.max(0, this.boss.shieldEyes - 1);
      if (this.boss.shieldEyes === 0 && this.boss.shieldQte === 0) {
        this.spawnFloatingText(this.boss.x, this.boss.y - this.boss.radius - 20, 'ЩИТ СНЯТ!', '#10B981', 22);
      }
      this.checkBossPhaseBreak();
    }
    this.emitSnapshot();
  }

  clickQte(id: number): void {
    this.sound.unlock();
    const idx = this.qtePrompts.findIndex((q) => q.id === id);
    if (idx === -1) return;
    this.resolveQteSuccess(idx);
  }

  wipeBlot(xPct: number, yPct: number): void {
    if (!this.blot) return;
    this.blot.ragX = xPct;
    this.blot.ragY = yPct;

    let wipedAny = false;
    for (let i = this.blot.splats.length - 1; i >= 0; i--) {
      const s = this.blot.splats[i];
      const dist = Math.hypot(s.xPct - xPct, s.yPct - yPct);
      if (dist < 13) {
        s.cleaned += 0.34;
        wipedAny = true;
        if (s.cleaned >= 1) {
          this.blot.splats.splice(i, 1);
          this.score += 15;
        }
      }
    }

    // If all spawned splats are wiped AND no pending splats left (or after full wipe once >= 2s passed)
    if (this.blot.splats.length === 0 && (this.blotTargetSplats.length === 0 || this.blot.elapsed >= 2.2)) {
      this.blot = null;
      this.blotTargetSplats = [];
      this.score += 75;
      this.bumpCombo();
      this.sound.qteHit();
      this.showBanner('ЭКРАН ЧИСТ! +75', 'emerald', 1.6);
      this.emitSnapshot();
      return;
    }

    if (wipedAny) {
      this.emitSnapshot();
    }
  }

  private spawnBlot(): void {
    const count = 8;
    const targets: BlotSplatter[] = [];
    for (let i = 0; i < count; i++) {
      targets.push({
        id: this.nextId++,
        xPct: 16 + Math.random() * 68,
        yPct: 18 + Math.random() * 58,
        size: 135 + Math.random() * 95,
        rot: Math.random() * 360,
        cleaned: 0,
      });
    }
    this.blotTargetSplats = targets;
    this.blot = {
      splats: [targets.shift()!],
      ragX: 12 + Math.random() * 76,
      ragY: 20 + Math.random() * 56,
      elapsed: 0,
    };
    this.sound.telegraph('eye');
    this.showBanner('КЛЯКСА! Возьми тряпку и сотри грязь!', 'amber', 2.4);
  }

  private updateBlot(dt: number): void {
    if (!this.blot) return;
    this.blot.elapsed += dt;

    // Progressively drop remaining mud splats over 5 seconds
    if (this.blotTargetSplats.length > 0 && this.blot.elapsed < 5.1) {
      const expectedTotal = Math.min(8, 1 + Math.floor((this.blot.elapsed / 5.0) * 7.5));
      const alreadyDropped = 8 - this.blotTargetSplats.length;
      if (alreadyDropped < expectedTotal) {
        const next = this.blotTargetSplats.shift();
        if (next) {
          this.blot.splats.push(next);
          this.sound.telegraph('mine');
        }
      }
    }
  }

  triggerAbilityButton(id: AbilityId): void {
    this.sound.unlock();
    if (this.phase !== 'PLAYING') return;
    if (id === 'parry') this.triggerParry();
    if (id === 'dash') this.triggerDash();
    if (id === 'flash') this.triggerFlash();
    if (id === 'timeslow') this.triggerTimeSlow();
  }

  // Mobile/Touch virtual inputs support
  setVirtualKey(code: string, down: boolean): void {
    this.sound.unlock();
    if (down) {
      this.keys.add(code);
      if (code === 'Space') {
        this.player.jumpBuffer = 0.14;
        this.jumpHeld = true;
      }
    } else {
      this.keys.delete(code);
      if (code === 'Space') {
        this.jumpHeld = false;
        if (this.player.vy < -220) this.player.vy *= 0.56;
      }
    }
  }

  private clearTransients(): void {
    this.dashers = [];
    this.ghosts = [];
    this.lasers = [];
    this.mines = [];
    this.spikes = [];
    this.projectiles = [];
    this.particles = [];
    this.floatingTexts = [];
    this.shockwaves = [];
    this.afterimages = [];
    this.eyePopups = [];
    this.qtePrompts = [];
    this.stopCheck = null;
    this.stopStillTimer = 0;
    this.jumpCheck = null;
    this.blot = null;
    this.blotTargetSplats = [];
    this.clock = null;
    this.gears = [];
    this.echoes = [];
    this.playerTrail = [];
    this.trailSampleTimer = 0;
    this.boss = null;
    this.bossLevers = [];
    this.bossPlates = [];
    this.bossWaves = [];
    this.hearts = [];
    this.exitPos = null;
    this.controlInvertTimer = 0;
    this.timeSlowTimer = 0;
  }

  private loadLevel(lvl: number): void {
    this.clearTransients();
    this.blueprint = pickLevelBlueprint(lvl);
    this.platforms = this.blueprint.platforms.map((p) => ({
      ...p,
      moving: p.moving ? { ...p.moving, baseX: p.x, baseY: p.y } : undefined,
    }));
    this.jumpPads = this.blueprint.jumpPads.map((j) => ({ ...j }));

    this.player.x = this.blueprint.spawn.x - this.player.w / 2;
    this.player.y = this.blueprint.spawn.y - this.player.h;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.grounded = false;
    this.player.invuln = 1.2;
    this.player.parryActive = 0;
    this.player.dashActive = 0;
    this.player.jumpsLeft = this.getMaxJumps();
    this.initScarf();

    // Reset active cooldowns and transient hitstop cleanly
    this.abilityCooldowns.clear();
    this.hitstop = 0;
    this.parryImpactPoint = null;
    this.shakeTime = 0;

    // Camera immediately centers on spawn
    this.camX = this.player.x - this.viewW / 2;
    this.camY = this.player.y - this.viewH / 2;
    this.clampCamera();

    const heartChance = lvl > 1 && this.lastLevelPerfect ? 0.66 : 0.33;
    this.tookDamageThisLevel = false;

    this.sound.playLevelMusic(lvl);

    if (lvl >= MAX_LEVELS) {
      this.gifts = [];
      this.giftsTotal = 0;
      this.giftsCollected = 0;
      this.initBoss();
      this.setupBossPhase(1);
      return;
    }

    // Regular level gifts: 9 on lvl 1 scaling smoothly up to 16 on lvl 9 (+7 for Overloaded Gifts modifier)
    const safeAnchors = this.blueprint.giftAnchors.filter((a) => this.isSpotClearOfWalls(a.x, a.y));
    const extraGifts = (this.activeModifiers.get('more_gifts') ?? 0) * 7;
    this.giftsTotal = Math.min(safeAnchors.length, 8 + Math.ceil(lvl * 0.9) + extraGifts);
    this.giftsCollected = 0;
    const anchors = [...safeAnchors];
    this.shuffle(anchors);
    // Prefer anchors away from immediate spawn spot
    anchors.sort((a, b) => {
      const da = Math.hypot(a.x - this.blueprint.spawn.x, a.y - this.blueprint.spawn.y);
      const db = Math.hypot(b.x - this.blueprint.spawn.x, b.y - this.blueprint.spawn.y);
      return db > 140 && da <= 140 ? 1 : da > 140 && db <= 140 ? -1 : 0;
    });

    this.gifts = anchors.slice(0, this.giftsTotal).map((a, idx) => ({
      id: this.nextId++,
      x: a.x,
      y: a.y,
      baseY: a.y,
      phase: idx * 0.9,
    }));

    this.maybeSpawnHeart(heartChance, this.gifts);

    // Initialize enemies with staggered start timers so player gets 1.4s to read the arena
    this.enemyTimers.clear();
    let stagger = 1.4;
    for (const [id, tier] of this.enemyTiers.entries()) {
      if (id === 'dasher') {
        const count = Math.min(2, tier);
        for (let i = 0; i < count; i++) {
          this.dashers.push({
            x: i === 0 ? 160 : this.blueprint.width - 160,
            y: 160 + i * 90,
            vx: 0,
            vy: 0,
            state: 'orbit',
            timer: stagger + i * 1.1,
            targetX: this.player.x,
            targetY: this.player.y,
            angle: 0,
            hitDone: false,
          });
        }
      } else if (id === 'ghost') {
        const count = Math.min(2, tier);
        for (let i = 0; i < count; i++) {
          this.ghosts.push({
            x: i === 0 ? 140 : this.blueprint.width - 140,
            y: 140,
            vx: 0,
            vy: 0,
            stunTimer: 0,
            knockTimer: 0,
          });
        }
      } else if (id === 'clock') {
        const startT = Math.max(12, 18 - (tier - 1) * 2.5);
        this.clock = {
          x: this.blueprint.width / 2,
          y: 130,
          vx: 0,
          vy: 0,
          angle: Math.PI / 2,
          timeLeft: Math.min(CLOCK_MAX_WINDUP, startT),
          maxTime: CLOCK_MAX_WINDUP,
          unleashed: false,
          stunTimer: 0,
          gearSpawnTimer: 1.5,
          handAngle: 0,
          lastBellSecond: 4,
          bellPulse: 0,
        };
        this.spawnGear();
        this.spawnGear();
      } else if (id === 'echo') {
        const count = Math.min(2, tier);
        for (let i = 0; i < count; i++) {
          this.echoes.push({
            delay: 0.95 + i * 0.72,
            x: this.player.x,
            y: this.player.y,
            facing: 1,
            active: false,
            cooldown: 0,
          });
        }
      } else {
        this.enemyTimers.set(id, stagger);
        stagger += 0.85;
      }
    }
  }

  private initBoss(): void {
    this.boss = {
      x: this.blueprint.width / 2,
      y: 230,
      vx: 0,
      vy: 0,
      radius: 72,
      hp: 3,
      maxHp: 3,
      phase: 1,
      state: 'hover',
      stateTimer: 0.9,
      attackTimer: 0.9,
      attentionTimer: 2.2,
      giftTimer: 0.8,
      hazardTimer: 3.4,
      spiralShotTimer: 0,
      targetX: this.blueprint.width / 2,
      targetY: 230,
      dashHitDone: false,
      dashComboLeft: 0,
      sweepAngle: 0,
      sweepSpeed: 0,
      sweepBeams: 2,
      sweepParryCooldown: 0,
      parriedSweepBeams: [],
      phaseAttackStep: 0,
      rot: 0,
      flashTimer: 0,
      shieldEyes: 0,
      shieldQte: 0,
      pulsePhase: 0,
      lastAttack: '',
    };
  }

  private setupBossPhase(phase: 1 | 2 | 3): void {
    const b = this.boss;
    if (!b) return;
    b.phase = phase;
    b.state = 'stagger';
    b.stateTimer = phase === 1 ? 0.9 : 1.15;
    b.attackTimer = 0.9;
    b.attentionTimer = phase === 3 ? 2.4 : 3.0;
    b.giftTimer = 0.7;
    b.hazardTimer = phase === 3 ? 2.8 : phase === 2 ? 3.4 : 4.2;
    b.spiralShotTimer = 0;
    b.dashComboLeft = 0;
    b.sweepParryCooldown = 0;
    b.parriedSweepBeams = [];
    b.phaseAttackStep = 0;
    b.lastAttack = '';
    b.vx = 0;
    b.vy = 0;

    // Clear old hazards between phases
    this.lasers = [];
    this.projectiles = [];
    this.mines = [];
    this.spikes = [];
    this.eyePopups = [];
    this.qtePrompts = [];
    this.stopCheck = null;
    this.jumpCheck = null;
    this.blot = null;
    this.blotTargetSplats = [];
    this.gifts = [];
    this.hearts = [];
    this.ghosts = [];
    this.bossLevers = [];
    this.bossPlates = [];
    this.bossWaves = [];
    b.shieldEyes = 0;
    b.shieldQte = 0;

    this.giftsCollected = 0;
    if (phase === 1) {
      this.giftsTotal = 6;
      this.bossLevers = [
        { id: this.nextId++, x: 220, y: 545, pulled: false, anim: 0, label: 'РЫЧАГ' },
        { id: this.nextId++, x: 1660, y: 545, pulled: false, anim: 0, label: 'РЫЧАГ' },
      ];
      this.spawnBossCoreGifts(3);
      this.showBanner('ФАЗА 1 · Собери 6 подарков и дёрни 2 рычага!', 'amber', 3.6);
    } else if (phase === 2) {
      this.giftsTotal = 8;
      this.bossPlates = [
        { id: this.nextId++, x: 280, y: 745, w: 120, progress: 0, completed: false, requiresLevers: false, unlocked: true, label: 'ПЕЧАТЬ' },
        { id: this.nextId++, x: 1600, y: 745, w: 120, progress: 0, completed: false, requiresLevers: false, unlocked: true, label: 'ПЕЧАТЬ' },
      ];
      this.spawnBossCoreGifts(4);
      this.ghosts.push({
        x: 120,
        y: 160,
        vx: 0,
        vy: 0,
        stunTimer: 0,
        knockTimer: 0,
      });
      this.showBanner('ФАЗА 2 · Собери 8 подарков и заряди 2 плиты-печати!', 'amber', 3.8);
    } else {
      this.giftsTotal = 10;
      this.bossLevers = [
        { id: this.nextId++, x: 210, y: 545, pulled: false, anim: 0, label: 'РЫЧАГ' },
        { id: this.nextId++, x: 1670, y: 545, pulled: false, anim: 0, label: 'РЫЧАГ' },
      ];
      this.bossPlates = [
        { id: this.nextId++, x: 940, y: 690, w: 152, progress: 0, completed: false, requiresLevers: true, unlocked: false, label: 'ПЕРЕГРУЗ' },
      ];
      this.spawnBossCoreGifts(4);
      this.ghosts.push(
        { x: 120, y: 150, vx: 0, vy: 0, stunTimer: 0, knockTimer: 0 },
        { x: this.blueprint.width - 120, y: 150, vx: 0, vy: 0, stunTimer: 0, knockTimer: 0 },
      );
      this.showBanner('ФАЗА 3: КОЛЛАПС · 10 подарков, 2 рычага → плита в центре!', 'crimson', 4.0);
    }
    this.maybeSpawnHeart(1.0, [...this.gifts, ...this.bossLevers, ...this.bossPlates]);
    this.emitSnapshot();
  }

  private spawnBossCoreGifts(count: number): void {
    const remainingToNeed = Math.max(0, this.giftsTotal - this.giftsCollected - this.gifts.length);
    const toSpawn = Math.min(count, remainingToNeed);
    if (toSpawn <= 0) return;

    const anchors = this.blueprint.giftAnchors.filter((a) => this.isSpotClearOfWalls(a.x, a.y));
    this.shuffle(anchors);
    let spawned = 0;
    for (const a of anchors) {
      if (spawned >= toSpawn) break;
      const tooClose = this.gifts.some((g) => Math.hypot(g.x - a.x, g.y - a.y) < 160);
      if (tooClose) continue;
      this.gifts.push({
        id: this.nextId++,
        x: a.x,
        y: a.y,
        baseY: a.y,
        phase: Math.random() * Math.PI * 2,
      });
      spawned += 1;
    }
  }

  private initScarf(): void {
    this.player.scarf = [];
    for (let i = 0; i < 7; i++) {
      this.player.scarf.push({ x: this.player.x, y: this.player.y + 12 });
    }
  }

  private getMaxJumps(): number {
    return 2 + (this.abilities.get('multijump') ?? 0);
  }

  private getMoveSpeed(): number {
    const mag = this.abilities.get('magnet') ?? 0;
    return 355 * (1 + mag * 0.06);
  }

  private showBanner(text: string, tone: HudSnapshot['bannerTone'], duration = 2.2): void {
    this.bannerText = text;
    this.bannerTone = tone;
    this.bannerTimer = duration;
  }

  private bumpCombo(): void {
    this.combo += 1;
    this.comboTimer = 3.2;
  }

  private shake(mag: number, duration: number): void {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  private spawnParticles(x: number, y: number, color: string, count: number, speed = 220, gravity = 460): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        size: 2.5 + Math.random() * 4.5,
        color,
        alpha: 1,
        life: 0.32 + Math.random() * 0.38,
        maxLife: 0.7,
        gravity,
      });
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string, size = 18): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -65,
      text,
      color,
      life: 0.85,
      maxLife: 0.85,
      size,
    });
  }

  private spawnShockwave(x: number, y: number, maxRadius: number, color: string, lineWidth = 4): void {
    this.shockwaves.push({
      x,
      y,
      radius: 10,
      maxRadius,
      color,
      life: 0.36,
      maxLife: 0.36,
      lineWidth,
    });
  }

  // --- Input Handling ---

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    const keyUpper = e.key.toUpperCase();

    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }
    this.sound.unlock();

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'PLAYING' || this.phase === 'PAUSED') {
        this.togglePause();
      }
      return;
    }

    // Secret Konami Code (↑↑↓↓←→←→BA by physical e.code, layout-independent) -> Final Boss Training
    if (!e.repeat && this.phase !== 'PLAYING') {
      const expected = KONAMI_SEQUENCE[this.konamiIndex];
      if (code === expected) {
        this.konamiIndex += 1;
        if (this.konamiIndex >= KONAMI_SEQUENCE.length) {
          this.konamiIndex = 0;
          this.startBossTraining();
          return;
        }
      } else {
        this.konamiIndex = code === KONAMI_SEQUENCE[0] ? 1 : 0;
      }
    }

    if (this.phase !== 'PLAYING') return;

    // 1. Check QTE prompts first so reserved keys respond instantaneously!
    if (!e.repeat && this.qtePrompts.length > 0) {
      const idx = this.qtePrompts.findIndex((q) => q.key === keyUpper || q.key === code.replace('Key', ''));
      if (idx !== -1) {
        this.resolveQteSuccess(idx);
        return;
      } else if (QTE_KEYS.includes(keyUpper)) {
        // Gentle shake feedback on wrong reserved key
        this.qtePrompts[0].shake = true;
        this.qtePrompts[0].timeLeft = Math.max(0.2, this.qtePrompts[0].timeLeft - 0.18);
        this.sound.qteMiss();
        setTimeout(() => {
          if (this.qtePrompts[0]) this.qtePrompts[0].shake = false;
        }, 180);
        return;
      }
    }

    const wasDown = this.keys.has(code);
    this.keys.add(code);

    if (!wasDown) {
      if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
        this.player.jumpBuffer = 0.13;
        this.jumpHeld = true;
      }
      if (code === 'KeyS' || code === 'ArrowDown') {
        this.player.dropThrough = 0.22;
      }
      if (code === 'KeyF') {
        this.triggerParry();
      }
      if (code === 'ShiftLeft' || code === 'ShiftRight') {
        this.triggerDash();
      }
      if (code === 'KeyC') {
        this.triggerFlash();
      }
      if (code === 'KeyV') {
        this.triggerTimeSlow();
      }
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    const code = e.code;
    this.keys.delete(code);
    if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
      this.jumpHeld = false;
      if (!this.gpJumpHeld && this.player.vy < -230) {
        this.player.vy *= 0.56;
      }
    }
  }

  private getActiveGamepad(): Gamepad | null {
    if (typeof navigator.getGamepads !== 'function') return null;
    const pads = navigator.getGamepads();
    for (let i = 0; i < pads.length; i++) {
      const gp = pads[i];
      if (gp && gp.connected) return gp;
    }
    return null;
  }

  private rumble(weak: number, strong: number, durationMs: number): void {
    const gp = this.getActiveGamepad();
    const actuator = gp?.vibrationActuator as
      | { playEffect?: (type: string, params: Record<string, number>) => Promise<unknown> }
      | undefined;
    if (!actuator?.playEffect) return;
    try {
      void actuator.playEffect('dual-rumble', {
        startDelay: 0,
        duration: durationMs,
        weakMagnitude: weak,
        strongMagnitude: strong,
      });
    } catch {
      // ignore unsupported vibration APIs
    }
  }

  private resolveMostUrgentPopup(): boolean {
    let bestEyeIdx = -1;
    let bestEyeTime = Infinity;
    for (let i = 0; i < this.eyePopups.length; i++) {
      if (this.eyePopups[i].timeLeft < bestEyeTime) {
        bestEyeTime = this.eyePopups[i].timeLeft;
        bestEyeIdx = i;
      }
    }
    let bestQteIdx = -1;
    let bestQteTime = Infinity;
    for (let i = 0; i < this.qtePrompts.length; i++) {
      if (this.qtePrompts[i].timeLeft < bestQteTime) {
        bestQteTime = this.qtePrompts[i].timeLeft;
        bestQteIdx = i;
      }
    }

    if (bestEyeIdx === -1 && bestQteIdx === -1) return false;
    if (bestEyeIdx !== -1 && bestEyeTime <= bestQteTime) {
      this.clickEye(this.eyePopups[bestEyeIdx].id);
      return true;
    }
    if (bestQteIdx !== -1) {
      this.resolveQteSuccess(bestQteIdx);
      return true;
    }
    return false;
  }

  private pollGamepad(dt: number): void {
    const gp = this.getActiveGamepad();
    if (!gp) {
      if (this.gamepadConnected) {
        this.gamepadConnected = false;
        this.gpMoveX = 0;
        this.gpDown = false;
        this.gpJumpHeld = false;
        this.prevGpButtons = [];
        this.emitSnapshot();
      }
      return;
    }

    if (!this.gamepadConnected) {
      this.gamepadConnected = true;
      this.emitSnapshot();
    }

    const deadzone = 0.22;
    const rawLx = gp.axes[0] ?? 0;
    const rawLy = gp.axes[1] ?? 0;
    const rawRx = gp.axes[2] ?? 0;
    const rawRy = gp.axes[3] ?? 0;

    const btn = (idx: number): boolean => {
      const b = gp.buttons[idx];
      if (!b) return false;
      return b.pressed || b.value > 0.45;
    };
    const pressed = (idx: number): boolean => btn(idx) && !this.prevGpButtons[idx];
    const released = (idx: number): boolean => !btn(idx) && Boolean(this.prevGpButtons[idx]);

    const anyPressed = gp.buttons.some((b) => b && (b.pressed || b.value > 0.45));
    if (anyPressed) this.sound.unlock();

    if (this.gpNavCooldown > 0) this.gpNavCooldown = Math.max(0, this.gpNavCooldown - dt);

    const dispatchNav = (action: 'left' | 'right' | 'up' | 'down' | 'confirm') => {
      window.dispatchEvent(new CustomEvent('slopscape-gp-nav', { detail: { action } }));
    };

    if (this.phase === 'TITLE') {
      if (pressed(0) || pressed(9)) {
        this.startNewRun();
      }
    } else if (this.phase === 'PAUSED') {
      if (pressed(9) || pressed(0)) {
        this.togglePause();
      } else if (pressed(1)) {
        this.returnToTitle();
      }
    } else if (this.phase === 'GAME_OVER' || this.phase === 'VICTORY') {
      if (pressed(0) || pressed(9)) {
        if (this.isTrainingBoss) this.startBossTraining();
        else this.startNewRun();
      } else if (pressed(1)) {
        this.returnToTitle();
      }
    } else if (this.phase === 'DRAFT') {
      if (pressed(14) || (rawLx < -0.55 && this.gpNavCooldown <= 0)) {
        dispatchNav('left');
        this.gpNavCooldown = 0.2;
      } else if (pressed(15) || (rawLx > 0.55 && this.gpNavCooldown <= 0)) {
        dispatchNav('right');
        this.gpNavCooldown = 0.2;
      } else if (pressed(12) || (rawLy < -0.55 && this.gpNavCooldown <= 0)) {
        dispatchNav('up');
        this.gpNavCooldown = 0.2;
      } else if (pressed(13) || (rawLy > 0.55 && this.gpNavCooldown <= 0)) {
        dispatchNav('down');
        this.gpNavCooldown = 0.2;
      } else if (pressed(0) || pressed(9)) {
        dispatchNav('confirm');
      }
    } else if (this.phase === 'PLAYING') {
      // Pause
      if (pressed(9)) {
        this.togglePause();
        this.prevGpButtons = gp.buttons.map((_, i) => btn(i));
        return;
      }

      // Movement (Left stick analog or D-pad)
      const dpadX = (btn(15) ? 1 : 0) - (btn(14) ? 1 : 0);
      if (dpadX !== 0) {
        this.gpMoveX = dpadX;
      } else if (Math.abs(rawLx) > deadzone) {
        this.gpMoveX = Math.max(-1, Math.min(1, (Math.abs(rawLx) - deadzone) / (1 - deadzone))) * Math.sign(rawLx);
      } else {
        this.gpMoveX = 0;
      }

      const downNow = btn(13) || rawLy > 0.55;
      if (downNow && !this.gpDown) {
        this.player.dropThrough = 0.22;
      }
      this.gpDown = downNow;

      // Screen popups (Око / Надзор): Back/Select (8), R3 (11), or D-pad Up (12) when popups exist
      const hasPopups = this.eyePopups.length > 0 || this.qtePrompts.length > 0;
      if (pressed(8) || pressed(11)) {
        this.resolveMostUrgentPopup();
      }
      const dpadUpJump = !hasPopups;
      if (pressed(12) && hasPopups) {
        this.resolveMostUrgentPopup();
      }

      // Jump: A (0) or D-pad Up (12) when no popups
      if (pressed(0) || (dpadUpJump && pressed(12))) {
        this.player.jumpBuffer = 0.13;
        this.gpJumpHeld = true;
      }
      if (released(0) || (dpadUpJump && released(12))) {
        if (!btn(0) && !(dpadUpJump && btn(12))) {
          this.gpJumpHeld = false;
          if (!this.jumpHeld && this.player.vy < -230) {
            this.player.vy *= 0.56;
          }
        }
      }

      // Active abilities
      if (pressed(2) || pressed(4)) {
        // X / LB -> Parry
        this.triggerParry();
      }
      if (pressed(5) || pressed(7) || pressed(1)) {
        // RB / RT / B -> Dash
        this.triggerDash();
      }
      if (pressed(3)) {
        // Y -> Flash
        this.triggerFlash();
      }
      if (pressed(6)) {
        // LT -> Time Slow
        this.triggerTimeSlow();
      }

      // Wipe Blot mud directly with Right Stick!
      if (this.blot && (Math.abs(rawRx) > 0.18 || Math.abs(rawRy) > 0.18)) {
        const nextX = Math.max(4, Math.min(96, this.blot.ragX + rawRx * 95 * dt));
        const nextY = Math.max(4, Math.min(96, this.blot.ragY + rawRy * 95 * dt));
        this.wipeBlot(nextX, nextY);
      }
    }

    this.prevGpButtons = gp.buttons.map((_, i) => btn(i));
  }

  private resolveQteSuccess(idx: number): void {
    const q = this.qtePrompts[idx];
    this.qtePrompts.splice(idx, 1);
    this.sound.qteHit();
    this.score += 50;
    this.bumpCombo();

    if (q.isBoss && this.boss && this.boss.shieldQte > 0) {
      this.boss.shieldQte = Math.max(0, this.boss.shieldQte - 1);
      if (this.boss.shieldEyes === 0 && this.boss.shieldQte === 0) {
        this.spawnFloatingText(this.boss.x, this.boss.y - this.boss.radius - 20, 'ЩИТ СНЯТ!', '#10B981', 22);
      }
      this.checkBossPhaseBreak();
    }
    this.emitSnapshot();
  }

  // --- Abilities ---

  private triggerParry(): void {
    const lv = this.abilities.get('parry') ?? 0;
    if (lv <= 0) return;
    if ((this.abilityCooldowns.get('parry') ?? 0) > 0) return;

    const cd = Math.max(0.75, (ABILITIES.parry.cooldown ?? 1.5) - (lv - 1) * 0.25);
    this.player.parryActive = 0.28 + (lv - 1) * 0.06;
    this.abilityCooldowns.set('parry', cd);
    this.sound.parryAttempt();

    // Immediately check nearby decoy gift to shatter!
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;
    for (let i = this.gifts.length - 1; i >= 0; i--) {
      const g = this.gifts[i];
      if (g.decoy && Math.hypot(g.x - px, g.y - py) < 88) {
        this.gifts.splice(i, 1);
        this.onParrySuccess(g.x, g.y, 'ОБМАН РАЗБИТ!');
        this.score += 90;
        return;
      }
    }
    this.emitSnapshot();
  }

  private onParrySuccess(x: number, y: number, label = 'ПАРИРОВАНИЕ!'): void {
    this.parryCount += 1;
    this.score += 120 + this.combo * 15;
    this.bumpCombo();
    this.hitstop = 0.1;
    this.parryOverlay = 0.55;
    this.parryImpactPoint = { x, y };
    this.player.parrySuccessTimer = 0.38;
    this.player.invuln = Math.max(this.player.invuln, 0.45);
    // Refund most of parry cooldown to reward skillful chaining!
    this.abilityCooldowns.set('parry', 0.28);
    this.shake(9, 0.2);
    this.rumble(0.45, 0.75, 130);
    this.sound.parrySuccess();
    this.spawnShockwave(x, y, 125, '#FDE047', 6);
    this.spawnParticles(x, y, '#FDE047', 22, 330, 180);
    this.spawnFloatingText(x, y - 24, label, '#FDE047', 22);
    this.emitSnapshot();
  }

  private triggerDash(): void {
    const lv = this.abilities.get('dash') ?? 0;
    if (lv <= 0) return;
    if ((this.abilityCooldowns.get('dash') ?? 0) > 0) return;

    const cd = Math.max(1.1, (ABILITIES.dash.cooldown ?? 2.2) - (lv - 1) * 0.38);
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.gpMoveX < -0.25;
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.gpMoveX > 0.25;
    const dir = left && !right ? -1 : right && !left ? 1 : this.player.facing;
    this.player.dashDir = this.controlInvertTimer > 0 ? -dir : dir;
    this.player.dashActive = 0.16 + (lv - 1) * 0.025;
    this.player.invuln = Math.max(this.player.invuln, this.player.dashActive + 0.08);
    this.player.vy = Math.min(0, this.player.vy * 0.15);
    this.abilityCooldowns.set('dash', cd);
    this.sound.dash();
    this.shake(4, 0.1);
    this.rumble(0.25, 0.15, 70);
    this.spawnParticles(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2, '#38BDF8', 10, 160, 0);
    this.emitSnapshot();
  }

  private triggerFlash(): void {
    const lv = this.abilities.get('flash') ?? 0;
    if (lv <= 0) return;
    if ((this.abilityCooldowns.get('flash') ?? 0) > 0) return;

    const cd = Math.max(3.6, (ABILITIES.flash.cooldown ?? 6.5) - (lv - 1) * 1.1);
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;
    const stunRadius = 290 + (lv - 1) * 70;

    this.abilityCooldowns.set('flash', cd);
    this.flashOverlay = 0.52;
    this.shake(8, 0.2);
    this.sound.flash();
    this.spawnShockwave(px, py, stunRadius, '#F8FAFC', 7);

    // Clear popups & prompts (non-boss shield or regular ones!)
    this.eyePopups = this.eyePopups.filter((e) => e.isBoss);
    this.qtePrompts = this.qtePrompts.filter((q) => q.isBoss);
    this.stopCheck = null;
    this.jumpCheck = null;
    this.blot = null;
    this.blotTargetSplats = [];

    // Stun nearby dashers, ghosts, clear mines & hostile projectiles
    for (const d of this.dashers) {
      if (Math.hypot(d.x - px, d.y - py) <= stunRadius) {
        d.state = 'stun';
        d.timer = 2.6;
        d.vx = 0;
        d.vy = 0;
      }
    }
    for (const g of this.ghosts) {
      if (Math.hypot(g.x - px, g.y - py) <= stunRadius) {
        g.stunTimer = 2.8;
        const a = Math.atan2(g.y - py, g.x - px);
        g.vx = Math.cos(a) * 340;
        g.vy = Math.sin(a) * 340;
        g.knockTimer = 0.45;
      }
    }
    if (this.clock && this.clock.unleashed && Math.hypot(this.clock.x - px, this.clock.y - py) <= stunRadius + 40) {
      this.clock.stunTimer = 2.6;
      this.clock.vx *= -0.35;
      this.clock.vy *= -0.35;
    }
    for (const ec of this.echoes) {
      if (ec.active && Math.hypot(ec.x - px, ec.y - py) <= stunRadius) {
        ec.active = false;
        ec.cooldown = 3.0;
      }
    }
    this.mines = this.mines.filter((m) => Math.hypot(m.x - px, m.y - py) > stunRadius);
    this.projectiles = this.projectiles.filter((pr) => pr.friendly || Math.hypot(pr.x - px, pr.y - py) > stunRadius);
    this.spawnFloatingText(px, py - 30, 'ВСПЫШКА!', '#F8FAFC', 20);
    this.emitSnapshot();
  }

  private triggerTimeSlow(): void {
    const lv = this.abilities.get('timeslow') ?? 0;
    if (lv <= 0) return;
    if ((this.abilityCooldowns.get('timeslow') ?? 0) > 0) return;

    const cd = Math.max(5.0, (ABILITIES.timeslow.cooldown ?? 8.5) - (lv - 1) * 1.2);
    this.timeSlowTimer = 2.4 + (lv - 1) * 0.7;
    this.abilityCooldowns.set('timeslow', cd);
    this.sound.timeSlow();
    this.spawnShockwave(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2, 360, '#C084FC', 5);
    this.spawnFloatingText(this.player.x + this.player.w / 2, this.player.y - 26, 'ВРЕМЯ ЗАМЕДЛЕНО', '#C084FC', 18);
    this.emitSnapshot();
  }

  // --- Main Loop ---

  private loop = (ts: number): void => {
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    try {
      this.pollGamepad(rawDt);

      if (this.phase === 'TITLE') {
        this.worldTime += rawDt;
        this.updateAmbient(rawDt);
        this.updateMovingPlatforms(rawDt);
        this.gifts.forEach((g) => {
          g.phase += rawDt * 2.5;
          g.y = g.baseY + Math.sin(g.phase) * 7;
        });
        this.updateScarf(rawDt);
        this.camX = this.blueprint.width / 2 - this.viewW / 2 + Math.sin(this.worldTime * 0.28) * 120;
        this.camY = this.blueprint.height / 2 - this.viewH / 2 + Math.cos(this.worldTime * 0.2) * 40;
        this.clampCamera();
        this.render();
      } else if (this.phase === 'PLAYING') {
        if (this.hitstop > 0) {
          this.hitstop = Math.max(0, this.hitstop - rawDt);
          if (this.hitstop <= 0) {
            this.parryImpactPoint = null;
          }
        } else {
          this.update(rawDt);
        }
        this.render();

        this.uiEmitTimer -= rawDt;
        if (this.uiEmitTimer <= 0) {
          this.uiEmitTimer = 0.05; // 20Hz smooth HUD updates without React thrash
          this.emitSnapshot();
        }
      } else {
        // Keep rendering static arena behind Pause / Draft / GameOver / Victory overlays
        this.updateParticles(rawDt * 0.45);
        this.updateAmbient(rawDt * 0.5);
        this.render();
      }
    } catch (err) {
      console.error('SlopScape loop error:', err);
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    this.worldTime += dt;
    this.elapsedSec += dt;

    // Timers affected by time slow only apply to enemies/threats!
    const hasteMult = 1 + (this.activeModifiers.get('haste') ?? 0) * 0.45;
    const threatScale = (this.timeSlowTimer > 0 ? 0.38 : 1) * hasteMult;
    const threatDt = dt * threatScale;

    if (this.timeSlowTimer > 0) this.timeSlowTimer = Math.max(0, this.timeSlowTimer - dt);
    if (this.flashOverlay > 0) this.flashOverlay = Math.max(0, this.flashOverlay - dt * 1.9);
    if (this.damageOverlay > 0) this.damageOverlay = Math.max(0, this.damageOverlay - dt * 1.8);
    if (this.parryOverlay > 0) this.parryOverlay = Math.max(0, this.parryOverlay - dt * 2.2);
    if (this.controlInvertTimer > 0) this.controlInvertTimer = Math.max(0, this.controlInvertTimer - dt);
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerText = null;
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    // Cooldowns
    for (const [id, cd] of this.abilityCooldowns.entries()) {
      if (cd > 0) this.abilityCooldowns.set(id, Math.max(0, cd - dt));
    }

    this.updateAmbient(dt);
    this.updateMovingPlatforms(threatDt);
    this.updatePlayer(dt);
    this.updateGifts(dt);
    this.updateHearts(dt);
    const exited = this.updateExit(dt);
    if (exited || this.phase !== 'PLAYING') return;

    if (this.boss) {
      this.updateBoss(threatDt, dt);
    } else {
      this.updateEnemyDirectors(threatDt);
    }

    this.updateDashers(threatDt);
    this.updateGhosts(threatDt);
    this.updateClock(threatDt);
    this.updateEchoes(threatDt, dt);
    this.updateBlot(dt);
    this.updateLasers(threatDt);
    this.updateMines(threatDt);
    this.updateSpikes(threatDt);
    this.updateProjectiles(threatDt);
    this.updatePopups(threatDt);
    this.updateParticles(dt);

    // Camera follow with slight look-ahead
    const lookAhead = this.player.facing * 52;
    const targetCamX = this.player.x + this.player.w / 2 + lookAhead - this.viewW / 2;
    const targetCamY = this.player.y + this.player.h / 2 - this.viewH / 2 - 20;
    this.camX += (targetCamX - this.camX) * Math.min(1, dt * 7.5);
    this.camY += (targetCamY - this.camY) * Math.min(1, dt * 6.5);
    this.clampCamera();

    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      if (this.shakeTime <= 0) this.shakeMag = 0;
    }
  }

  private clampCamera(): void {
    if (this.viewW >= this.blueprint.width) {
      this.camX = (this.blueprint.width - this.viewW) / 2;
    } else {
      this.camX = Math.max(0, Math.min(this.blueprint.width - this.viewW, this.camX));
    }
    if (this.viewH >= this.blueprint.height) {
      this.camY = (this.blueprint.height - this.viewH) / 2;
    } else {
      this.camY = Math.max(0, Math.min(this.blueprint.height - this.viewH, this.camY));
    }
  }

  private updateAmbient(dt: number): void {
    for (const m of this.ambientMotes) {
      m.y -= m.s * dt;
      if (m.y < -10) {
        m.y = this.blueprint.height + 10;
        m.x = Math.random() * this.blueprint.width;
      }
    }
  }

  private updateMovingPlatforms(dt: number): void {
    for (const p of this.platforms) {
      if (!p.moving) continue;
      p.moving.phase += dt * p.moving.speed;
      const offset = Math.sin(p.moving.phase) * p.moving.range;
      const newX = p.moving.axis === 'x' ? p.moving.baseX + offset : p.moving.baseX;
      const newY = p.moving.axis === 'y' ? p.moving.baseY + offset : p.moving.baseY;
      const dx = newX - p.x;
      const dy = newY - p.y;

      // Carry player if standing on moving platform
      if (
        this.player.grounded &&
        Math.abs(this.player.y + this.player.h - p.y) < 6 &&
        this.player.x + this.player.w > p.x + 2 &&
        this.player.x < p.x + p.w - 2
      ) {
        this.player.x += dx;
        this.player.y += dy;
      }
      p.x = newX;
      p.y = newY;
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.parryActive > 0) p.parryActive = Math.max(0, p.parryActive - dt);
    if (p.parrySuccessTimer > 0) p.parrySuccessTimer = Math.max(0, p.parrySuccessTimer - dt);
    if (p.dropThrough > 0) p.dropThrough = Math.max(0, p.dropThrough - dt);
    if (p.coyote > 0) p.coyote = Math.max(0, p.coyote - dt);
    if (p.jumpBuffer > 0) p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);

    // Squash/stretch spring back
    p.squashX += (1 - p.squashX) * Math.min(1, dt * 16);
    p.squashY += (1 - p.squashY) * Math.min(1, dt * 16);

    const leftRaw = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const rightRaw = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const down = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.gpDown;
    const kbMove = (rightRaw ? 1 : 0) - (leftRaw ? 1 : 0);
    let moveInput = Math.abs(kbMove) > 0 ? kbMove : this.gpMoveX;
    if (this.controlInvertTimer > 0) moveInput = -moveInput;

    if (p.dashActive > 0) {
      p.dashActive -= dt;
      const dashLv = this.abilities.get('dash') ?? 1;
      p.vx = p.dashDir * (820 + (dashLv - 1) * 90);
      p.vy = 0;
      this.afterimages.push({
        x: p.x,
        y: p.y,
        w: p.w,
        h: p.h,
        color: '#38BDF8',
        life: 0.16,
        maxLife: 0.16,
      });
    } else {
      const slipStacks = this.activeModifiers.get('slippery') ?? 0;
      const targetSpeed = moveInput * this.getMoveSpeed();
      const accel = p.grounded ? (slipStacks > 0 ? 920 : 2700) : 1850;
      if (targetSpeed !== 0) {
        p.facing = moveInput > 0 ? 1 : -1;
        p.vx += Math.max(-accel * dt, Math.min(accel * dt, targetSpeed - p.vx));
      } else {
        const friction = p.grounded ? (slipStacks > 0 ? 220 : 2500) : 750;
        if (Math.abs(p.vx) <= friction * dt) p.vx = 0;
        else p.vx -= Math.sign(p.vx) * friction * dt;
      }

      // Rhythmic crosswind during Ice & Wind modifier
      if (slipStacks > 0) {
        const wind = Math.sin(this.worldTime * 0.85) * 145;
        p.vx += wind * dt;
      }

      // Gravity + fast fall + wall slide
      let gravity = 1520;
      if (down && !p.grounded) gravity = 2350;
      p.vy = Math.min(down ? 980 : 780, p.vy + gravity * dt);

      if (!p.grounded && p.wallDir !== 0 && p.vy > 135 && moveInput === p.wallDir) {
        p.vy = 135; // Smooth wall slide!
      }
    }

    // Jump execution (coyote / wall-jump / air-jump)
    if (p.jumpBuffer > 0 && p.dashActive <= 0) {
      if (p.coyote > 0) {
        p.vy = -610;
        p.grounded = false;
        p.coyote = 0;
        p.jumpBuffer = 0;
        p.jumpsLeft = this.getMaxJumps() - 1;
        p.squashX = 0.78;
        p.squashY = 1.24;
        this.sound.jump(false);
        this.spawnParticles(p.x + p.w / 2, p.y + p.h, '#94A3B8', 6, 120, 120);
      } else if (p.wallDir !== 0) {
        const boost = (this.abilities.get('multijump') ?? 0) * 45;
        p.vy = -715 - boost * 0.55;
        p.vx = -p.wallDir * (465 + boost);
        p.facing = -p.wallDir;
        p.jumpBuffer = 0;
        p.squashX = 0.75;
        p.squashY = 1.25;
        this.sound.jump(true);
        this.spawnParticles(p.x + (p.wallDir > 0 ? p.w : 0), p.y + p.h / 2, '#CBD5E1', 8, 160, 200);
      } else if (p.jumpsLeft > 0) {
        p.vy = -685;
        p.jumpsLeft -= 1;
        p.jumpBuffer = 0;
        p.squashX = 0.8;
        p.squashY = 1.22;
        this.sound.jump(true);
        this.spawnShockwave(p.x + p.w / 2, p.y + p.h, 34, '#E2E8F0', 2);
      }
    }

    // Horizontal move & solid collision
    p.x += p.vx * dt;
    p.wallDir = 0;
    for (const pl of this.platforms) {
      if (pl.oneWay) continue;
      if (this.aabb(p.x, p.y, p.w, p.h, pl.x, pl.y, pl.w, pl.h)) {
        if (p.vx > 0) {
          p.x = pl.x - p.w;
          p.vx = 0;
          p.wallDir = 1;
        } else if (p.vx < 0) {
          p.x = pl.x + pl.w;
          p.vx = 0;
          p.wallDir = -1;
        }
      }
    }

    // Vertical move & collision
    const wasGrounded = p.grounded;
    const prevBottom = p.y + p.h;
    p.y += p.vy * dt;
    p.grounded = false;

    for (const pl of this.platforms) {
      if (p.x + p.w <= pl.x + 2 || p.x >= pl.x + pl.w - 2) continue;
      if (pl.oneWay) {
        if (p.dropThrough <= 0 && p.vy >= 0 && prevBottom <= pl.y + 10 && p.y + p.h >= pl.y) {
          p.y = pl.y - p.h;
          p.vy = 0;
          p.grounded = true;
        }
      } else {
        if (this.aabb(p.x, p.y, p.w, p.h, pl.x, pl.y, pl.w, pl.h)) {
          if (p.vy >= 0) {
            p.y = pl.y - p.h;
            p.vy = 0;
            p.grounded = true;
          } else {
            p.y = pl.y + pl.h;
            p.vy = 0;
          }
        }
      }
    }

    // Jump pads
    for (const pad of this.jumpPads) {
      if (
        p.vy >= -40 &&
        p.x + p.w > pad.x &&
        p.x < pad.x + pad.w &&
        p.y + p.h >= pad.y - 4 &&
        p.y + p.h <= pad.y + 22
      ) {
        p.vy = -pad.power;
        p.grounded = false;
        p.jumpsLeft = this.getMaxJumps() - 1;
        p.squashX = 0.7;
        p.squashY = 1.35;
        this.sound.jumpPad();
        this.shake(3.5, 0.08);
        this.spawnParticles(pad.x + pad.w / 2, pad.y, '#F59E0B', 12, 240, 260);
      }
    }

    if (p.grounded) {
      p.coyote = 0.12;
      p.jumpsLeft = this.getMaxJumps();
      if (!wasGrounded) {
        p.squashX = 1.24;
        p.squashY = 0.78;
      }
    }

    // Safety clamp inside arena
    if (p.x < 36) p.x = 36;
    if (p.x + p.w > this.blueprint.width - 36) p.x = this.blueprint.width - 36 - p.w;
    if (p.y > this.blueprint.height + 60) {
      p.y = this.blueprint.spawn.y - p.h;
      p.vy = 0;
    }

    // Keep slight wall touch detection when sliding near solid walls without velocity
    if (!p.grounded && p.wallDir === 0) {
      for (const pl of this.platforms) {
        if (pl.oneWay) continue;
        if (p.y + p.h > pl.y + 6 && p.y < pl.y + pl.h - 6) {
          if (Math.abs(p.x + p.w - pl.x) <= 4) p.wallDir = 1;
          else if (Math.abs(p.x - (pl.x + pl.w)) <= 4) p.wallDir = -1;
        }
      }
    }

    this.updateScarf(dt);
  }

  private updateScarf(dt: number): void {
    const p = this.player;
    const anchorX = p.x + p.w / 2 - p.facing * 6;
    const anchorY = p.y + 15;
    if (p.scarf.length === 0) return;
    p.scarf[0].x = anchorX;
    p.scarf[0].y = anchorY;
    for (let i = 1; i < p.scarf.length; i++) {
      const prev = p.scarf[i - 1];
      const cur = p.scarf[i];
      cur.x += (-p.facing * 20 - p.vx * 0.08) * dt;
      cur.y += (Math.sin(this.worldTime * 11 + i * 0.9) * 35 + 24) * dt;
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const dist = Math.hypot(dx, dy);
      const targetLen = 6.5;
      if (dist > targetLen) {
        const ratio = targetLen / dist;
        cur.x = prev.x + dx * ratio;
        cur.y = prev.y + dy * ratio;
      }
    }
  }

  private damagePlayer(sourceLabel: string, knockX = 0, knockY = -280): void {
    const p = this.player;
    if (p.invuln > 0) return;
    if (p.hp <= 0) return;

    p.hp -= 1;
    this.tookDamageThisLevel = true;
    const vit = this.abilities.get('vitality') ?? 0;
    p.invuln = 1.35 + vit * 0.25;
    p.vx = knockX;
    p.vy = knockY;
    this.combo = 0;
    this.damageOverlay = 0.65;
    this.hitstop = 0.07;
    this.lastDamageBy = sourceLabel;
    this.shake(12, 0.28);
    this.rumble(0.65, 0.9, 220);
    this.sound.hit();
    this.spawnParticles(p.x + p.w / 2, p.y + p.h / 2, '#EF4444', 20, 300, 360);
    this.spawnFloatingText(p.x + p.w / 2, p.y - 20, `-1 HP (${sourceLabel})`, '#EF4444', 18);

    if (p.hp <= 0) {
      this.deaths += 1;
      this.phase = 'GAME_OVER';
      this.keys.clear();
      this.sound.stopMusic();
      this.updateSaveOnEnd(false);
    }
    this.emitSnapshot();
  }

  private updateSaveOnEnd(victory: boolean): void {
    if (this.isTrainingBoss) return;
    if (this.level > this.save.bestLevel) this.save.bestLevel = this.level;
    if (this.score > this.save.bestScore) this.save.bestScore = this.score;
    if (victory) {
      this.save.victories += 1;
      if (this.save.bestTimeSec === null || this.elapsedSec < this.save.bestTimeSec) {
        this.save.bestTimeSec = Math.round(this.elapsedSec);
      }
    }
    this.writeSave();
  }

  // --- Gifts & Exit ---

  private updateGifts(dt: number): void {
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;
    const magnetLv = this.abilities.get('magnet') ?? 0;
    const magnetRadius = magnetLv > 0 ? 68 + magnetLv * 24 : 0;

    for (let i = this.gifts.length - 1; i >= 0; i--) {
      const g = this.gifts[i];
      g.phase += dt * 3.1;
      g.y = g.baseY + Math.sin(g.phase) * 7;
      if (g.decoy) {
        if (g.armTimer !== undefined && g.armTimer > 0) {
          g.armTimer = Math.max(0, g.armTimer - dt);
        }
        if (g.life !== undefined) {
          g.life -= dt;
          if (g.life <= 0) {
            this.gifts.splice(i, 1);
            continue;
          }
        }
      }

      // Magnet gently pulls real gifts only (never pulls decoys!)
      if (!g.decoy && magnetRadius > 0) {
        const dist = Math.hypot(px - g.x, py - g.y);
        if (dist < magnetRadius && dist > 1) {
          const pull = 165 * dt;
          g.x += ((px - g.x) / dist) * pull;
          g.baseY += ((py - g.y) / dist) * pull;
        }
      }

      if (Math.hypot(px - g.x, py - g.y) < 34) {
        if (g.decoy) {
          const armed = (g.armTimer ?? 0) <= 0;
          if (this.player.parryActive > 0) {
            this.gifts.splice(i, 1);
            this.onParrySuccess(g.x, g.y, 'ОБМАН РАЗБИТ!');
            this.score += 90;
          } else if (armed) {
            this.gifts.splice(i, 1);
            this.controlInvertTimer = 2.6;
            this.showBanner('ОБМАН! Управление перевёрнуто!', 'crimson', 2.2);
            this.damagePlayer('Обманщик', (Math.random() - 0.5) * 260, -260);
          }
          // If not armed yet (first 3s), pass through harmlessly without taking damage!
          continue;
        }

        this.gifts.splice(i, 1);
        this.bumpCombo();
        const scoreMult = 1 + (this.activeModifiers.get('fragile') ?? 0) * 0.45;
        const pts = Math.round((100 + this.combo * 20) * scoreMult);
        this.score += pts;
        this.sound.gift(this.combo);
        this.spawnParticles(g.x, g.y, '#FBBF24', 16, 220, 260);
        this.spawnShockwave(g.x, g.y, 64, '#FB7185', 3);

        this.giftsCollected += 1;
        if (this.boss) {
          // Launch golden energy spear at Boss & check phase completion!
          this.projectiles.push({
            x: g.x,
            y: g.y,
            vx: 0,
            vy: -220,
            radius: 13,
            color: '#FDE047',
            friendly: true,
            homingBoss: true,
            life: 4.0,
          });
          this.spawnFloatingText(
            g.x,
            g.y - 20,
            `ЯДРО ${this.giftsCollected}/${this.giftsTotal}`,
            '#FDE047',
            18,
          );
          this.checkBossPhaseBreak();
        } else {
          this.spawnFloatingText(g.x, g.y - 20, `+${pts}`, '#FBBF24', 17);
          if (this.giftsCollected >= this.giftsTotal && !this.exitPos) {
            this.spawnExitPortal();
          }
        }
        this.emitSnapshot();
      }
    }
  }

  private maybeSpawnHeart(chance: number, occupied: Vec2[]): void {
    if (Math.random() >= chance) return;
    const safeAnchors = this.blueprint.giftAnchors.filter((a) => this.isSpotClearOfWalls(a.x, a.y));
    if (safeAnchors.length === 0) return;
    const awayFromSpawn = safeAnchors.filter(
      (a) => Math.hypot(a.x - this.blueprint.spawn.x, a.y - this.blueprint.spawn.y) > 160
    );
    const pool = awayFromSpawn.length > 0 ? awayFromSpawn : safeAnchors;
    const free = pool.filter((a) => occupied.every((o) => Math.hypot(o.x - a.x, o.y - a.y) > 85));
    const pickFrom = free.length > 0 ? free : pool;
    const chosen = pickFrom[Math.floor(Math.random() * pickFrom.length)];
    this.hearts.push({
      id: this.nextId++,
      x: chosen.x,
      y: chosen.y,
      baseY: chosen.y,
      phase: Math.random() * Math.PI * 2,
    });
  }

  private updateHearts(dt: number): void {
    if (this.hearts.length === 0) return;
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;

    for (let i = this.hearts.length - 1; i >= 0; i--) {
      const h = this.hearts[i];
      h.phase += dt * 3.4;
      h.y = h.baseY + Math.sin(h.phase) * 7;

      if (this.player.hp < this.player.maxHp && Math.hypot(px - h.x, py - h.y) < 36) {
        this.hearts.splice(i, 1);
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1);
        this.sound.heal();
        this.spawnParticles(h.x, h.y, '#FB7185', 18, 220, 180);
        this.spawnShockwave(h.x, h.y, 72, '#FB7185', 3.5);
        this.spawnFloatingText(h.x, h.y - 22, '+1 HP', '#FB7185', 20);
        this.emitSnapshot();
      }
    }
  }

  private spawnExitPortal(): void {
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;
    // Choose a random exit anchor farthest from the player (top 3 candidates)
    const sorted = [...this.blueprint.exitAnchors].sort(
      (a, b) => Math.hypot(b.x - px, b.y - py) - Math.hypot(a.x - px, a.y - py)
    );
    const pickFrom = sorted.slice(0, Math.min(3, sorted.length));
    const chosen = pickFrom[Math.floor(Math.random() * pickFrom.length)];
    this.exitPos = { x: chosen.x, y: chosen.y };
    this.sound.portalSpawn();
    this.sound.playExitMusic();
    this.shake(5, 0.16);
    this.spawnShockwave(chosen.x, chosen.y, 130, '#10B981', 5);
    this.showBanner('ВЫХОД ОТКРЫТ! Беги к зелёному порталу!', 'emerald', 3.0);
  }

  private updateExit(dt: number): boolean {
    if (!this.exitPos) return false;
    this.exitPulse += dt * 4.5;
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;
    if (Math.hypot(px - this.exitPos.x, py - this.exitPos.y) < 42) {
      this.sound.levelClear();
      const scoreMult = 1 + (this.activeModifiers.get('fragile') ?? 0) * 0.45;
      this.score += Math.round((250 + this.level * 50) * scoreMult);
      if (this.level > this.save.bestLevel) {
        this.save.bestLevel = this.level;
        this.writeSave();
      }

      const perfect = !this.tookDamageThisLevel;
      this.lastLevelPerfect = perfect;

      // Skip Draft before Final Boss (level 9 -> level 10 directly!)
      if (this.level === MAX_LEVELS - 1) {
        this.activeModifiers.clear();
        if (this.tempBoostedEnemies.length > 0) {
          for (const boostedId of this.tempBoostedEnemies) {
            const prevTier = this.enemyTiers.get(boostedId) ?? 1;
            if (prevTier > 1) this.enemyTiers.set(boostedId, prevTier - 1);
            else this.enemyTiers.delete(boostedId);
          }
          this.tempBoostedEnemies = [];
        }
        this.level = MAX_LEVELS;
        this.loadLevel(MAX_LEVELS);
        this.phase = 'PLAYING';
        this.keys.clear();
        this.sound.bossPhase();
        if (perfect) {
          this.showBanner('ИДЕАЛЬНО · ФАЗА 1 · Собери 6 подарков и дёрни 2 рычага!', 'gold', 3.8);
        }
        this.emitSnapshot();
        return true;
      }

      this.prepareDraft();
      this.phase = 'DRAFT';
      this.keys.clear();
      this.sound.stopMusic();
      this.emitSnapshot();
      return true;
    }
    return false;
  }

  private prepareDraft(): void {
    // Always offer 1 enemy choice
    this.draftEnemyPicks = 1;
    const unpicked = ENEMY_IDS.filter((id) => !this.enemyTiers.has(id));
    const pool = unpicked.length >= 4 ? [...unpicked] : [...ENEMY_IDS];
    this.shuffle(pool);
    this.draftEnemies = pool.slice(0, Math.min(4, pool.length));

    // Every 3rd cleared level (3, 6, 9) ALSO offers a tougher 1-level Escalation Modifier!
    if (this.level % 3 === 0) {
      const modPool = [...MODIFIER_IDS];
      this.shuffle(modPool);
      this.draftModifiers = modPool.slice(0, 3);
    } else {
      this.draftModifiers = [];
    }

    // Grant ability/buff choices only 3 times per run (entering levels 3, 6, 9)
    const offerAbility =
      this.abilityDraftsUsed < 3 && (this.level === 2 || this.level === 5 || this.level === 8);

    if (offerAbility) {
      this.abilityDraftsUsed += 1;
      const eligible: AbilityId[] = (Object.keys(ABILITIES) as AbilityId[]).filter(
        (id) => (this.abilities.get(id) ?? 0) < 3
      );
      this.shuffle(eligible);
      this.draftAbilities = eligible.slice(0, 3);
    } else {
      this.draftAbilities = [];
    }
  }

  // --- Regular Enemy Directors ---

  private updateEnemyDirectors(dt: number): void {
    const fragileStacks = this.activeModifiers.get('fragile') ?? 0;
    const modPace = fragileStacks > 0 ? 0.58 : 1;
    for (const [id, tier] of this.enemyTiers.entries()) {
      if (id === 'dasher' || id === 'ghost') continue;
      let t = (this.enemyTimers.get(id) ?? 2) - dt;
      if (t <= 0) {
        const paceBoost = Math.max(0.5, (1 - (tier - 1) * 0.16 - this.level * 0.025) * modPace);
        switch (id) {
          case 'stop':
            if (!this.stopCheck && !this.jumpCheck) {
              this.spawnStopCheck(false);
              t = 7.4 * paceBoost;
            } else {
              t = 1.2;
            }
            break;
          case 'jumpcheck':
            if (!this.jumpCheck && !this.stopCheck) {
              this.spawnJumpCheck(false);
              t = 7.2 * paceBoost;
            } else {
              t = 1.2;
            }
            break;
          case 'eye':
            if (this.eyePopups.length < 2 + Math.floor(tier / 2)) {
              this.spawnEyePopup(false);
            }
            t = 5.4 * paceBoost;
            break;
          case 'qte':
            if (this.qtePrompts.length < 2) {
              this.spawnQtePrompt(false);
            }
            t = 5.6 * paceBoost;
            break;
          case 'laser':
            this.spawnLaser();
            t = 4.5 * paceBoost;
            break;
          case 'mine':
            this.spawnMine();
            t = 3.8 * paceBoost;
            break;
          case 'spike':
            this.spawnSpike();
            t = 3.3 * paceBoost;
            break;
          case 'decoy':
            this.spawnDecoyGift();
            t = 6.2 * paceBoost;
            break;
          case 'blot':
            if (!this.blot) {
              this.spawnBlot();
              t = 12.5 * paceBoost;
            } else {
              t = 3.0;
            }
            break;
        }
      }
      this.enemyTimers.set(id, t);
    }
  }

  private spawnStopCheck(isBoss: boolean): void {
    this.stopCheck = {
      kind: 'stop',
      timeLeft: 1.45,
      maxTime: 1.45,
      activeWindow: false,
      satisfied: false,
      isBoss,
    };
    this.stopStillTimer = 0;
    this.sound.telegraph('stop');
  }

  private spawnJumpCheck(isBoss: boolean): void {
    this.jumpCheck = {
      kind: 'jump',
      timeLeft: 1.4,
      maxTime: 1.4,
      activeWindow: false,
      satisfied: false,
      isBoss,
    };
    this.sound.telegraph('jump');
  }

  private spawnEyePopup(isBoss: boolean): void {
    const xPct = 18 + Math.random() * 64;
    const yPct = 24 + Math.random() * 48;
    const dur = isBoss ? 5.2 : 4.2;
    this.eyePopups.push({
      id: this.nextId++,
      xPct,
      yPct,
      timeLeft: dur,
      maxTime: dur,
      isBoss,
    });
    this.sound.telegraph('eye');
  }

  private spawnQtePrompt(isBoss: boolean): void {
    const used = new Set(this.qtePrompts.map((q) => q.key));
    const available = QTE_KEYS.filter((k) => !used.has(k));
    const key = available[Math.floor(Math.random() * available.length)] ?? 'E';
    const xPct = 24 + Math.random() * 52;
    const yPct = 26 + Math.random() * 42;
    const dur = isBoss ? 3.8 : 3.2;
    this.qtePrompts.push({
      id: this.nextId++,
      key,
      xPct,
      yPct,
      timeLeft: dur,
      maxTime: dur,
      isBoss,
    });
    this.sound.telegraph('qte');
  }

  private spawnLaser(axisForced?: 'h' | 'v', customPos?: number): void {
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;
    const axis = axisForced ?? (Math.random() < 0.5 ? 'h' : 'v');
    const pos = customPos ?? (axis === 'h' ? py : px);
    this.lasers.push({
      axis,
      pos,
      thickness: 34,
      timer: 1.05,
      warnDuration: 1.05,
      fireDuration: 0.34,
      fired: false,
      parried: false,
    });
    this.sound.telegraph('laser');
  }

  private spawnMine(forcedX?: number, forcedY?: number): void {
    const x = forcedX ?? Math.max(90, Math.min(this.blueprint.width - 90, this.player.x + (Math.random() - 0.5) * 320));
    const y = forcedY ?? Math.max(120, Math.min(this.blueprint.height - 95, this.player.y + (Math.random() - 0.5) * 140));
    this.mines.push({
      x,
      y,
      timer: 2.25,
      maxTimer: 2.25,
      radius: 92,
      exploded: false,
    });
    this.sound.telegraph('mine');
  }

  private spawnSpike(): void {
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h;
    // Snap to closest platform top at or below player
    let bestY = this.blueprint.height - 60;
    let bestDist = Infinity;
    for (const pl of this.platforms) {
      if (px >= pl.x && px <= pl.x + pl.w && pl.y >= py - 24) {
        const d = pl.y - py;
        if (d < bestDist) {
          bestDist = d;
          bestY = pl.y;
        }
      }
    }
    this.spikes.push({
      x: Math.max(60, Math.min(this.blueprint.width - 60, px)),
      y: bestY,
      w: 58,
      h: 72,
      timer: 0.92,
      warnDuration: 0.92,
      activeDuration: 0.45,
    });
    this.sound.telegraph('mine');
  }

  private isSpotClearOfWalls(x: number, y: number, pad = 26): boolean {
    if (x < 36 + pad || x > this.blueprint.width - 36 - pad) return false;
    if (y < pad || y > this.blueprint.height - 60 - pad) return false;
    for (const pl of this.platforms) {
      if (pl.oneWay) continue;
      if (x + pad > pl.x && x - pad < pl.x + pl.w && y + pad > pl.y && y - pad < pl.y + pl.h) {
        return false;
      }
    }
    return true;
  }

  private isSpotFarFromGifts(x: number, y: number, minDist = 92): boolean {
    for (const g of this.gifts) {
      if (Math.hypot(g.x - x, g.baseY - y) < minDist) return false;
    }
    return true;
  }

  private spawnDecoyGift(): void {
    if (this.gifts.filter((g) => g.decoy).length >= 2) return;
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;

    const freeAnchors = this.blueprint.giftAnchors.filter(
      (a) =>
        this.isSpotClearOfWalls(a.x, a.y) &&
        this.isSpotFarFromGifts(a.x, a.y, 92) &&
        Math.hypot(a.x - px, a.y - py) > 110
    );
    if (freeAnchors.length === 0) return;

    const anchor = freeAnchors[Math.floor(Math.random() * freeAnchors.length)];
    let spawnX = anchor.x;
    const shiftedX = anchor.x + (Math.random() - 0.5) * 32;
    if (this.isSpotClearOfWalls(shiftedX, anchor.y) && this.isSpotFarFromGifts(shiftedX, anchor.y, 92)) {
      spawnX = shiftedX;
    }

    this.gifts.push({
      id: this.nextId++,
      x: spawnX,
      y: anchor.y,
      baseY: anchor.y,
      phase: Math.random() * 6,
      decoy: true,
      life: 13,
      armTimer: 3.0,
    });
  }

  // --- Enemy Entity Updates ---

  private spawnGear(): void {
    if (this.gears.length >= 3) return;
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;

    const candidates = this.blueprint.giftAnchors.filter(
      (a) =>
        this.isSpotClearOfWalls(a.x, a.y) &&
        this.isSpotFarFromGifts(a.x, a.y, 68) &&
        !this.gears.some((g) => Math.hypot(g.x - a.x, g.baseY - a.y) < 160) &&
        Math.hypot(a.x - px, a.y - py) > 120
    );
    if (candidates.length === 0) return;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    this.gears.push({
      id: this.nextId++,
      x: pick.x,
      y: pick.y,
      baseY: pick.y,
      phase: Math.random() * Math.PI * 2,
      rot: 0,
    });
  }

  private updateClock(dt: number): void {
    const c = this.clock;
    if (!c) return;

    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;

    // Maintain spinning gears across the arena
    c.gearSpawnTimer -= dt;
    if (c.gearSpawnTimer <= 0 && this.gears.length < 2) {
      this.spawnGear();
      c.gearSpawnTimer = 3.2;
    }

    for (let i = this.gears.length - 1; i >= 0; i--) {
      const g = this.gears[i];
      g.phase += dt * 3.0;
      g.rot += dt * 2.8;
      g.y = g.baseY + Math.sin(g.phase) * 5;
      if (Math.hypot(px - g.x, py - g.y) < 34) {
        this.gears.splice(i, 1);
        const addSec = 7.0;
        const wasUnleashed = c.unleashed;
        c.timeLeft = Math.min(CLOCK_MAX_WINDUP, Math.max(0, c.timeLeft) + addSec);
        if (c.timeLeft > 3.0) {
          c.lastBellSecond = 4;
        }
        if (wasUnleashed && c.timeLeft >= 4) {
          c.unleashed = false;
          c.stunTimer = 0;
          c.vx = 0;
          c.vy = 0;
          this.showBanner('ЧАСЫ ЗАВЕДЕНЫ! +7с', 'amber', 2.0);
        }
        this.score += 45;
        this.sound.qteHit();
        this.spawnParticles(g.x, g.y, '#F59E0B', 14, 210, 220);
        const cappedLabel = c.timeLeft >= CLOCK_MAX_WINDUP ? 'МАКС 30с' : '+7с ЧАСЫ';
        this.spawnFloatingText(g.x, g.y - 20, cappedLabel, '#F59E0B', 17);
      }
    }

    c.bellPulse = Math.max(0, c.bellPulse - dt * 2.2);
    c.handAngle += dt * (c.unleashed ? 10 : c.timeLeft <= 3 ? 7.5 : c.timeLeft < 6 ? 4.8 : 2.2);

    if (!c.unleashed) {
      c.timeLeft = Math.max(0, Math.min(CLOCK_MAX_WINDUP, c.timeLeft - dt));
      if (c.timeLeft > 0 && c.timeLeft <= 3.0) {
        const sec = Math.ceil(c.timeLeft);
        if (sec < c.lastBellSecond) {
          c.lastBellSecond = sec;
          c.bellPulse = 1.0;
          this.sound.clockChime(sec);
          this.shake(4 + (3 - sec) * 2.5, 0.16);
          this.rumble(0.3 + (3 - sec) * 0.2, 0.45, 130);
        }
      } else if (c.timeLeft > 3.0) {
        c.lastBellSecond = 4;
      }
      if (c.timeLeft <= 0) {
        c.timeLeft = 0;
        c.unleashed = true;
        c.lastBellSecond = 4;
        c.bellPulse = 1.0;
        // Burst in from far side of player so it's always fair
        c.x = px > this.blueprint.width / 2 ? 120 : this.blueprint.width - 120;
        c.y = Math.max(120, Math.min(this.blueprint.height - 140, py - 80));
        c.angle = Math.atan2(py - c.y, px - c.x);
        c.vx = Math.cos(c.angle) * 260;
        c.vy = Math.sin(c.angle) * 260;
        this.sound.bossPhase();
        this.shake(8, 0.25);
        this.showBanner('ЧАСЫ ВЫРВАЛИСЬ! Уклоняйся и ищи шестерёнки!', 'crimson', 2.8);
      }
      return;
    }

    if (c.stunTimer > 0) {
      c.stunTimer -= dt;
      c.vx *= 0.9;
      c.vy *= 0.9;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      return;
    }

    // Fast top speed, clumsy slow turn rate (неповоротливая!)
    const targetAngle = Math.atan2(py - c.y, px - c.x);
    const rawDiff = targetAngle - c.angle;
    const diff = Number.isFinite(rawDiff) ? Math.atan2(Math.sin(rawDiff), Math.cos(rawDiff)) : 0;
    const maxTurn = 1.65 * dt;
    c.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));

    const speed = 475;
    c.vx = Math.cos(c.angle) * speed;
    c.vy = Math.sin(c.angle) * speed;
    c.x += c.vx * dt;
    c.y += c.vy * dt;

    // Gentle bounce off arena bounds so it stays inside the fight
    if (c.x < 70 || c.x > this.blueprint.width - 70) {
      c.vx = -c.vx * 0.7;
      c.angle = Math.atan2(c.vy, c.vx);
      c.x = Math.max(70, Math.min(this.blueprint.width - 70, c.x));
    }
    if (c.y < 70 || c.y > this.blueprint.height - 90) {
      c.vy = -c.vy * 0.7;
      c.angle = Math.atan2(c.vy, c.vx);
      c.y = Math.max(70, Math.min(this.blueprint.height - 90, c.y));
    }

    if (Math.hypot(c.x - px, c.y - py) < 52) {
      if (this.player.parryActive > 0) {
        c.stunTimer = 1.85;
        c.vx = -c.vx * 0.55;
        c.vy = -c.vy * 0.55;
        c.angle = Math.atan2(c.vy, c.vx);
        this.onParrySuccess(c.x, c.y, 'ЧАСЫ ОТБИТЫ!');
      } else {
        this.damagePlayer('Часы', Math.sign(c.vx || 1) * 320, -290);
        c.stunTimer = 0.85;
      }
    }
  }

  private updateEchoes(threatDt: number, realDt: number): void {
    if (this.echoes.length === 0) return;

    this.trailSampleTimer -= realDt;
    if (this.trailSampleTimer <= 0) {
      this.trailSampleTimer = 0.035;
      this.playerTrail.push({
        x: this.player.x,
        y: this.player.y,
        facing: this.player.facing,
        t: this.worldTime,
      });
      // Keep ~5 seconds of trail history
      while (this.playerTrail.length > 160) {
        this.playerTrail.shift();
      }
    }

    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;

    for (const ec of this.echoes) {
      if (ec.cooldown > 0) {
        ec.cooldown -= threatDt;
        ec.active = false;
        continue;
      }

      const targetTime = this.worldTime - ec.delay;
      let sample: TrailSample | null = null;
      for (let i = this.playerTrail.length - 1; i >= 0; i--) {
        if (this.playerTrail[i].t <= targetTime) {
          sample = this.playerTrail[i];
          break;
        }
      }

      if (!sample) {
        ec.active = false;
        continue;
      }

      ec.active = true;
      ec.x = sample.x;
      ec.y = sample.y;
      ec.facing = sample.facing;

      const ex = ec.x + this.player.w / 2;
      const ey = ec.y + this.player.h / 2;
      if (Math.hypot(ex - px, ey - py) < 28) {
        if (this.player.parryActive > 0) {
          ec.active = false;
          ec.cooldown = 3.0;
          this.onParrySuccess(ex, ey, 'ЭХО РАЗБИТО!');
        } else {
          ec.active = false;
          ec.cooldown = 2.2;
          this.damagePlayer('Эхо', 0, -240);
        }
      }
    }
  }

  private updateDashers(dt: number): void {
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;

    for (const d of this.dashers) {
      d.timer -= dt;
      if (d.state === 'stun') {
        if (d.timer <= 0) {
          d.state = 'orbit';
          d.timer = 1.4;
        }
        continue;
      }
      if (d.state === 'orbit') {
        const desiredX = px + Math.sin(this.worldTime * 1.3 + d.angle) * 260;
        const desiredY = Math.max(90, py - 150);
        d.x += (desiredX - d.x) * Math.min(1, dt * 2.4);
        d.y += (desiredY - d.y) * Math.min(1, dt * 2.4);
        d.angle = Math.atan2(py - d.y, px - d.x);
        if (d.timer <= 0) {
          d.state = 'aim';
          d.timer = 0.88;
          d.targetX = px;
          d.targetY = py;
          d.hitDone = false;
          this.sound.telegraph('dash');
        }
      } else if (d.state === 'aim') {
        // Lock slowly during first half, then freeze direction for fair dodge
        if (d.timer > 0.35) {
          d.targetX = px;
          d.targetY = py;
          d.angle = Math.atan2(py - d.y, px - d.x);
        }
        if (d.timer <= 0) {
          d.state = 'dash';
          d.timer = 0.42;
          d.vx = Math.cos(d.angle) * 900;
          d.vy = Math.sin(d.angle) * 900;
        }
      } else if (d.state === 'dash') {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (!d.hitDone && Math.hypot(d.x - px, d.y - py) < 38) {
          if (this.player.parryActive > 0) {
            d.hitDone = true;
            d.state = 'stun';
            d.timer = 2.4;
            d.vx = -d.vx * 0.35;
            d.vy = -d.vy * 0.35;
            this.onParrySuccess(d.x, d.y, 'ТАРАН ОТРАЖЁН!');
          } else {
            d.hitDone = true;
            this.damagePlayer('Таран', Math.sign(d.vx) * 280, -260);
          }
        }
        if (d.timer <= 0 || d.x < 40 || d.x > this.blueprint.width - 40 || d.y < 30 || d.y > this.blueprint.height - 60) {
          d.state = 'recover';
          d.timer = 1.65;
        }
      } else if (d.state === 'recover') {
        d.x += d.vx * 0.12 * dt;
        d.y += d.vy * 0.12 * dt;
        if (d.timer <= 0) {
          d.state = 'orbit';
          d.timer = 1.8;
        }
      }
    }
  }

  private updateGhosts(dt: number): void {
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;
    const speed = 138 + (this.enemyTiers.get('ghost') ?? 1) * 18;

    for (const g of this.ghosts) {
      if (g.stunTimer > 0) g.stunTimer -= dt;
      if (g.knockTimer > 0) {
        g.knockTimer -= dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.vx *= 0.92;
        g.vy *= 0.92;
        continue;
      }
      if (g.stunTimer > 0) continue;

      const a = Math.atan2(py - g.y, px - g.x);
      g.vx = Math.cos(a) * speed;
      g.vy = Math.sin(a) * speed;
      g.x += g.vx * dt;
      g.y += g.vy * dt;

      if (Math.hypot(g.x - px, g.y - py) < 34) {
        if (this.player.parryActive > 0) {
          g.vx = -Math.cos(a) * 520;
          g.vy = -Math.sin(a) * 520;
          g.knockTimer = 0.55;
          g.stunTimer = 1.4;
          this.onParrySuccess(g.x, g.y, 'ФАНТОМ ОТБРОШЕН!');
        } else {
          g.vx = -Math.cos(a) * 280;
          g.vy = -Math.sin(a) * 280;
          g.knockTimer = 0.35;
          this.damagePlayer('Фантом', Math.cos(a) * 240, -240);
        }
      }
    }
  }

  private updateLasers(dt: number): void {
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;

    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      l.timer -= dt;
      if (!l.fired && l.timer <= 0) {
        l.fired = true;
        l.timer = l.fireDuration;
        this.sound.laserFire();
        this.shake(5, 0.14);
      }
      if (l.fired) {
        const hit =
          l.axis === 'h'
            ? Math.abs(py - l.pos) < l.thickness / 2 + 12
            : Math.abs(px - l.pos) < l.thickness / 2 + 10;
        if (hit && !l.parried) {
          if (this.player.parryActive > 0) {
            l.parried = true;
            this.onParrySuccess(px, py, 'ЛУЧ ПАРИРОВАН!');
          } else {
            this.damagePlayer('Секач', 0, -220);
          }
        }
        if (l.timer <= 0) {
          this.lasers.splice(i, 1);
        }
      }
    }
  }

  private updateMines(dt: number): void {
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;

    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      m.timer -= dt;
      if (m.timer <= 0) {
        this.sound.explosion();
        this.shake(6, 0.18);
        this.spawnShockwave(m.x, m.y, m.radius, '#EAB308', 5);
        this.spawnParticles(m.x, m.y, '#F59E0B', 16, 260, 260);
        if (Math.hypot(px - m.x, py - m.y) <= m.radius) {
          if (this.player.parryActive > 0) {
            this.onParrySuccess(m.x, m.y, 'ВЗРЫВ ПОГЛОЩЁН!');
          } else {
            const dx = px - m.x;
            this.damagePlayer('Пульс', Math.sign(dx || 1) * 260, -290);
          }
        }
        this.mines.splice(i, 1);
      }
    }
  }

  private updateSpikes(dt: number): void {
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;

    for (let i = this.spikes.length - 1; i >= 0; i--) {
      const s = this.spikes[i];
      s.timer -= dt;
      if (s.timer <= 0 && s.timer > -s.activeDuration) {
        // Active spike check
        if (Math.abs(px - s.x) < s.w / 2 + 8 && py > s.y - s.h && py < s.y + 12) {
          this.damagePlayer('Капкан', 0, -340);
        }
      } else if (s.timer <= -s.activeDuration) {
        this.spikes.splice(i, 1);
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      if (pr.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (pr.homingBoss && this.boss) {
        const a = Math.atan2(this.boss.y - pr.y, this.boss.x - pr.x);
        const spd = 760;
        pr.vx += (Math.cos(a) * spd - pr.vx) * Math.min(1, dt * 10);
        pr.vy += (Math.sin(a) * spd - pr.vy) * Math.min(1, dt * 10);
      }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      if (pr.friendly) {
        if (this.boss && Math.hypot(pr.x - this.boss.x, pr.y - this.boss.y) < this.boss.radius + pr.radius) {
          this.projectiles.splice(i, 1);
          this.damageBoss(1);
          continue;
        }
      } else {
        if (Math.hypot(pr.x - px, pr.y - py) < pr.radius + 18) {
          if (this.player.parryActive > 0) {
            // Reflect straight into Boss!
            pr.friendly = true;
            pr.homingBoss = true;
            pr.color = '#FDE047';
            pr.radius = 13;
            pr.life = 3.5;
            this.onParrySuccess(pr.x, pr.y, 'ОТРАЖЕНО В БОССА!');
          } else {
            this.projectiles.splice(i, 1);
            this.damagePlayer('Абсолют', Math.sign(pr.vx || 1) * 240, -250);
          }
          continue;
        }
      }

      if (!pr.homingBoss && (pr.x < -30 || pr.x > this.blueprint.width + 30 || pr.y < -30 || pr.y > this.blueprint.height + 30)) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updatePopups(dt: number): void {
    // Eye popups
    for (let i = this.eyePopups.length - 1; i >= 0; i--) {
      const e = this.eyePopups[i];
      e.timeLeft -= dt;
      if (e.timeLeft <= 0) {
        this.eyePopups.splice(i, 1);
        this.damagePlayer('Око', 0, -210);
      }
    }

    // QTE prompts
    for (let i = this.qtePrompts.length - 1; i >= 0; i--) {
      const q = this.qtePrompts[i];
      q.timeLeft -= dt;
      if (q.timeLeft <= 0) {
        this.qtePrompts.splice(i, 1);
        this.damagePlayer('Надзор', 0, -210);
      }
    }

    // Stop Check (Freeze!) — defended as soon as the player is not touching movement controls!
    if (this.stopCheck) {
      this.stopCheck.timeLeft -= dt;
      if (this.stopCheck.timeLeft <= 0.34) {
        this.stopCheck.activeWindow = true;
      }

      const elapsedCue = this.stopCheck.maxTime - this.stopCheck.timeLeft;
      const pressingMoveKey =
        this.keys.has('KeyA') ||
        this.keys.has('KeyD') ||
        this.keys.has('KeyW') ||
        this.keys.has('KeyS') ||
        this.keys.has('ArrowLeft') ||
        this.keys.has('ArrowRight') ||
        this.keys.has('ArrowUp') ||
        this.keys.has('ArrowDown') ||
        this.keys.has('Space');
      const pressingMoveGp =
        Math.abs(this.gpMoveX) > 0.05 || this.gpDown || this.gpJumpHeld;
      const isHandsOff = !pressingMoveKey && !pressingMoveGp && this.player.dashActive <= 0;

      if (elapsedCue >= 0.22) {
        if (this.player.parryActive > 0) {
          this.onParrySuccess(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2, 'СТОП ОТРАЖЁН!');
          this.stopCheck = null;
          this.stopStillTimer = 0;
        } else if (isHandsOff) {
          this.stopStillTimer += dt;
          if (this.stopStillTimer >= 0.05) {
            this.score += 65;
            this.spawnFloatingText(this.player.x + this.player.w / 2, this.player.y - 26, 'ЗАМЕР! +65', '#10B981', 17);
            this.sound.qteHit();
            this.stopCheck = null;
            this.stopStillTimer = 0;
          }
        } else {
          this.stopStillTimer = 0;
        }
      }

      if (this.stopCheck && this.stopCheck.timeLeft <= 0) {
        this.damagePlayer('Скульптор (двигался!)', 0, -180);
        this.stopCheck = null;
        this.stopStillTimer = 0;
      }
    }

    // Jump Check (Be airborne!)
    if (this.jumpCheck) {
      this.jumpCheck.timeLeft -= dt;
      if (this.jumpCheck.timeLeft <= 0.34) {
        this.jumpCheck.activeWindow = true;
      }
      if (this.jumpCheck.timeLeft <= 0) {
        const safe = !this.player.grounded || this.player.wallDir !== 0;
        if (this.player.parryActive > 0) {
          this.onParrySuccess(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2, 'ШОК ПАРИРОВАН!');
        } else if (!safe) {
          this.damagePlayer('Шокер (на полу!)', 0, -340);
        } else {
          this.score += 65;
          this.spawnFloatingText(this.player.x + this.player.w / 2, this.player.y - 26, 'УСПЕЛ!', '#A855F7', 17);
        }
        this.jumpCheck = null;
      }
    }
  }

  // --- Level 10 Boss: АБСОЛЮТ ---

  private isBossChallengeDone(): boolean {
    return (
      this.bossLevers.every((l) => l.pulled) &&
      this.bossPlates.every((p) => p.completed)
    );
  }

  private getBossConditionLabel(): string {
    if (this.isBossChallengeDone()) return 'Условие выполнено!';
    const totalLevers = this.bossLevers.length;
    const pulledLevers = this.bossLevers.filter((l) => l.pulled).length;
    const totalPlates = this.bossPlates.length;
    const donePlates = this.bossPlates.filter((p) => p.completed).length;

    if (totalLevers > 0 && totalPlates > 0) {
      if (pulledLevers < totalLevers) {
        return `Рычаги: ${pulledLevers}/${totalLevers} → плита`;
      }
      const plate = this.bossPlates[0];
      const pct = plate ? Math.round(plate.progress * 100) : 0;
      return `Удержи центр: ${pct}%`;
    }
    if (totalLevers > 0) {
      return `Рычаги: ${pulledLevers}/${totalLevers}`;
    }
    if (totalPlates > 0) {
      return `Плиты: ${donePlates}/${totalPlates}`;
    }
    return 'Атака';
  }

  private updateBossMechanisms(dt: number, realDt: number): void {
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;
    const pBottom = this.player.y + this.player.h;

    let allLeversPulled = true;
    for (const lever of this.bossLevers) {
      if (lever.pulled) {
        lever.anim = Math.min(1, lever.anim + realDt * 6.5);
        continue;
      }
      allLeversPulled = false;
      if (Math.hypot(px - lever.x, py - (lever.y - 24)) < 54) {
        lever.pulled = true;
        this.sound.leverFlip();
        this.score += 180;
        this.bumpCombo();
        this.shake(7, 0.16);
        this.rumble(0.45, 0.65, 140);
        this.spawnShockwave(lever.x, lever.y - 26, 95, '#10B981', 4.5);
        this.spawnParticles(lever.x, lever.y - 26, '#10B981', 22, 260, 220);
        const doneCount = this.bossLevers.filter((l) => l.pulled).length;
        this.spawnFloatingText(
          lever.x,
          lever.y - 62,
          `РЫЧАГ ${doneCount}/${this.bossLevers.length}`,
          '#34D399',
          20,
        );
        if (doneCount === this.bossLevers.length && this.bossPlates.some((p) => p.requiresLevers && !p.unlocked)) {
          for (const plate of this.bossPlates) {
            if (plate.requiresLevers) {
              plate.unlocked = true;
              this.spawnShockwave(plate.x, plate.y - 10, 150, '#FDE047', 6);
            }
          }
          this.sound.plateLock();
          this.showBanner('ЦЕНТРАЛЬНАЯ ПЛИТА ОТКРЫТА! Встань в центр!', 'gold', 3.2);
        }
        // Reactive boss counter-barrage when player rips a lever!
        if (this.boss && this.boss.state !== 'dying' && this.boss.state !== 'exposed') {
          this.spawnLaser('h', py);
          this.spawnSpike();
        }
        this.emitSnapshot();
      }
    }

    for (const plate of this.bossPlates) {
      if (plate.requiresLevers && allLeversPulled && !plate.unlocked) {
        plate.unlocked = true;
      }
      if (!plate.unlocked || plate.completed) continue;

      const standingOn =
        Math.abs(px - plate.x) < plate.w / 2 + 16 &&
        Math.abs(pBottom - plate.y) < 22 &&
        this.player.vy >= -40;

      if (standingOn) {
        const prev = plate.progress;
        plate.progress = Math.min(1, plate.progress + dt * 0.58);
        if (Math.random() < 0.35) {
          this.spawnParticles(
            plate.x + (Math.random() - 0.5) * plate.w * 0.8,
            plate.y - 6,
            '#FDE047',
            1,
            90,
            -120,
          );
        }
        if (Math.floor(prev * 4) !== Math.floor(plate.progress * 4) && plate.progress < 1) {
          this.sound.qteHit();
        }
        if (plate.progress >= 1) {
          plate.completed = true;
          this.sound.plateLock();
          this.score += 240;
          this.bumpCombo();
          this.shake(10, 0.22);
          this.rumble(0.55, 0.8, 180);
          this.spawnShockwave(plate.x, plate.y - 8, 140, '#10B981', 5.5);
          this.spawnParticles(plate.x, plate.y - 8, '#34D399', 26, 320, 260);
          this.spawnFloatingText(plate.x, plate.y - 54, `${plate.label} ГОТОВА!`, '#34D399', 21);
          if (this.boss) {
            this.projectiles.push({
              x: plate.x,
              y: plate.y - 20,
              vx: 0,
              vy: -320,
              radius: 16,
              color: '#34D399',
              friendly: true,
              homingBoss: true,
              life: 4.0,
            });
            // Boss retaliates with an expanding ring of orbs
            if (this.boss.state !== 'dying' && this.boss.state !== 'exposed') {
              const count = 8;
              const orbSpd = this.boss.phase === 3 ? 330 : 410;
              for (let k = 0; k < count; k++) {
                const ang = (k / count) * Math.PI * 2;
                this.projectiles.push({
                  x: this.boss.x + Math.cos(ang) * this.boss.radius,
                  y: this.boss.y + Math.sin(ang) * this.boss.radius,
                  vx: Math.cos(ang) * orbSpd,
                  vy: Math.sin(ang) * orbSpd,
                  radius: 11,
                  color: k % 3 === 0 ? '#FDE047' : '#EF4444',
                  friendly: false,
                  life: 4.2,
                });
              }
            }
          }
          this.emitSnapshot();
        }
      } else if (plate.progress > 0) {
        // Gentle decay so dodging dashes/lasers stays fair
        plate.progress = Math.max(0, plate.progress - dt * 0.11);
      }
    }
  }

  private exposeBossCore(): void {
    const b = this.boss;
    if (!b || b.state === 'exposed' || b.state === 'dying') return;
    b.state = 'exposed';
    b.stateTimer = b.phase === 3 ? 5.6 : 6.4;
    b.vx = 0;
    b.vy = 0;
    b.dashComboLeft = 0;
    b.flashTimer = 0.4;
    // Clear active lethal attacks so the break window feels triumphant and readable
    this.lasers = [];
    this.bossWaves = [];
    this.projectiles = this.projectiles.filter((pr) => pr.friendly);
    this.hitstop = 0.1;
    this.shake(15, 0.34);
    this.rumble(0.75, 1.0, 260);
    this.sound.bossShieldBreak();
    this.spawnShockwave(b.x, b.y, 260, '#FDE047', 8);
    this.spawnParticles(b.x, b.y, '#FDE047', 36, 420, 220);
    this.showBanner('ЩИТ СЛОМАН! ВРЕЖЬСЯ ИЛИ ПАРИРУЙ В ЯДРО!', 'gold', 3.4);
    this.emitSnapshot();
  }

  private checkBossPhaseBreak(): void {
    const b = this.boss;
    if (!b || b.state === 'dying' || b.state === 'exposed') return;
    if (this.giftsCollected >= this.giftsTotal && this.isBossChallengeDone()) {
      this.exposeBossCore();
    }
  }

  private damageBoss(dmg: number): void {
    const b = this.boss;
    if (!b || b.state === 'dying') return;

    const phaseReady = this.giftsCollected >= this.giftsTotal && this.isBossChallengeDone();
    if (!phaseReady) {
      b.flashTimer = 0.14;
      this.shake(4, 0.1);
      return;
    }

    // If shield just finished and boss isn't exposed yet, expose it dramatically first!
    if (b.state !== 'exposed') {
      this.exposeBossCore();
      return;
    }

    b.hp = Math.max(0, b.hp - dmg);
    b.flashTimer = 0.38;
    this.hitstop = 0.12;
    this.parryOverlay = 0.65;
    this.score += 650;
    this.shake(18, 0.34);
    this.rumble(0.85, 1.0, 280);
    this.sound.bossHit();
    this.spawnShockwave(b.x, b.y, 240, '#FDE047', 8);
    this.spawnParticles(b.x, b.y, '#FBBF24', 44, 460, 240);
    this.spawnFloatingText(b.x, b.y - b.radius - 18, 'ФАЗА ПРОБИТА!', '#FDE047', 26);

    if (b.hp === 2) {
      this.sound.bossPhase();
      this.setupBossPhase(2);
    } else if (b.hp === 1) {
      this.sound.bossPhase();
      this.setupBossPhase(3);
    } else if (b.hp <= 0) {
      b.state = 'dying';
      b.stateTimer = 1.8;
      this.hitstop = 0;
      this.eyePopups = [];
      this.qtePrompts = [];
      this.stopCheck = null;
      this.jumpCheck = null;
      this.lasers = [];
      this.projectiles = [];
      this.mines = [];
      this.spikes = [];
      this.ghosts = [];
      this.bossLevers = [];
      this.bossPlates = [];
      this.bossWaves = [];
      this.blot = null;
      this.blotTargetSplats = [];
      this.lastLevelPerfect = !this.tookDamageThisLevel;
      this.showBanner(
        this.lastLevelPerfect ? 'ИДЕАЛЬНО! АБСОЛЮТ ПОВЕРЖЕН!' : 'АБСОЛЮТ ПОВЕРЖЕН!',
        'gold',
        3.0,
      );
      this.sound.stopMusic();
      this.sound.victory();
    }
    this.emitSnapshot();
  }

  private pickNextBossAttack(b: BossEntity, px: number, py: number): void {
    // Phase 3 (КОЛЛАПС) has its own completely distinct exclusive attack arsenal!
    const pool =
      b.phase === 3
        ? ['cataclysm', 'collapse_vortex', 'guillotine'].filter((a) => a !== b.lastAttack)
        : ['dash_chain', 'slam', 'sweep', 'spiral'].filter((a) => a !== b.lastAttack);
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    b.lastAttack = chosen;
    b.phaseAttackStep = 0;

    if (chosen === 'cataclysm') {
      b.state = 'cataclysm';
      b.stateTimer = 3.15;
      b.spiralShotTimer = 0.22;
      this.sound.telegraph('laser');
      return;
    }
    if (chosen === 'collapse_vortex') {
      b.state = 'collapse_vortex';
      b.stateTimer = 2.3;
      b.spiralShotTimer = 0.22;
      this.sound.bossPhase();
      this.spawnShockwave(this.blueprint.width / 2, 460, 260, '#EF4444', 6);
      return;
    }
    if (chosen === 'guillotine') {
      b.state = 'guillotine';
      b.stateTimer = 2.9;
      b.spiralShotTimer = 0.22;
      this.sound.telegraph('stop');
      return;
    }

    if (chosen === 'dash_chain') {
      b.dashComboLeft = 2;
      b.state = 'aim_dash';
      b.stateTimer = b.phase === 2 ? 0.58 : 0.66;
      b.targetX = px;
      b.targetY = py;
      b.dashHitDone = false;
      this.sound.telegraph('dash');
    } else if (chosen === 'slam') {
      b.state = 'aim_slam';
      b.stateTimer = 0.72;
      b.targetX = Math.max(150, Math.min(this.blueprint.width - 150, px));
      b.targetY = 848;
      this.sound.telegraph('jump');
    } else if (chosen === 'sweep') {
      b.state = 'charge_sweep';
      b.stateTimer = 0.92;
      b.sweepBeams = 2;
      b.sweepParryCooldown = 0;
      b.parriedSweepBeams = [];
      b.sweepAngle = Math.atan2(py - 440, px - this.blueprint.width / 2) + 0.55;
      b.sweepSpeed = (Math.random() < 0.5 ? 1 : -1) * (b.phase === 2 ? 0.95 : 0.8);
      this.sound.telegraph('laser');
    } else {
      b.state = 'spiral';
      b.stateTimer = 1.75;
      b.spiralShotTimer = 0.05;
      this.sound.telegraph('eye');
    }
  }

  private updateBossWaves(dt: number): void {
    if (this.bossWaves.length === 0) return;
    const px = this.player.x + this.player.w / 2;
    const pBottom = this.player.y + this.player.h;

    for (let i = this.bossWaves.length - 1; i >= 0; i--) {
      const w = this.bossWaves[i];
      w.life -= dt;
      w.x += w.vx * dt;
      if (w.life <= 0 || w.x < 10 || w.x > this.blueprint.width - 10) {
        this.bossWaves.splice(i, 1);
        continue;
      }

      const hitX = Math.abs(px - w.x) < w.w / 2 + 12;
      const hitY = pBottom > w.y - w.h + 10;
      if (hitX && hitY && !w.parried) {
        if (this.player.parryActive > 0) {
          w.parried = true;
          this.onParrySuccess(w.x, w.y - 36, 'ВОЛНА ОТБИТА!');
          this.bossWaves.splice(i, 1);
        } else {
          this.damagePlayer('Абсолют (волна)', Math.sign(w.vx) * 280, -340);
          w.parried = true;
        }
      }
    }
  }

  private pointToRayDist(
    px: number,
    py: number,
    ox: number,
    oy: number,
    dx: number,
    dy: number,
    length: number,
  ): number {
    const t = Math.max(0, Math.min(length, (px - ox) * dx + (py - oy) * dy));
    return Math.hypot(px - (ox + dx * t), py - (oy + dy * t));
  }

  private updateBoss(dt: number, realDt: number): void {
    const b = this.boss;
    if (!b) return;

    b.rot += dt * (b.state === 'exposed' ? 0.6 : b.phase === 3 ? 3.0 : b.phase === 2 ? 2.5 : 1.5);
    b.pulsePhase += realDt * 5.2;
    if (b.flashTimer > 0) b.flashTimer -= realDt;

    if (b.state === 'dying') {
      b.stateTimer -= realDt;
      if (Math.random() < 0.5) {
        this.spawnParticles(
          b.x + (Math.random() - 0.5) * 140,
          b.y + (Math.random() - 0.5) * 140,
          Math.random() < 0.5 ? '#FDE047' : '#FB7185',
          10,
          360,
          200,
        );
        this.shake(10, 0.14);
      }
      if (b.stateTimer <= 0) {
        this.boss = null;
        this.hitstop = 0;
        this.score += 2000;
        this.phase = 'VICTORY';
        this.keys.clear();
        this.updateSaveOnEnd(true);
        this.emitSnapshot();
      }
      return;
    }

    this.updateBossMechanisms(realDt, realDt);
    this.updateBossWaves(dt);

    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;

    // Trigger dramatic vulnerable break window as soon as gifts + physical challenge are complete
    if (b.state !== 'exposed' && this.giftsCollected >= this.giftsTotal && this.isBossChallengeDone()) {
      this.exposeBossCore();
      return;
    }

    // Exposed vulnerable window: Boss drops to center deck glowing gold — dash/jump/parry into it!
    if (b.state === 'exposed') {
      const targetX = this.blueprint.width / 2;
      const targetY = 560 + Math.sin(this.worldTime * 4) * 14;
      b.x += (targetX - b.x) * Math.min(1, realDt * 5.5);
      b.y += (targetY - b.y) * Math.min(1, realDt * 5.5);
      b.stateTimer -= realDt;

      if (Math.hypot(b.x - px, b.y - py) < b.radius + 32) {
        this.player.vy = -420;
        this.damageBoss(1);
        return;
      }

      if (b.stateTimer <= 0) {
        // Gentle re-exposure after brief recoil so there is zero softlock
        b.state = 'stagger';
        b.stateTimer = 0.7;
        this.showBanner('ЯДРО ВОССТАНАВЛИВАЕТСЯ!', 'amber', 1.6);
      }
      return;
    }

    // Keep phase gifts spawning until all needed for the phase are spawned/collected
    b.giftTimer -= dt;
    const maxOnField = b.phase === 3 ? 4 : 3;
    if (b.giftTimer <= 0 && this.gifts.length < maxOnField) {
      this.spawnBossCoreGifts(1);
      b.giftTimer = b.phase === 3 ? 1.8 : 2.2;
    }

    // Periodic platform pressure so you can't camp safely on decks or plates
    b.hazardTimer -= dt;
    if (b.hazardTimer <= 0) {
      b.hazardTimer = b.phase === 3 ? 3.25 : b.phase === 2 ? 3.5 : 4.5;
      if (Math.random() < 0.55) {
        this.spawnSpike();
      } else {
        this.spawnMine(px + (Math.random() - 0.5) * 90, py);
      }
    }

    // Harassment attention checks (eyes, QTE, stop/jump, blot)
    b.attentionTimer -= dt;
    if (b.attentionTimer <= 0) {
      b.attentionTimer = b.phase === 3 ? 4.0 : b.phase === 2 ? 4.0 : 4.8;
      const roll = Math.random();
      if (roll < 0.25 && this.eyePopups.length < 1) {
        this.spawnEyePopup(true);
      } else if (roll < 0.5 && this.qtePrompts.length < 1) {
        this.spawnQtePrompt(true);
      } else if (roll < 0.75 && !this.stopCheck && !this.jumpCheck) {
        this.spawnStopCheck(true);
      } else if (b.phase !== 3 && roll < 0.92 && !this.stopCheck && !this.jumpCheck) {
        this.spawnJumpCheck(true);
      }
    }

    b.stateTimer -= dt;

    if (b.state === 'stagger') {
      b.vx *= 0.88;
      b.vy *= 0.88;
      if (b.stateTimer <= 0) {
        b.state = 'hover';
        b.stateTimer = b.phase === 3 ? 0.48 : b.phase === 2 ? 0.52 : 0.68;
      }
      return;
    }

    if (b.state === 'hover') {
      const hoverX = this.blueprint.width / 2 + Math.sin(this.worldTime * (b.phase === 3 ? 1.44 : 1.35)) * 460;
      const hoverY = 205 + Math.cos(this.worldTime * 2.1) * 58;
      b.x += (hoverX - b.x) * Math.min(1, dt * 4.2);
      b.y += (hoverY - b.y) * Math.min(1, dt * 4.2);
      if (b.stateTimer <= 0) {
        this.pickNextBossAttack(b, px, py);
      }
    } else if (b.state === 'aim_dash') {
      if (b.stateTimer > 0.16) {
        b.targetX = px;
        b.targetY = py;
      }
      if (b.stateTimer <= 0) {
        b.state = 'dash';
        b.stateTimer = 0.44;
        const ang = Math.atan2(b.targetY - b.y, b.targetX - b.x);
        const spd = b.phase === 3 ? 945 : b.phase === 2 ? 1080 : 980;
        b.vx = Math.cos(ang) * spd;
        b.vy = Math.sin(ang) * spd;
        this.sound.dash();
      }
    } else if (b.state === 'dash') {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (Math.random() < 0.75) {
        this.afterimages.push({
          x: b.x - b.radius * 0.65,
          y: b.y - b.radius * 0.65,
          w: b.radius * 1.3,
          h: b.radius * 1.3,
          color: b.phase === 3 ? '#EF4444' : '#F43F5E',
          life: 0.22,
          maxLife: 0.22,
        });
      }
      if (!b.dashHitDone && Math.hypot(b.x - px, b.y - py) < b.radius + 14) {
        if (this.player.parryActive > 0) {
          b.dashHitDone = true;
          b.dashComboLeft = 0;
          b.state = 'stagger';
          b.stateTimer = 1.1;
          this.onParrySuccess(b.x, b.y, 'КОНТРУДАР!');
          const openPlate = this.bossPlates.find((p) => p.unlocked && !p.completed);
          if (openPlate) {
            openPlate.progress = Math.min(1, openPlate.progress + 0.45);
          }
          this.checkBossPhaseBreak();
          return;
        } else {
          b.dashHitDone = true;
          this.damagePlayer('Абсолют', Math.sign(b.vx) * 340, -310);
        }
      }
      if (
        b.stateTimer <= 0 ||
        b.x < 100 ||
        b.x > this.blueprint.width - 100 ||
        b.y < 100 ||
        b.y > this.blueprint.height - 110
      ) {
        this.shake(8, 0.16);
        this.spawnShockwave(b.x, b.y, 130, '#EF4444', 5);
        b.dashComboLeft -= 1;
        if (b.dashComboLeft > 0) {
          b.state = 'aim_dash';
          b.stateTimer = b.phase === 3 ? 0.45 : 0.44;
          b.targetX = px;
          b.targetY = py;
          b.dashHitDone = false;
          this.sound.telegraph('dash');
        } else {
          b.state = 'hover';
          b.stateTimer = b.phase === 3 ? 0.5 : b.phase === 2 ? 0.54 : 0.72;
        }
      }
    } else if (b.state === 'aim_slam') {
      // Swiftly drift above target X before dropping like a hammer
      b.x += (b.targetX - b.x) * Math.min(1, dt * 8.0);
      b.y += (170 - b.y) * Math.min(1, dt * 7.5);
      if (b.stateTimer > 0.25) {
        b.targetX = Math.max(150, Math.min(this.blueprint.width - 150, px));
      }
      if (b.stateTimer <= 0) {
        b.state = 'slam';
        b.stateTimer = 0.65;
        b.dashHitDone = false;
        b.vx = 0;
        b.vy = 1380;
      }
    } else if (b.state === 'slam') {
      b.y += b.vy * dt;
      if (!b.dashHitDone && Math.hypot(b.x - px, b.y - py) < b.radius + 16) {
        b.dashHitDone = true;
        this.damagePlayer('Абсолют (удар)', Math.sign(px - b.x || 1) * 320, -340);
      }
      if (b.y >= 848) {
        b.y = 848;
        b.vy = 0;
        this.sound.bossSlam();
        this.shake(15, 0.28);
        this.rumble(0.7, 0.95, 220);
        this.spawnShockwave(b.x, 916, 180, '#F97316', 7);
        this.spawnParticles(b.x, 912, '#F97316', 28, 380, 260);
        const waveSpd = b.phase === 3 ? 528 : b.phase === 2 ? 590 : 530;
        this.bossWaves.push(
          { x: b.x - 40, y: 920, vx: -waveSpd, w: 34, h: 74, life: 2.2, parried: false },
          { x: b.x + 40, y: 920, vx: waveSpd, w: 34, h: 74, life: 2.2, parried: false },
        );
        if (b.phase === 3) {
          this.spawnSpike();
        }
        b.state = 'hover';
        b.stateTimer = b.phase === 3 ? 0.56 : 0.65;
      }
    } else if (b.state === 'charge_sweep') {
      const cx = this.blueprint.width / 2;
      const cy = 440;
      b.x += (cx - b.x) * Math.min(1, dt * 6.5);
      b.y += (cy - b.y) * Math.min(1, dt * 6.5);
      if (b.stateTimer <= 0) {
        b.state = 'sweep';
        b.stateTimer = b.phase === 3 ? 2.05 : 2.15;
        this.sound.laserFire();
        this.shake(7, 0.2);
      }
    } else if (b.state === 'sweep') {
      if (b.sweepParryCooldown > 0) b.sweepParryCooldown = Math.max(0, b.sweepParryCooldown - dt);
      b.sweepAngle += b.sweepSpeed * dt;
      for (let i = 0; i < b.sweepBeams; i++) {
        if (b.parriedSweepBeams.includes(i)) continue;
        const ang = b.sweepAngle + (i / b.sweepBeams) * Math.PI * 2;
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        const dist = this.pointToRayDist(px, py, b.x, b.y, dx, dy, 1600);
        if (dist < 22 && Math.hypot(px - b.x, py - b.y) > b.radius * 0.5) {
          if (this.player.parryActive > 0 && b.sweepParryCooldown <= 0) {
            b.parriedSweepBeams.push(i);
            b.sweepParryCooldown = 0.25;
            this.player.invuln = Math.max(this.player.invuln, 0.35);
            this.onParrySuccess(px, py, 'ЛУЧ ПАРИРОВАН!');
          } else if (b.sweepParryCooldown <= 0) {
            this.damagePlayer('Абсолют (луч)', -dy * 220, -240);
          }
        }
      }
      if (b.stateTimer <= 0) {
        b.state = 'hover';
        b.stateTimer = b.phase === 3 ? 0.5 : 0.6;
      }
    } else if (b.state === 'spiral') {
      const hoverX = this.blueprint.width / 2 + Math.sin(this.worldTime * 1.4) * 260;
      b.x += (hoverX - b.x) * Math.min(1, dt * 3.5);
      b.y += (260 - b.y) * Math.min(1, dt * 3.5);
      b.spiralShotTimer -= dt;
      if (b.spiralShotTimer <= 0) {
        b.spiralShotTimer = b.phase === 3 ? 0.2 : b.phase === 2 ? 0.2 : 0.25;
        const arms = b.phase === 3 ? 4 : 3;
        const base = this.worldTime * 3.4;
        const spd = b.phase === 3 ? 385 : 410;
        for (let i = 0; i < arms; i++) {
          const ang = base + (i / arms) * Math.PI * 2;
          const isParryOrb = i === 0 && Math.floor(this.worldTime * 4) % 2 === 0;
          this.projectiles.push({
            x: b.x + Math.cos(ang) * b.radius,
            y: b.y + Math.sin(ang) * b.radius,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            radius: isParryOrb ? 13 : 10,
            color: isParryOrb ? '#FDE047' : '#EF4444',
            friendly: false,
            life: 4.5,
          });
        }
        this.sound.telegraph('mine');
      }
      if (b.stateTimer <= 0) {
        b.state = 'hover';
        b.stateTimer = b.phase === 3 ? 0.5 : 0.58;
      }
    } else if (b.state === 'cataclysm') {
      // Phase 3 Exclusive #1: 3 staggered sky-pillar meteor barrages sweeping the arena
      b.x += (this.blueprint.width / 2 - b.x) * Math.min(1, dt * 5.0);
      b.y += (175 - b.y) * Math.min(1, dt * 5.0);
      b.spiralShotTimer -= dt;
      if (b.spiralShotTimer <= 0 && b.phaseAttackStep < 3) {
        b.phaseAttackStep += 1;
        b.spiralShotTimer = 0.9;
        const stepOffset = (b.phaseAttackStep - 2) * 140;
        const centerX = Math.max(180, Math.min(this.blueprint.width - 180, px + stepOffset * 0.45));
        this.spawnLaser('v', Math.max(100, centerX - 190));
        this.spawnLaser('v', Math.min(this.blueprint.width - 100, centerX + 190));
        this.spawnLaser('v', Math.max(100, centerX - 560));
        this.spawnLaser('v', Math.min(this.blueprint.width - 100, centerX + 560));
        if (b.phaseAttackStep !== 2) {
          this.spawnMine(px + (Math.random() - 0.5) * 160, Math.min(860, py));
        }
        this.shake(6, 0.14);
      }
      if (b.stateTimer <= 0) {
        b.state = 'hover';
        b.stateTimer = 0.5;
      }
    } else if (b.state === 'collapse_vortex') {
      // Phase 3 Exclusive #2: Gravity Vortex pulls player inward while firing counter-rotating rings
      const cx = this.blueprint.width / 2;
      const cy = 460;
      b.x += (cx - b.x) * Math.min(1, dt * 6.0);
      b.y += (cy - b.y) * Math.min(1, dt * 6.0);

      const dx = b.x - px;
      const dy = b.y - py;
      const dist = Math.hypot(dx, dy);
      if (dist > b.radius + 18 && dist < 860 && this.player.dashActive <= 0) {
        const pull = 200 * dt;
        this.player.vx += (dx / dist) * pull * 3.1;
        this.player.vy += (dy / dist) * pull * 1.4;
      } else if (dist <= b.radius + 14) {
        if (this.player.parryActive > 0) {
          this.player.invuln = Math.max(this.player.invuln, 0.35);
          this.onParrySuccess(b.x, b.y, 'ВИХРЬ ОТБИТ!');
          this.player.vx = -Math.sign(dx || 1) * 420;
          this.player.vy = -340;
        } else {
          this.damagePlayer('Абсолют (коллапс)', -Math.sign(dx || 1) * 340, -300);
        }
      }

      b.spiralShotTimer -= dt;
      if (b.spiralShotTimer <= 0) {
        b.spiralShotTimer = 0.42;
        b.phaseAttackStep += 1;
        const count = 6;
        const spin = b.phaseAttackStep * (b.phaseAttackStep % 2 === 0 ? 0.39 : -0.39);
        for (let i = 0; i < count; i++) {
          const ang = spin + (i / count) * Math.PI * 2;
          const isParryOrb = i === 0 || i === 3;
          this.projectiles.push({
            x: b.x + Math.cos(ang) * (b.radius + 6),
            y: b.y + Math.sin(ang) * (b.radius + 6),
            vx: Math.cos(ang) * 356,
            vy: Math.sin(ang) * 356,
            radius: isParryOrb ? 13 : 10,
            color: isParryOrb ? '#FDE047' : '#F43F5E',
            friendly: false,
            life: 4.0,
          });
        }
        this.spawnParticles(
          b.x + (Math.random() - 0.5) * 260,
          b.y + (Math.random() - 0.5) * 260,
          '#FB7185',
          6,
          140,
          0,
        );
        this.sound.telegraph('eye');
      }

      if (b.stateTimer <= 0) {
        b.state = 'hover';
        b.stateTimer = 0.52;
      }
    } else if (b.state === 'guillotine') {
      // Phase 3 Exclusive #3: Closing pincer waves from BOTH walls + alternating laser cage
      const flankX = px < this.blueprint.width / 2 ? this.blueprint.width - 260 : 260;
      b.x += (flankX - b.x) * Math.min(1, dt * 6.0);
      b.y += (280 - b.y) * Math.min(1, dt * 5.0);
      b.spiralShotTimer -= dt;
      if (b.spiralShotTimer <= 0 && b.phaseAttackStep < 2) {
        b.phaseAttackStep += 1;
        b.spiralShotTimer = 1.18;
        // Closing pincer shockwave walls racing toward center from both edges!
        this.bossWaves.push(
          { x: 70, y: 920, vx: 496, w: 36, h: 78, life: 2.6, parried: false },
          { x: this.blueprint.width - 70, y: 920, vx: -496, w: 36, h: 78, life: 2.6, parried: false },
        );
        if (b.phaseAttackStep === 1) {
          this.spawnLaser('h', 540);
          this.spawnLaser('h', 745);
        } else {
          this.spawnLaser('h', 410);
          this.spawnLaser('h', 690);
        }
        this.sound.bossSlam();
        this.shake(10, 0.2);
      }
      if (b.stateTimer <= 0) {
        b.state = 'hover';
        b.stateTimer = 0.5;
      }
    } else {
      if (b.stateTimer <= 0) {
        b.state = 'hover';
        b.stateTimer = b.phase === 3 ? 0.5 : 0.65;
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.alpha = Math.max(0, pt.life / pt.maxLife);
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const t = 1 - sw.life / sw.maxLife;
      sw.radius = 10 + (sw.maxRadius - 10) * (1 - (1 - t) * (1 - t));
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
    }
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const ai = this.afterimages[i];
      ai.life -= dt;
      if (ai.life <= 0) this.afterimages.splice(i, 1);
    }
  }

  // --- Rendering (Crisp Industrial Brutalist Aesthetic) ---

  private render(): void {
    const ctx = this.ctx;
    ctx.save();

    // 1. Background sky / industrial brutalist cavern
    const isBoss = Boolean(this.boss);
    const bossP3 = this.boss?.phase === 3;
    const bgGrad = ctx.createLinearGradient(0, 0, 0, this.viewH);
    if (bossP3) {
      bgGrad.addColorStop(0, '#1D0C10');
      bgGrad.addColorStop(1, '#0F0B0F');
    } else if (isBoss) {
      bgGrad.addColorStop(0, '#161118');
      bgGrad.addColorStop(1, '#0D0E13');
    } else {
      bgGrad.addColorStop(0, '#151922');
      bgGrad.addColorStop(1, '#0E1016');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Subtle parallax concrete pillars
    ctx.fillStyle = bossP3 ? 'rgba(65, 22, 30, 0.25)' : 'rgba(30, 36, 48, 0.42)';
    const parallax = -this.camX * 0.25;
    for (let x = -200; x < this.viewW + 400; x += 260) {
      const px = ((x + parallax) % (this.viewW + 520)) - 120;
      ctx.fillRect(px, 0, 74, this.viewH);
    }

    // Subtle architectural grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.045)';
    ctx.lineWidth = 1;
    const gridOffset = -(this.camX * 0.5) % 80;
    const gridYOffset = -(this.camY * 0.5) % 80;
    ctx.beginPath();
    for (let x = gridOffset; x < this.viewW; x += 80) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.viewH);
    }
    for (let y = gridYOffset; y < this.viewH; y += 80) {
      ctx.moveTo(0, y);
      ctx.lineTo(this.viewW, y);
    }
    ctx.stroke();

    // Giant atmospheric background Clock dial (Часы enemy)
    if (this.clock && !this.boss && this.phase === 'PLAYING') {
      this.drawBackgroundClock(ctx, this.clock);
    }

    // Apply camera + shake
    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0) {
      sx = (Math.random() - 0.5) * this.shakeMag * 2;
      sy = (Math.random() - 0.5) * this.shakeMag * 2;
    }
    ctx.translate(-Math.round(this.camX + sx), -Math.round(this.camY + sy));

    // Ambient floating motes
    for (const m of this.ambientMotes) {
      ctx.fillStyle = bossP3 ? `rgba(248, 113, 113, ${m.a})` : `rgba(226, 232, 240, ${m.a})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Platforms
    for (const pl of this.platforms) {
      if (pl.oneWay) {
        ctx.fillStyle = '#252C38';
        ctx.fillRect(pl.x, pl.y, pl.w, pl.h);
        // High-contrast top trim
        ctx.fillStyle = pl.moving ? '#F59E0B' : '#58657E';
        ctx.fillRect(pl.x, pl.y, pl.w, 5);
        // Rivet ticks
        ctx.fillStyle = 'rgba(15, 23, 42, 0.5)';
        for (let rx = pl.x + 14; rx < pl.x + pl.w - 10; rx += 32) {
          ctx.fillRect(rx, pl.y + 11, 5, 5);
        }
      } else {
        ctx.fillStyle = '#1E2430';
        ctx.fillRect(pl.x, pl.y, pl.w, pl.h);
        ctx.fillStyle = '#3B4559';
        ctx.fillRect(pl.x, pl.y, pl.w, 5);
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
        ctx.strokeRect(pl.x + 0.5, pl.y + 0.5, pl.w - 1, pl.h - 1);
      }
    }

    // Jump pads (amber hazard stripes)
    for (const pad of this.jumpPads) {
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(pad.x, pad.y, pad.w, 12);
      ctx.fillStyle = '#111318';
      for (let i = 0; i < pad.w - 6; i += 14) {
        ctx.fillRect(pad.x + i + 4, pad.y + 2, 6, 8);
      }
      // Upward chevron glow
      const pulse = 0.3 + Math.abs(Math.sin(this.worldTime * 4.5)) * 0.45;
      ctx.strokeStyle = `rgba(251, 191, 36, ${pulse})`;
      ctx.lineWidth = 2.5;
      const cx = pad.x + pad.w / 2;
      ctx.beginPath();
      ctx.moveTo(cx - 12, pad.y - 6);
      ctx.lineTo(cx, pad.y - 16);
      ctx.lineTo(cx + 12, pad.y - 6);
      ctx.stroke();
    }

    // Spikes
    for (const s of this.spikes) {
      if (s.timer > 0) {
        const ratio = 1 - s.timer / s.warnDuration;
        ctx.fillStyle = `rgba(249, 115, 22, ${0.15 + ratio * 0.35})`;
        ctx.fillRect(s.x - s.w / 2, s.y - s.h, s.w, s.h);
        ctx.fillStyle = '#F97316';
        ctx.fillRect(s.x - s.w / 2, s.y - 6, s.w, 6);
      } else {
        ctx.fillStyle = '#EF4444';
        const teeth = 3;
        const tw = s.w / teeth;
        for (let i = 0; i < teeth; i++) {
          ctx.beginPath();
          ctx.moveTo(s.x - s.w / 2 + i * tw, s.y);
          ctx.lineTo(s.x - s.w / 2 + i * tw + tw / 2, s.y - s.h);
          ctx.lineTo(s.x - s.w / 2 + (i + 1) * tw, s.y);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    // Mines
    for (const m of this.mines) {
      const ratio = 1 - m.timer / m.maxTimer;
      ctx.strokeStyle = `rgba(234, 179, 8, ${0.25 + ratio * 0.65})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Inner filling ring
      ctx.fillStyle = `rgba(234, 179, 8, ${0.08 + ratio * 0.22})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.radius * ratio, 0, Math.PI * 2);
      ctx.fill();

      // Core bomb
      const blink = Math.sin(this.worldTime * (8 + ratio * 24)) > 0;
      ctx.fillStyle = blink ? '#FDE047' : '#334155';
      ctx.beginPath();
      ctx.arc(m.x, m.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(m.x, m.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Exit portal
    if (this.exitPos) {
      const { x, y } = this.exitPos;
      // Tall light beacon
      const colGrad = ctx.createLinearGradient(x, y - 220, x, y + 40);
      colGrad.addColorStop(0, 'rgba(16, 185, 129, 0)');
      colGrad.addColorStop(1, 'rgba(16, 185, 129, 0.26)');
      ctx.fillStyle = colGrad;
      ctx.fillRect(x - 38, y - 220, 76, 260);

      const r = 34 + Math.sin(this.exitPulse) * 4;
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
      ctx.beginPath();
      ctx.arc(x, y, r - 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ECFDF5';
      ctx.font = '700 13px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ВЫХОД', x, y - r - 12);
    }

    // Gifts & Decoy gifts
    for (const g of this.gifts) {
      this.drawGift(ctx, g);
    }

    // Healing hearts
    for (const h of this.hearts) {
      this.drawHeart(ctx, h);
    }

    // Lasers
    for (const l of this.lasers) {
      if (!l.fired) {
        const blink = Math.sin(this.worldTime * 30) > 0;
        ctx.fillStyle = blink ? 'rgba(239, 68, 68, 0.22)' : 'rgba(239, 68, 68, 0.08)';
        if (l.axis === 'h') {
          ctx.fillRect(0, l.pos - l.thickness / 2, this.blueprint.width, l.thickness);
          ctx.fillStyle = '#EF4444';
          ctx.fillRect(0, l.pos - 1.5, this.blueprint.width, 3);
        } else {
          ctx.fillRect(l.pos - l.thickness / 2, 0, l.thickness, this.blueprint.height);
          ctx.fillStyle = '#EF4444';
          ctx.fillRect(l.pos - 1.5, 0, 3, this.blueprint.height);
        }
      } else {
        ctx.fillStyle = l.parried ? '#FDE047' : '#EF4444';
        if (l.axis === 'h') {
          ctx.fillRect(0, l.pos - l.thickness / 2, this.blueprint.width, l.thickness);
          ctx.fillStyle = '#FEF2F2';
          ctx.fillRect(0, l.pos - l.thickness * 0.2, this.blueprint.width, l.thickness * 0.4);
        } else {
          ctx.fillRect(l.pos - l.thickness / 2, 0, l.thickness, this.blueprint.height);
          ctx.fillStyle = '#FEF2F2';
          ctx.fillRect(l.pos - l.thickness * 0.2, 0, l.thickness * 0.4, this.blueprint.height);
        }
      }
    }

    // Dashers
    for (const d of this.dashers) {
      if (d.state === 'aim') {
        const flash = d.timer < 0.2;
        ctx.strokeStyle = flash ? '#FDE047' : 'rgba(239, 68, 68, 0.75)';
        ctx.lineWidth = flash ? 4 : 2.5;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + Math.cos(d.angle) * 900, d.y + Math.sin(d.angle) * 900);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.angle);
      ctx.fillStyle = d.state === 'stun' ? '#64748B' : d.state === 'aim' && d.timer < 0.2 ? '#FEF08A' : '#EF4444';
      ctx.beginPath();
      ctx.moveTo(26, 0);
      ctx.lineTo(-18, -16);
      ctx.lineTo(-10, 0);
      ctx.lineTo(-18, 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FEF2F2';
      ctx.beginPath();
      ctx.arc(4, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Ghosts
    for (const g of this.ghosts) {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.fillStyle = g.stunTimer > 0 ? 'rgba(148, 163, 184, 0.55)' : 'rgba(56, 189, 248, 0.85)';
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(20, 0);
      ctx.lineTo(0, 24);
      ctx.lineTo(-20, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0C4A6E';
      ctx.beginPath();
      ctx.arc(-5, -2, 3.5, 0, Math.PI * 2);
      ctx.arc(5, -2, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Boss arena shockwave walls
    for (const w of this.bossWaves) {
      ctx.save();
      ctx.translate(w.x, w.y);
      const grad = ctx.createLinearGradient(0, -w.h, 0, 0);
      grad.addColorStop(0, '#FEF08A');
      grad.addColorStop(0.35, '#F97316');
      grad.addColorStop(1, 'rgba(239, 68, 68, 0.18)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-w.w * 0.7, 0);
      ctx.quadraticCurveTo(0, -w.h * 1.15, w.w * 0.7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    // Boss arena physical challenges (conduits, levers, pressure plates)
    if (this.boss && (this.bossLevers.length > 0 || this.bossPlates.length > 0)) {
      this.drawBossMechanisms(ctx, this.boss);
    }

    // Boss
    if (this.boss) {
      this.drawBoss(ctx, this.boss);
    }

    // Projectiles
    for (const pr of this.projectiles) {
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    // Afterimages
    for (const ai of this.afterimages) {
      ctx.globalAlpha = (ai.life / ai.maxLife) * 0.45;
      ctx.fillStyle = ai.color;
      ctx.fillRect(ai.x, ai.y, ai.w, ai.h);
      ctx.globalAlpha = 1;
    }

    // Brass Gears (Часы)
    for (const g of this.gears) {
      this.drawGear(ctx, g);
    }

    // Echo trail & silhouettes (Эхо)
    this.drawEchoes(ctx);

    // Unleashed Clock chaser (Часы)
    if (this.clock && this.clock.unleashed) {
      this.drawClock(ctx, this.clock);
    }

    // Player
    this.drawPlayer(ctx);

    // Shockwaves
    for (const sw of this.shockwaves) {
      ctx.globalAlpha = Math.max(0, sw.life / sw.maxLife);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = sw.lineWidth;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Particles
    for (const pt of this.particles) {
      ctx.globalAlpha = pt.alpha;
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // Floating combat texts
    ctx.textAlign = 'center';
    for (const ft of this.floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = ft.color;
      ctx.font = `700 ${ft.size}px "Russo One", system-ui, sans-serif`;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // Off-screen directional indicator for Exit Portal or last few remaining gifts
    if (this.phase === 'PLAYING' && this.exitPos) {
      this.drawOffscreenBeacon(ctx, this.exitPos.x, this.exitPos.y, '#10B981', 'ВЫХОД');
    } else if (this.phase === 'PLAYING' && !this.boss) {
      const realGifts = this.gifts.filter((g) => !g.decoy);
      if (realGifts.length > 0 && realGifts.length <= 3) {
        const px = this.player.x + this.player.w / 2;
        const py = this.player.y + this.player.h / 2;
        let nearest = realGifts[0];
        let bestD = Infinity;
        for (const g of realGifts) {
          const d = Math.hypot(g.x - px, g.y - py);
          if (d < bestD) {
            bestD = d;
            nearest = g;
          }
        }
        this.drawOffscreenBeacon(ctx, nearest.x, nearest.y, '#FBBF24', 'ПОДАРОК');
      }
    }

    // Darkness Escalation Modifier (radial lights around player, gifts, exit, gears, boss)
    const darkStacks = this.activeModifiers.get('darkness') ?? 0;
    if (darkStacks > 0 && this.phase === 'PLAYING') {
      this.renderDarknessLayer(ctx, darkStacks);
    }

    // Screen-space feedback tints (subtle, never ugly wash)
    if (this.timeSlowTimer > 0) {
      ctx.fillStyle = 'rgba(168, 85, 247, 0.08)';
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }
    if (this.parryOverlay > 0) {
      ctx.fillStyle = `rgba(253, 224, 71, ${this.parryOverlay * 0.35})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }
    if (this.hitstop > 0 && this.parryImpactPoint) {
      // Crisp 0.1s parry impact-frame burst around the contact point
      const ix = this.parryImpactPoint.x - this.camX;
      const iy = this.parryImpactPoint.y - this.camY;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      ctx.translate(ix, iy);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 5;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 28, Math.sin(a) * 28);
        ctx.lineTo(Math.cos(a) * 86, Math.sin(a) * 86);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (this.damageOverlay > 0) {
      ctx.fillStyle = `rgba(239, 68, 68, ${this.damageOverlay * 0.42})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }
    if (this.flashOverlay > 0) {
      ctx.fillStyle = `rgba(248, 250, 252, ${this.flashOverlay * 0.7})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }
  }

  private renderDarknessLayer(ctx: CanvasRenderingContext2D, stacks: number): void {
    const w = Math.max(1, Math.ceil(this.viewW));
    const h = Math.max(1, Math.ceil(this.viewH));
    if (!this.darknessCanvas) {
      this.darknessCanvas = document.createElement('canvas');
    }
    if (this.darknessCanvas.width !== w || this.darknessCanvas.height !== h) {
      this.darknessCanvas.width = w;
      this.darknessCanvas.height = h;
    }

    const dctx = this.darknessCanvas.getContext('2d');
    if (!dctx) return;

    dctx.globalCompositeOperation = 'source-over';
    dctx.clearRect(0, 0, w, h);
    dctx.fillStyle = `rgba(4, 6, 10, ${Math.min(0.97, 0.94 + (stacks - 1) * 0.02)})`;
    dctx.fillRect(0, 0, w, h);

    dctx.globalCompositeOperation = 'destination-out';
    const punch = (wx: number, wy: number, radius: number) => {
      const sx = wx - this.camX;
      const sy = wy - this.camY;
      if (sx < -radius || sx > w + radius || sy < -radius || sy > h + radius) return;
      const grad = dctx.createRadialGradient(sx, sy, radius * 0.16, sx, sy, radius);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(0.6, 'rgba(0,0,0,0.68)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = grad;
      dctx.beginPath();
      dctx.arc(sx, sy, radius, 0, Math.PI * 2);
      dctx.fill();
    };

    const playerRadius = Math.max(115, 138 - (stacks - 1) * 18);
    punch(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2, playerRadius);

    for (const g of this.gifts) {
      punch(g.x, g.y, 56);
    }
    for (const h of this.hearts) {
      punch(h.x, h.y, 68);
    }
    if (this.exitPos) {
      punch(this.exitPos.x, this.exitPos.y, 108);
    }
    for (const gear of this.gears) {
      punch(gear.x, gear.y, 56);
    }
    if (this.boss) {
      punch(this.boss.x, this.boss.y, 140);
    }

    ctx.drawImage(this.darknessCanvas, 0, 0, this.viewW, this.viewH);
  }

  private drawHeart(ctx: CanvasRenderingContext2D, h: HeartEntity): void {
    ctx.save();
    ctx.translate(h.x, h.y);
    const pulse = 1 + Math.sin(this.worldTime * 6 + h.id) * 0.08;
    const fullHp = this.player.hp >= this.player.maxHp;
    if (fullHp) ctx.globalAlpha = 0.72;

    // Soft glowing halo
    ctx.fillStyle = 'rgba(244, 63, 94, 0.2)';
    ctx.beginPath();
    ctx.arc(0, 0, 24 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(251, 113, 133, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 19 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp vector heart
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#F43F5E';
    ctx.strokeStyle = '#FECDD3';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.bezierCurveTo(-15, 1, -15, -12, -6.5, -12);
    ctx.bezierCurveTo(-2, -12, 0, -8.5, 0, -6.5);
    ctx.bezierCurveTo(0, -8.5, 2, -12, 6.5, -12);
    ctx.bezierCurveTo(15, -12, 15, 1, 0, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tiny glossy highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.ellipse(-5.5, -6, 2.6, 1.5, -0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawGift(ctx: CanvasRenderingContext2D, g: GiftEntity): void {
    ctx.save();
    const isArming = Boolean(g.decoy && (g.armTimer ?? 0) > 0);
    const glitchPulse = g.decoy ? Math.sin(this.worldTime * 27 + g.id * 1.7) : 0;
    const isGlitching = g.decoy && !isArming && glitchPulse > 0.72;
    const jitterX = isGlitching ? (Math.sin(this.worldTime * 110 + g.id) * 2.2) : 0;
    ctx.translate(g.x + jitterX, g.y);

    if (isArming) {
      ctx.globalAlpha = 0.55;
    }

    // Subtle ground beacon glow
    ctx.fillStyle = g.decoy ? 'rgba(250, 204, 21, 0.18)' : 'rgba(251, 191, 36, 0.18)';
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();

    // Weak chromatic ghost offset when decoy glitches
    if (isGlitching) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.fillRect(-15, -11, 26, 22);
      ctx.fillStyle = 'rgba(244, 63, 94, 0.24)';
      ctx.fillRect(-11, -11, 26, 22);
    }

    // Box (yellow for decoy gifts!)
    ctx.fillStyle = g.decoy ? '#EAB308' : this.boss ? '#F59E0B' : '#FB7185';
    ctx.fillRect(-13, -11, 26, 22);
    // Ribbon
    ctx.fillStyle = g.decoy ? '#FEF08A' : '#FDE047';
    ctx.fillRect(-3.5, -11, 7, 22);
    ctx.fillRect(-13, -3, 26, 6);
    // Bow
    ctx.strokeStyle = g.decoy ? '#FEF9C3' : '#FEF08A';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(-5, -14, 5, 3, -0.35, 0, Math.PI * 2);
    ctx.ellipse(5, -14, 5, 3, 0.35, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle horizontal scan glitch slices on decoy gift
    if (g.decoy) {
      const sliceY = Math.sin(this.worldTime * 11 + g.id) * 8;
      ctx.fillStyle = 'rgba(254, 249, 195, 0.55)';
      ctx.fillRect(-14, sliceY - 1, 28, 1.5);
      if (isGlitching) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.5)';
        ctx.fillRect(-15, -sliceY * 0.7, 30, 2);
      }
      // Subtle arming ring countdown during first 3s
      if (isArming && g.armTimer !== undefined) {
        const pct = Math.max(0, Math.min(1, g.armTimer / 3.0));
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - pct));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    // Scarf trail
    if (p.scarf.length > 1) {
      ctx.strokeStyle = this.controlInvertTimer > 0 ? '#EC4899' : '#FB7185';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(p.scarf[0].x, p.scarf[0].y);
      for (let i = 1; i < p.scarf.length; i++) {
        ctx.lineTo(p.scarf[i].x, p.scarf[i].y);
      }
      ctx.stroke();
    }

    if (p.invuln > 0 && Math.floor(this.worldTime * 18) % 2 === 0 && p.dashActive <= 0) {
      ctx.globalAlpha = 0.5;
    }

    const cx = p.x + p.w / 2;
    const by = p.y + p.h;
    ctx.save();
    ctx.translate(cx, by);
    ctx.scale(p.squashX, p.squashY);

    // Body (crisp warm ivory)
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(-p.w / 2, -p.h, p.w, p.h);

    // Headband accent
    ctx.fillStyle = this.controlInvertTimer > 0 ? '#EC4899' : '#FB7185';
    ctx.fillRect(-p.w / 2, -p.h + 8, p.w, 6);

    // Eyes
    ctx.fillStyle = '#0F172A';
    const ex = p.facing * 5;
    ctx.fillRect(ex - 4, -p.h + 17, 4, 6);
    ctx.fillRect(ex + 3, -p.h + 17, 4, 6);

    ctx.restore();
    ctx.globalAlpha = 1;

    // Diegetic HP bar directly above the player character!
    if (this.phase !== 'TITLE') {
      const segGap = 2.5;
      const segW = Math.max(6, Math.min(10, 38 / Math.max(1, p.maxHp)));
      const totalW = p.maxHp * segW + (p.maxHp - 1) * segGap;
      const bx = cx - totalW / 2;
      const byBar = p.y - 14;

      ctx.fillStyle = 'rgba(10, 12, 18, 0.82)';
      ctx.fillRect(bx - 3, byBar - 2.5, totalW + 6, 10);

      for (let i = 0; i < p.maxHp; i++) {
        const alive = i < p.hp;
        const critical = p.hp === 1 && Math.sin(this.worldTime * 14) > 0;
        ctx.fillStyle = alive
          ? critical
            ? '#FCA5A5'
            : '#FB7185'
          : 'rgba(71, 85, 105, 0.45)';
        ctx.fillRect(bx + i * (segW + segGap), byBar, segW, 5);
      }
    }

    // Parry shield ring
    if (p.parryActive > 0) {
      const py = p.y + p.h / 2;
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, py, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(253, 224, 71, 0.16)';
      ctx.beginPath();
      ctx.arc(cx, py, 34, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawBoss(ctx: CanvasRenderingContext2D, b: BossEntity): void {
    // Telegraph laser for Boss dash
    if (b.state === 'aim_dash') {
      const ang = Math.atan2(b.targetY - b.y, b.targetX - b.x);
      ctx.strokeStyle = b.stateTimer < 0.2 ? '#FDE047' : 'rgba(239, 68, 68, 0.8)';
      ctx.lineWidth = 5;
      ctx.setLineDash([16, 10]);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x + Math.cos(ang) * 1400, b.y + Math.sin(ang) * 1400);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Sky Slam drop column telegraph
    if (b.state === 'aim_slam') {
      const flash = Math.sin(this.worldTime * 36) > 0;
      ctx.fillStyle = flash ? 'rgba(249, 115, 22, 0.25)' : 'rgba(239, 68, 68, 0.14)';
      ctx.fillRect(b.targetX - 58, b.y, 116, 920 - b.y);
      ctx.strokeStyle = '#F97316';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(b.targetX, b.y);
      ctx.lineTo(b.targetX, 920);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Phase 3 Gravity Vortex pull visualization
    if (b.state === 'collapse_vortex') {
      ctx.save();
      ctx.translate(b.x, b.y);
      const vortexGrad = ctx.createRadialGradient(0, 0, b.radius, 0, 0, 520);
      vortexGrad.addColorStop(0, 'rgba(239, 68, 68, 0.28)');
      vortexGrad.addColorStop(0.5, 'rgba(159, 18, 57, 0.12)');
      vortexGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = vortexGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 520, 0, Math.PI * 2);
      ctx.fill();

      for (let r = 0; r < 3; r++) {
        const phase = (this.worldTime * 1.6 + r * 0.33) % 1;
        const rad = b.radius + (1 - phase) * 380;
        ctx.strokeStyle = `rgba(251, 113, 133, ${phase * 0.45})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Rotating Laser Cross telegraph & lethal beams (muted gold when parried!)
    if (b.state === 'charge_sweep' || b.state === 'sweep') {
      const active = b.state === 'sweep';
      ctx.save();
      for (let i = 0; i < b.sweepBeams; i++) {
        const ang = b.sweepAngle + (i / b.sweepBeams) * Math.PI * 2;
        const ex = b.x + Math.cos(ang) * 1600;
        const ey = b.y + Math.sin(ang) * 1600;
        const isParried = b.parriedSweepBeams.includes(i);
        if (!active) {
          ctx.strokeStyle = Math.sin(this.worldTime * 32) > 0 ? '#FDE047' : 'rgba(239, 68, 68, 0.72)';
          ctx.lineWidth = 3;
          ctx.setLineDash([14, 10]);
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (isParried) {
          ctx.strokeStyle = 'rgba(253, 224, 71, 0.32)';
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.setLineDash([18, 12]);
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.strokeStyle = '#EF4444';
          ctx.lineWidth = 30;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.strokeStyle = '#FEF2F2';
          ctx.lineWidth = 10;
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(b.x, b.y);

    // Vulnerable break window ring!
    if (b.state === 'exposed') {
      const maxT = b.phase === 3 ? 5.6 : 6.4;
      const pct = Math.max(0, Math.min(1, b.stateTimer / maxT));
      const pulse = 1 + Math.sin(this.worldTime * 14) * 0.08;
      ctx.fillStyle = 'rgba(253, 224, 71, 0.2)';
      ctx.beginPath();
      ctx.arc(0, 0, (b.radius + 42) * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 32, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.font = '700 18px "Russo One", system-ui, sans-serif';
      ctx.fillStyle = '#FEF08A';
      ctx.fillText('УДАРЬ ЯДРО!', 0, -b.radius - 42);
    } else if (this.giftsCollected < this.giftsTotal || !this.isBossChallengeDone()) {
      ctx.strokeStyle = this.isBossChallengeDone() ? '#FBBF24' : '#F43F5E';
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 22, this.worldTime * 2, this.worldTime * 2 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Outer rotating geometric crown
    ctx.save();
    ctx.rotate(b.rot);
    const outerColor =
      b.state === 'exposed'
        ? '#FDE047'
        : b.flashTimer > 0
        ? '#FEF08A'
        : b.phase === 3
        ? '#EF4444'
        : b.phase === 2
        ? '#F59E0B'
        : '#E11D48';
    ctx.strokeStyle = outerColor;
    ctx.lineWidth = 6;
    const sides = b.phase === 3 ? 8 : 6;
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const rr = b.radius + (i % 2 === 0 ? 12 : -4);
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Inner core
    ctx.fillStyle = b.flashTimer > 0 ? '#FFFFFF' : '#1E1B26';
    ctx.beginPath();
    ctx.arc(0, 0, b.radius - 10, 0, Math.PI * 2);
    ctx.fill();

    // Watching eye pupil tracking player
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;
    const lookA = Math.atan2(py - b.y, px - b.x);
    ctx.fillStyle = b.state === 'stagger' ? '#94A3B8' : outerColor;
    ctx.beginPath();
    ctx.ellipse(0, 0, 32, 18 + Math.sin(b.pulsePhase) * 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(Math.cos(lookA) * 10, Math.sin(lookA) * 5, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(Math.cos(lookA) * 10 - 3, Math.sin(lookA) * 5 - 3, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawGear(ctx: CanvasRenderingContext2D, g: GearEntity): void {
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.2)';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(g.rot);
    ctx.fillStyle = '#F59E0B';
    const teeth = 8;
    for (let i = 0; i < teeth; i++) {
      ctx.save();
      ctx.rotate((i / teeth) * Math.PI * 2);
      ctx.fillRect(-3.5, -17, 7, 7);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1E1B16';
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawBackgroundClock(ctx: CanvasRenderingContext2D, c: ClockEntity): void {
    const cx = this.viewW / 2;
    const cy = this.viewH * 0.48;
    const baseR = Math.min(this.viewW, this.viewH) * 0.41;
    const pulseScale = 1 + c.bellPulse * 0.06;
    const isUrgent = !c.unleashed && c.timeLeft <= 3.0;
    const ratio = c.unleashed ? 0 : Math.max(0, Math.min(1, c.timeLeft / CLOCK_MAX_WINDUP));

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pulseScale, pulseScale);

    // Soft radial aura behind the clock dial (pulses crimson on final 3 chimes!)
    const auraColor = c.unleashed || isUrgent ? '239, 68, 68' : '245, 158, 11';
    const auraAlpha = c.unleashed ? 0.14 : isUrgent ? 0.14 + c.bellPulse * 0.24 : 0.06;
    const aura = ctx.createRadialGradient(0, 0, baseR * 0.2, 0, 0, baseR * 1.18);
    aura.addColorStop(0, `rgba(${auraColor}, ${auraAlpha})`);
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 1.18, 0, Math.PI * 2);
    ctx.fill();

    // Expanding bell shock ring during final 3 seconds
    if (c.bellPulse > 0.02) {
      ctx.strokeStyle = `rgba(248, 113, 113, ${c.bellPulse * 0.45})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, baseR * (1 + (1 - c.bellPulse) * 0.28), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Outer engraved dial ring
    ctx.strokeStyle = c.unleashed || isUrgent
      ? `rgba(239, 68, 68, ${0.26 + c.bellPulse * 0.25})`
      : 'rgba(245, 158, 11, 0.16)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, baseR, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle inner decorative ring
    ctx.strokeStyle = c.unleashed || isUrgent ? 'rgba(248, 113, 113, 0.14)' : 'rgba(251, 191, 36, 0.09)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.82, 0, Math.PI * 2);
    ctx.stroke();

    // 60 subtle minute/second ticks & 12 bold hour ticks
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
      const major = i % 5 === 0;
      const rIn = major ? baseR * 0.85 : baseR * 0.92;
      const rOut = baseR * 0.96;
      ctx.strokeStyle = major
        ? c.unleashed || isUrgent
          ? 'rgba(254, 202, 202, 0.28)'
          : 'rgba(253, 224, 71, 0.2)'
        : 'rgba(148, 163, 184, 0.09)';
      ctx.lineWidth = major ? 4 : 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      ctx.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
      ctx.stroke();
    }

    // Thick sweeping countdown arc (timeLeft / 30s)
    if (ratio > 0) {
      ctx.strokeStyle = isUrgent ? `rgba(239, 68, 68, ${0.38 + c.bellPulse * 0.35})` : 'rgba(245, 158, 11, 0.24)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 0.78, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }

    // Giant faint rotating brass hands
    const mainHandAngle = c.unleashed
      ? c.handAngle * 1.4
      : -Math.PI / 2 + Math.PI * 2 * ratio;
    ctx.strokeStyle = c.unleashed || isUrgent ? 'rgba(248, 113, 113, 0.32)' : 'rgba(251, 191, 36, 0.22)';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-Math.cos(mainHandAngle) * baseR * 0.12, -Math.sin(mainHandAngle) * baseR * 0.12);
    ctx.lineTo(Math.cos(mainHandAngle) * baseR * 0.72, Math.sin(mainHandAngle) * baseR * 0.72);
    ctx.stroke();

    // Secondary fast counter-hand
    const secHandAngle = c.handAngle * 0.7 - Math.PI / 2;
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.11)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(secHandAngle) * baseR * 0.48, Math.sin(secHandAngle) * baseR * 0.48);
    ctx.stroke();
    ctx.lineCap = 'butt';

    // Center watermarked numeric timer
    const displayText = c.unleashed ? '!' : String(Math.ceil(c.timeLeft));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(baseR * 0.46)}px "IBM Plex Mono", monospace`;
    ctx.fillStyle = c.unleashed || isUrgent
      ? `rgba(248, 113, 113, ${0.22 + c.bellPulse * 0.32})`
      : 'rgba(251, 191, 36, 0.13)';
    ctx.fillText(displayText, 0, baseR * 0.03);

    // Center pivot cap
    ctx.fillStyle = c.unleashed || isUrgent ? 'rgba(239, 68, 68, 0.35)' : 'rgba(245, 158, 11, 0.25)';
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawClock(ctx: CanvasRenderingContext2D, c: ClockEntity): void {
    ctx.save();
    ctx.translate(c.x, c.y);

    // Motion arrow showing clumsy heading direction
    ctx.save();
    ctx.rotate(c.angle);
    ctx.strokeStyle = c.stunTimer > 0 ? 'rgba(148,163,184,0.4)' : 'rgba(248,113,113,0.5)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(42, 0);
    ctx.lineTo(74, 0);
    ctx.stroke();
    ctx.restore();

    // Heavy brass & crimson body
    ctx.fillStyle = c.stunTimer > 0 ? '#475569' : '#1E1212';
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = c.stunTimer > 0 ? '#94A3B8' : '#F59E0B';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.stroke();

    // Inner alarm rim
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.stroke();

    // Tick marks
    ctx.strokeStyle = '#FEF3C7';
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 26, Math.sin(a) * 26);
      ctx.lineTo(Math.cos(a) * 32, Math.sin(a) * 32);
      ctx.stroke();
    }

    // Spinning hands
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(c.handAngle) * 26, Math.sin(c.handAngle) * 26);
    ctx.stroke();

    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(c.handAngle * 0.25) * 18, Math.sin(c.handAngle * 0.25) * 18);
    ctx.stroke();

    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawEchoes(ctx: CanvasRenderingContext2D): void {
    if (this.echoes.length === 0) return;

    // Subtle fading breadcrumb path behind the player
    if (this.playerTrail.length > 4) {
      ctx.save();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.2)';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      for (let i = 0; i < this.playerTrail.length; i += 2) {
        const s = this.playerTrail[i];
        const sx = s.x + this.player.w / 2;
        const sy = s.y + this.player.h / 2;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    for (const ec of this.echoes) {
      if (!ec.active) continue;
      ctx.save();
      ctx.globalAlpha = 0.82;
      ctx.fillStyle = '#0891B2';
      ctx.fillRect(ec.x, ec.y, this.player.w, this.player.h);
      ctx.strokeStyle = '#67E8F9';
      ctx.lineWidth = 2;
      ctx.strokeRect(ec.x, ec.y, this.player.w, this.player.h);
      // Glowing eyes
      ctx.fillStyle = '#ECFEFF';
      const ex = ec.x + this.player.w / 2 + ec.facing * 5;
      ctx.fillRect(ex - 4, ec.y + 16, 4, 6);
      ctx.fillRect(ex + 3, ec.y + 16, 4, 6);
      ctx.restore();
    }
  }

  private drawBossMechanisms(ctx: CanvasRenderingContext2D, b: BossEntity): void {
    // Subtle energy conduit lines connecting unfinished mechanisms to the Boss shield
    ctx.save();
    for (const lever of this.bossLevers) {
      ctx.strokeStyle = lever.pulled
        ? 'rgba(16, 185, 129, 0.25)'
        : 'rgba(244, 63, 94, 0.42)';
      ctx.lineWidth = lever.pulled ? 2 : 2.5;
      ctx.setLineDash(lever.pulled ? [] : [9, 9]);
      ctx.lineDashOffset = -this.worldTime * 38;
      ctx.beginPath();
      ctx.moveTo(lever.x, lever.y - 30);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    for (const plate of this.bossPlates) {
      ctx.strokeStyle = plate.completed
        ? 'rgba(16, 185, 129, 0.35)'
        : plate.unlocked
        ? 'rgba(251, 191, 36, 0.48)'
        : 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = plate.completed ? 3 : plate.unlocked ? 2.5 : 1.5;
      ctx.setLineDash(plate.completed ? [] : [10, 8]);
      ctx.lineDashOffset = -this.worldTime * 42;
      ctx.beginPath();
      ctx.moveTo(plate.x, plate.y - 10);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();

    // Draw Pressure Plates
    for (const plate of this.bossPlates) {
      ctx.save();
      ctx.translate(plate.x, plate.y);
      const half = plate.w / 2;

      if (plate.unlocked && !plate.completed) {
        const beamAlpha = 0.08 + plate.progress * 0.28 + Math.sin(this.worldTime * 6) * 0.04;
        const grad = ctx.createLinearGradient(0, -170, 0, 0);
        grad.addColorStop(0, 'rgba(251, 191, 36, 0)');
        grad.addColorStop(1, `rgba(251, 191, 36, ${beamAlpha})`);
        ctx.fillStyle = grad;
        ctx.fillRect(-half + 6, -170, plate.w - 12, 170);
      }

      // Base steel slab
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = plate.completed
        ? '#10B981'
        : plate.unlocked
        ? '#FBBF24'
        : '#475569';
      ctx.lineWidth = 2.5;
      ctx.fillRect(-half, -10, plate.w, 12);
      ctx.strokeRect(-half, -10, plate.w, 12);

      // Charge fill bar along the slab
      const fillRatio = plate.completed ? 1 : plate.progress;
      if (fillRatio > 0) {
        ctx.fillStyle = plate.completed ? '#10B981' : '#FDE047';
        ctx.fillRect(-half + 3, -7, (plate.w - 6) * fillRatio, 6);
      }

      // Floating label above plate
      ctx.textAlign = 'center';
      ctx.font = '700 12px "IBM Plex Mono", monospace';
      if (plate.completed) {
        ctx.fillStyle = '#34D399';
        ctx.fillText('АКТИВНА', 0, -22);
      } else if (!plate.unlocked) {
        ctx.fillStyle = '#94A3B8';
        ctx.fillText('ЗАМОК (РЫЧАГИ)', 0, -22);
      } else {
        ctx.fillStyle = '#FDE047';
        ctx.fillText(`${plate.label} ${Math.round(plate.progress * 100)}%`, 0, -22);
      }
      ctx.restore();
    }

    // Draw Physical Levers
    for (const lever of this.bossLevers) {
      ctx.save();
      ctx.translate(lever.x, lever.y);

      if (!lever.pulled) {
        const pulse = 0.2 + Math.sin(this.worldTime * 6 + lever.id) * 0.1;
        ctx.fillStyle = `rgba(244, 63, 94, ${pulse})`;
        ctx.beginPath();
        ctx.arc(0, -26, 28, 0, Math.PI * 2);
        ctx.fill();
      }

      // Lever base bracket
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = lever.pulled ? '#10B981' : '#F43F5E';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-20, 0);
      ctx.lineTo(-14, -14);
      ctx.lineTo(14, -14);
      ctx.lineTo(20, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Rotating arm (-0.65 rad unpulled -> +0.65 rad pulled)
      const angle = -0.65 + lever.anim * 1.3;
      ctx.save();
      ctx.translate(0, -10);
      ctx.rotate(angle);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -34);
      ctx.stroke();
      ctx.fillStyle = lever.pulled ? '#10B981' : '#F43F5E';
      ctx.beginPath();
      ctx.arc(0, -36, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.font = '700 12px "IBM Plex Mono", monospace';
      ctx.fillStyle = lever.pulled ? '#34D399' : '#FDA4AF';
      ctx.fillText(lever.pulled ? 'ВКЛ' : lever.label, 0, -60);
      ctx.restore();
    }
  }

  private drawOffscreenBeacon(ctx: CanvasRenderingContext2D, wx: number, wy: number, color: string, label: string): void {
    const sx = wx - this.camX;
    const sy = wy - this.camY;
    const pad = 42;
    if (sx >= pad && sx <= this.viewW - pad && sy >= pad && sy <= this.viewH - pad) return;

    const cx = this.viewW / 2;
    const cy = this.viewH / 2;
    const ang = Math.atan2(sy - cy, sx - cx);
    const ix = Math.max(pad, Math.min(this.viewW - pad, sx));
    const iy = Math.max(90, Math.min(this.viewH - pad, sy));

    ctx.save();
    ctx.translate(ix, iy);
    ctx.save();
    ctx.rotate(ang);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-10, -11);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, 11);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ECFDF5';
    ctx.font = '700 11px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, 0, 26);
    ctx.restore();
  }

  // --- Utilities ---

  private aabb(ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number): boolean {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  private shuffle<T>(arr: T[]): void {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }

  private emitSnapshot(): void {
    const abilityList = Array.from(this.abilities.entries()).map(([id, lv]) => {
      const def = ABILITIES[id];
      const maxCd =
        id === 'parry'
          ? Math.max(0.75, (def.cooldown ?? 1.5) - (lv - 1) * 0.25)
          : id === 'dash'
          ? Math.max(1.1, (def.cooldown ?? 2.2) - (lv - 1) * 0.38)
          : id === 'flash'
          ? Math.max(3.6, (def.cooldown ?? 6.5) - (lv - 1) * 1.1)
          : id === 'timeslow'
          ? Math.max(5.0, (def.cooldown ?? 8.5) - (lv - 1) * 1.2)
          : 0;
      return {
        id,
        level: lv,
        cooldownLeft: this.abilityCooldowns.get(id) ?? 0,
        maxCooldown: maxCd,
        activeLeft: id === 'timeslow' ? this.timeSlowTimer : id === 'parry' ? this.player.parryActive : 0,
      };
    });

    const enemyList = Array.from(this.enemyTiers.entries()).map(([id, tier]) => {
      let alert = 0;
      if (id === 'stop' && this.stopCheck) alert = 1 - this.stopCheck.timeLeft / this.stopCheck.maxTime;
      if (id === 'jumpcheck' && this.jumpCheck) alert = 1 - this.jumpCheck.timeLeft / this.jumpCheck.maxTime;
      if (id === 'eye' && this.eyePopups.length > 0) alert = 1;
      if (id === 'qte' && this.qtePrompts.length > 0) alert = 1;
      if (id === 'dasher' && this.dashers.some((d) => d.state === 'aim' || d.state === 'dash')) alert = 1;
      if (id === 'laser' && this.lasers.length > 0) alert = 0.85;
      if (id === 'clock' && this.clock && (this.clock.unleashed || this.clock.timeLeft < 5)) alert = 1;
      if (id === 'echo' && this.echoes.some((ec) => ec.active)) alert = 0.7;
      if (id === 'blot' && this.blot) alert = 1;
      return { id, tier, alert };
    });

    const bossSnap: BossHudState | null = this.boss
      ? {
          name: 'АБСОЛЮТ',
          hp: this.boss.hp,
          maxHp: this.boss.maxHp,
          phase: this.boss.phase,
          shielded: this.boss.state !== 'exposed',
          shieldEyes: this.boss.shieldEyes,
          shieldQte: this.boss.shieldQte,
          staggered: this.boss.state === 'stagger' || this.boss.state === 'exposed',
          giftsDone: this.giftsCollected,
          giftsNeeded: this.giftsTotal,
          conditionDone: this.isBossChallengeDone(),
          conditionLabel:
            this.boss.state === 'exposed'
              ? 'УДАРЬ / ПАРИРУЙ ЯДРО!'
              : this.getBossConditionLabel(),
        }
      : null;

    this.onSnapshot({
      phase: this.phase,
      level: this.level,
      maxLevels: MAX_LEVELS,
      levelName: this.blueprint.name,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      giftsCollected: this.giftsCollected,
      giftsTotal: this.giftsTotal,
      exitActive: Boolean(this.exitPos),
      score: this.score,
      parryCount: this.parryCount,
      combo: this.combo,
      elapsedSec: this.elapsedSec,
      enemies: enemyList,
      abilities: abilityList,
      eyePopups: this.eyePopups.map((e) => ({ ...e })),
      qtePrompts: this.qtePrompts.map((q) => ({ ...q })),
      stopCheck: this.stopCheck ? { ...this.stopCheck } : null,
      jumpCheck: this.jumpCheck ? { ...this.jumpCheck } : null,
      clock: this.clock
        ? {
            timeLeft: this.clock.timeLeft,
            maxTime: this.clock.maxTime,
            unleashed: this.clock.unleashed,
            stunned: this.clock.stunTimer > 0,
          }
        : null,
      blot: this.blot
        ? {
            splats: this.blot.splats.map((s) => ({ ...s })),
            ragX: this.blot.ragX,
            ragY: this.blot.ragY,
            elapsed: this.blot.elapsed,
          }
        : null,
      boss: bossSnap,
      bannerText: this.bannerText,
      bannerTone: this.bannerTone,
      draftEnemies: [...this.draftEnemies],
      draftEnemyPicks: this.draftEnemyPicks,
      draftAbilities: [...this.draftAbilities],
      draftModifiers: [...this.draftModifiers],
      activeModifiers: Array.from(this.activeModifiers.entries()).map(([id, count]) => ({ id, count })),
      abilityDraftsUsed: this.abilityDraftsUsed,
      bestLevel: this.save.bestLevel,
      bestScore: this.save.bestScore,
      bestTimeSec: this.save.bestTimeSec,
      deaths: this.deaths,
      lastDamageBy: this.lastDamageBy,
      muted: this.sound.isMuted(),
      controlInverted: this.controlInvertTimer > 0,
      gamepadConnected: this.gamepadConnected,
      playerUnderGiftsHud: (() => {
        if (this.phase !== 'PLAYING' || this.boss) return false;
        const pCenterX = this.player.x + this.player.w / 2 - this.camX;
        const pTopY = this.player.y - this.camY;
        const pBottomY = this.player.y + this.player.h - this.camY;
        const panelHalfW = 195;
        const panelTopY = this.viewH - 96;
        const panelBottomY = this.viewH - 2;
        return (
          Math.abs(pCenterX - this.viewW / 2) < panelHalfW &&
          pBottomY > panelTopY &&
          pTopY < panelBottomY
        );
      })(),
      lastLevelPerfect: this.lastLevelPerfect,
      isTrainingBoss: this.isTrainingBoss,
    });
  }
}
