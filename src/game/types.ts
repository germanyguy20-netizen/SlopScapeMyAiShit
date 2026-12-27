export type GamePhase =
  | 'TITLE'
  | 'PLAYING'
  | 'PAUSED'
  | 'DRAFT'
  | 'GAME_OVER'
  | 'VICTORY';

export type EnemyId =
  | 'dasher'
  | 'stop'
  | 'eye'
  | 'ghost'
  | 'qte'
  | 'laser'
  | 'mine'
  | 'spike'
  | 'jumpcheck'
  | 'decoy'
  | 'clock'
  | 'echo'
  | 'blot';

export type AbilityId =
  | 'parry'
  | 'dash'
  | 'flash'
  | 'timeslow'
  | 'multijump'
  | 'vitality'
  | 'magnet';

export type ModifierId =
  | 'haste'
  | 'fragile'
  | 'darkness'
  | 'slippery'
  | 'more_gifts'
  | 'double_trouble';

export interface ModifierDefinition {
  id: ModifierId;
  name: string;
  description: string;
  effectHint: string;
  color: string;
}

export interface EnemyDefinition {
  id: EnemyId;
  name: string;
  shortRule: string;
  description: string;
  color: string;
  accentBg: string;
  channel: 'Движение' | 'Тайминг' | 'Экран';
  parryable: boolean;
}

export interface AbilityDefinition {
  id: AbilityId;
  name: string;
  keyHint: string;
  kind: 'active' | 'passive';
  shortDesc: string;
  upgradeDesc: string;
  color: string;
  cooldown?: number;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface Platform {
  x: number;
  y: number;
  w: number;
  h: number;
  oneWay?: boolean;
  moving?: {
    axis: 'x' | 'y';
    range: number;
    speed: number;
    phase: number;
    baseX: number;
    baseY: number;
  };
}

export interface JumpPad {
  x: number;
  y: number;
  w: number;
  power: number;
}

export interface LevelBlueprint {
  id: number;
  name: string;
  width: number;
  height: number;
  spawn: Vec2;
  platforms: Array<{
    x: number;
    y: number;
    w: number;
    h: number;
    oneWay?: boolean;
    moving?: { axis: 'x' | 'y'; range: number; speed: number; phase: number };
  }>;
  jumpPads: JumpPad[];
  giftAnchors: Vec2[];
  exitAnchors: Vec2[];
}

export interface ActiveEyePopup {
  id: number;
  xPct: number;
  yPct: number;
  timeLeft: number;
  maxTime: number;
  isBoss?: boolean;
}

export interface ActiveQtePrompt {
  id: number;
  key: string;
  xPct: number;
  yPct: number;
  timeLeft: number;
  maxTime: number;
  shake?: boolean;
  isBoss?: boolean;
}

export interface ScreenCheckCue {
  kind: 'stop' | 'jump';
  timeLeft: number;
  maxTime: number;
  activeWindow: boolean;
  satisfied: boolean;
  isBoss?: boolean;
}

export interface AbilitySlotState {
  id: AbilityId;
  level: number;
  cooldownLeft: number;
  maxCooldown: number;
  activeLeft: number;
}

export interface EnemyHudState {
  id: EnemyId;
  tier: number;
  alert: number; // 0..1 intensity when telegraphing
}

export interface BossHudState {
  name: string;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  shielded: boolean;
  shieldEyes: number;
  shieldQte: number;
  staggered: boolean;
  giftsDone: number;
  giftsNeeded: number;
  conditionLabel: string;
  conditionDone: boolean;
}

export interface ClockHudState {
  timeLeft: number;
  maxTime: number;
  unleashed: boolean;
  stunned: boolean;
}

export interface BlotSplatter {
  id: number;
  xPct: number;
  yPct: number;
  size: number;
  rot: number;
  cleaned: number; // 0..1
}

export interface BlotHudState {
  splats: BlotSplatter[];
  ragX: number; // percent 0..100
  ragY: number; // percent 0..100
  elapsed: number; // 0..5s progression
}

export interface HudSnapshot {
  phase: GamePhase;
  level: number;
  maxLevels: number;
  levelName: string;
  hp: number;
  maxHp: number;
  giftsCollected: number;
  giftsTotal: number;
  exitActive: boolean;
  score: number;
  parryCount: number;
  combo: number;
  elapsedSec: number;
  enemies: EnemyHudState[];
  abilities: AbilitySlotState[];
  eyePopups: ActiveEyePopup[];
  qtePrompts: ActiveQtePrompt[];
  stopCheck: ScreenCheckCue | null;
  jumpCheck: ScreenCheckCue | null;
  clock: ClockHudState | null;
  blot: BlotHudState | null;
  boss: BossHudState | null;
  bannerText: string | null;
  bannerTone: 'neutral' | 'emerald' | 'amber' | 'crimson' | 'gold';
  draftEnemies: EnemyId[];
  draftEnemyPicks: number;
  draftAbilities: AbilityId[];
  draftModifiers: ModifierId[];
  activeModifiers: Array<{ id: ModifierId; count: number }>;
  abilityDraftsUsed: number;
  bestLevel: number;
  bestScore: number;
  bestTimeSec: number | null;
  deaths: number;
  lastDamageBy: string | null;
  muted: boolean;
  controlInverted: boolean;
  gamepadConnected: boolean;
  playerUnderGiftsHud: boolean;
  lastLevelPerfect: boolean;
  isTrainingBoss: boolean;
}

export interface SaveRecord {
  bestLevel: number;
  bestScore: number;
  bestTimeSec: number | null;
  victories: number;
}
