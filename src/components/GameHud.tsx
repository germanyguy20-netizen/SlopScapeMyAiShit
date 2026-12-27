import { useEffect, useState } from 'react';
import { Pause, Volume2, VolumeX } from 'lucide-react';
import { ABILITIES, ENEMIES, MODIFIERS } from '../game/catalog';
import { AbilityId, HudSnapshot } from '../game/types';
import { AbilityGlyph, EnemyGlyph } from './EnemyIcon';

interface GameHudProps {
  snap: HudSnapshot;
  onClickEye: (id: number) => void;
  onClickQte: (id: number) => void;
  onWipeBlot: (xPct: number, yPct: number) => void;
  onTriggerAbility: (id: AbilityId) => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function GameHud({
  snap,
  onClickEye,
  onClickQte,
  onWipeBlot,
  onTriggerAbility,
  onTogglePause,
  onToggleMute,
}: GameHudProps) {
  const stopUrgent = snap.stopCheck !== null;
  const jumpUrgent = snap.jumpCheck !== null;
  const [holdingRag, setHoldingRag] = useState(false);

  useEffect(() => {
    if (!snap.blot && holdingRag) {
      setHoldingRag(false);
    }
  }, [snap.blot, holdingRag]);

  useEffect(() => {
    if (!holdingRag || !snap.blot) return;
    const onMove = (e: PointerEvent) => {
      const xPct = Math.max(4, Math.min(96, (e.clientX / window.innerWidth) * 100));
      const yPct = Math.max(4, Math.min(96, (e.clientY / window.innerHeight) * 100));
      onWipeBlot(xPct, yPct);
    };
    const onUp = () => {
      // Let pointer release keep rag attached or drop smoothly? Holding-release keeps wiping fast on mouse/touch!
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [holdingRag, snap.blot, onWipeBlot]);

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {/* Screen-edge timing signals: STOP (amber/red) & JUMP (violet) */}
      {stopUrgent && snap.stopCheck && (
        <div
          className={`absolute inset-0 transition-opacity duration-100 ${
            snap.stopCheck.activeWindow
              ? 'ring-[14px] ring-inset ring-red-500/80'
              : 'ring-[10px] ring-inset ring-amber-400/70'
          }`}
        />
      )}
      {jumpUrgent && snap.jumpCheck && (
        <div
          className={`absolute inset-0 transition-opacity duration-100 ${
            snap.jumpCheck.activeWindow
              ? 'ring-[14px] ring-inset ring-purple-400/85'
              : 'ring-[10px] ring-inset ring-purple-500/65'
          }`}
        />
      )}

      {/* Top HUD Bar */}
      <div className="flex items-start justify-between gap-4 px-4 pt-3.5 md:px-6">
        {/* Left: HP, Level & Gifts */}
        <div className="flex items-center gap-4 bg-[#101319]/82 backdrop-blur-sm border border-slate-700/60 rounded-lg px-4 py-2.5">
          {/* HP */}
          <div className="flex items-center gap-1.5" aria-label={`Здоровье ${snap.hp} из ${snap.maxHp}`}>
            {Array.from({ length: snap.maxHp }).map((_, i) => (
              <span
                key={i}
                className={`block w-3.5 h-5 rounded-[2px] transition-all ${
                  i < snap.hp ? 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.45)]' : 'bg-slate-700/60'
                }`}
              />
            ))}
          </div>

          <span className="h-5 w-px bg-slate-700/80" aria-hidden="true" />

          {/* Level */}
          <div className="text-sm font-mono-num text-slate-200 whitespace-nowrap">
            Ур. <strong className="text-white">{snap.level}</strong>/{snap.maxLevels}
          </div>

          {snap.controlInverted && (
            <>
              <span className="h-5 w-px bg-slate-700/80" aria-hidden="true" />
              <div className="text-xs font-mono-num font-bold text-pink-400 whitespace-nowrap">
                ИНВЕРСИЯ A/D
              </div>
            </>
          )}
        </div>

        {/* Center Boss HP Bar */}
        {snap.boss && (
          <div className="flex-1 max-w-md bg-[#120F16]/88 backdrop-blur-sm border border-rose-500/45 rounded-lg px-4 py-2">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-display tracking-wider text-rose-100">
                {snap.boss.name} · Фаза {snap.boss.phase}/3
                {snap.isTrainingBoss && (
                  <span className="ml-2 text-[10px] font-mono-num text-amber-300 align-middle">
                    ТРЕНИРОВКА
                  </span>
                )}
              </span>
              <span className="font-mono-num text-rose-300">
                {snap.boss.phase === 3
                  ? 'КОЛЛАПС'
                  : snap.boss.phase === 2
                  ? 'ШКВАЛ'
                  : 'ПЕРЕГРУЗ'}
              </span>
            </div>
            <div className="h-3 w-full bg-slate-800/90 rounded-[2px] overflow-hidden flex gap-0.5 p-0.5">
              {Array.from({ length: snap.boss.maxHp }).map((_, i) => (
                <div
                  key={i}
                  className={`flex-1 h-full rounded-[1px] transition-all ${
                    i < snap.boss!.hp
                      ? snap.boss!.phase === 3
                        ? 'bg-red-500'
                        : snap.boss!.phase === 2
                        ? 'bg-amber-400'
                        : 'bg-rose-500'
                      : 'bg-slate-900'
                  }`}
                />
              ))}
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-3 text-[11px] font-mono-num">
              <span
                className={
                  snap.boss.giftsDone >= snap.boss.giftsNeeded
                    ? 'text-emerald-400 font-semibold'
                    : 'text-amber-300'
                }
              >
                Подарки: {snap.boss.giftsDone}/{snap.boss.giftsNeeded}
              </span>
              <span
                className={
                  snap.boss.conditionDone
                    ? 'text-emerald-400 font-semibold'
                    : 'text-rose-300'
                }
              >
                {snap.boss.conditionLabel}
              </span>
            </div>
          </div>
        )}

        {/* Right: Active Enemies Watch Rail + Score + Buttons */}
        <div className="flex items-center gap-2.5">
          {!snap.boss && snap.enemies.length > 0 && (
            <div
              className="hidden sm:flex items-center gap-1.5 bg-[#101319]/82 backdrop-blur-sm border border-slate-700/60 rounded-lg px-2.5 py-1.5"
              title="Активные враги на уровне"
            >
              {snap.enemies.map((e) => {
                const def = ENEMIES[e.id];
                const hot = e.alert > 0.2;
                return (
                  <div
                    key={e.id}
                    className={`relative flex items-center justify-center w-8 h-8 rounded border transition-all ${
                      hot ? 'scale-110 border-white/80 bg-slate-800' : 'border-slate-700/60 bg-slate-900/70'
                    }`}
                    title={`${def.name}: ${def.shortRule}`}
                  >
                    <EnemyGlyph id={e.id} className="w-4 h-4" color={def.color} />
                    {e.tier > 1 && (
                      <span className="absolute -bottom-1 -right-1 text-[9px] font-mono-num font-bold leading-none bg-slate-950 text-amber-300 px-0.5 rounded">
                        {e.tier}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="hidden md:flex items-center gap-2 text-xs font-mono-num text-slate-300 bg-[#101319]/82 backdrop-blur-sm border border-slate-700/60 rounded-lg px-3 py-2.5 whitespace-nowrap">
            <span>{snap.score}</span>
            <span className="text-slate-600">·</span>
            <span>{formatTime(snap.elapsedSec)}</span>
          </div>

          <button
            onClick={onToggleMute}
            className="pointer-events-auto h-10 w-10 flex items-center justify-center rounded-lg border border-slate-700/70 bg-[#101319]/82 text-slate-300 hover:text-white cursor-pointer transition-colors"
            aria-label={snap.muted ? 'Включить звук' : 'Выключить звук'}
          >
            {snap.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            onClick={onTogglePause}
            className="pointer-events-auto h-10 w-10 flex items-center justify-center rounded-lg border border-slate-700/70 bg-[#101319]/82 text-slate-300 hover:text-white cursor-pointer transition-colors"
            aria-label="Пауза"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Active Escalation Modifiers (quiet inline readout) */}
      {snap.activeModifiers.length > 0 && (
        <div className="px-4 md:px-6 mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono-num">
          {snap.activeModifiers.map((m) => {
            const def = MODIFIERS[m.id];
            return (
              <span key={m.id} style={{ color: def.color }} className="whitespace-nowrap opacity-90">
                {def.name}{m.count > 1 ? ` ×${m.count}` : ''}
              </span>
            );
          })}
        </div>
      )}

      {/* Transient Event Banner */}
      {snap.bannerText && (
        <div className="mt-4 flex justify-center px-4">
          <div
            className={`animate-pop-in px-5 py-2 rounded-lg text-sm font-semibold border backdrop-blur-sm ${
              snap.bannerTone === 'emerald'
                ? 'bg-emerald-950/88 border-emerald-400/70 text-emerald-100'
                : snap.bannerTone === 'crimson'
                ? 'bg-rose-950/90 border-rose-400/70 text-rose-100'
                : snap.bannerTone === 'gold'
                ? 'bg-amber-950/90 border-amber-300/80 text-amber-100'
                : 'bg-slate-900/88 border-amber-400/60 text-amber-100'
            }`}
          >
            {snap.bannerText}
          </div>
        </div>
      )}

      {/* STOP Check Center Cue */}
      {snap.stopCheck && (
        <div className="absolute top-[20%] left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
          <div
            className={`font-display text-4xl sm:text-5xl tracking-wider px-6 py-2 rounded-xl border-2 shadow-xl ${
              snap.stopCheck.activeWindow
                ? 'bg-red-950/92 border-red-400 text-red-200 scale-105'
                : 'bg-amber-950/90 border-amber-400 text-amber-200'
            }`}
          >
            СТОП
          </div>
          <div className="w-44 h-2 bg-slate-950/80 rounded-full overflow-hidden border border-amber-500/40">
            <div
              className={`h-full ${snap.stopCheck.activeWindow ? 'bg-red-500' : 'bg-amber-400'}`}
              style={{
                width: `${Math.max(0, (snap.stopCheck.timeLeft / snap.stopCheck.maxTime) * 100)}%`,
              }}
            />
          </div>
          <div className="text-xs font-semibold text-amber-200/95 bg-slate-950/70 px-2.5 py-0.5 rounded">
            Замри на месте!
          </div>
        </div>
      )}

      {/* JUMP Check Center Cue */}
      {snap.jumpCheck && (
        <div className="absolute top-[20%] left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
          <div
            className={`font-display text-4xl sm:text-5xl tracking-wider px-6 py-2 rounded-xl border-2 shadow-xl ${
              snap.jumpCheck.activeWindow
                ? 'bg-purple-950/95 border-fuchsia-300 text-fuchsia-100 scale-105'
                : 'bg-purple-950/90 border-purple-400 text-purple-100'
            }`}
          >
            ПРЫГАЙ
          </div>
          <div className="w-44 h-2 bg-slate-950/80 rounded-full overflow-hidden border border-purple-400/50">
            <div
              className="h-full bg-purple-400"
              style={{
                width: `${Math.max(0, (snap.jumpCheck.timeLeft / snap.jumpCheck.maxTime) * 100)}%`,
              }}
            />
          </div>
          <div className="text-xs font-semibold text-purple-200 bg-slate-950/70 px-2.5 py-0.5 rounded">
            Оторвись от пола!
          </div>
        </div>
      )}

      {/* Clickable Eye Popups (Око) */}
      {snap.eyePopups.map((eye) => {
        const pct = Math.max(0, eye.timeLeft / eye.maxTime);
        return (
          <button
            key={eye.id}
            onMouseDown={(e) => {
              e.stopPropagation();
              onClickEye(eye.id);
            }}
            style={{
              left: `${eye.xPct}%`,
              top: `${eye.yPct}%`,
            }}
            className="pointer-events-auto animate-pop-in absolute -translate-x-1/2 -translate-y-1/2 w-24 h-24 rounded-full bg-[#1C0A12]/92 border-2 border-rose-500 shadow-[0_0_28px_rgba(244,63,94,0.45)] flex flex-col items-center justify-center gap-1 cursor-pointer hover:scale-105 active:scale-95 transition-transform"
            aria-label="Закрыть глаз"
          >
            {/* Danger timer ring */}
            <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="45"
                fill="none"
                stroke={pct < 0.35 ? '#EF4444' : '#FB7185'}
                strokeWidth="5"
                strokeDasharray={`${pct * 283} 283`}
              />
            </svg>
            <EnemyGlyph id="eye" className="w-10 h-10" color="#FB7185" />
            <span className="text-[10px] font-mono-num font-bold text-rose-100">
              {eye.isBoss ? 'ЩИТ' : snap.gamepadConnected ? '↑ / R3' : 'КЛИК!'}
            </span>
          </button>
        );
      })}

      {/* QTE Key Prompts (Надзор) */}
      {snap.qtePrompts.map((q) => {
        const pct = Math.max(0, q.timeLeft / q.maxTime);
        return (
          <button
            key={q.id}
            onMouseDown={(e) => {
              e.stopPropagation();
              onClickQte(q.id);
            }}
            style={{
              left: `${q.xPct}%`,
              top: `${q.yPct}%`,
            }}
            className={`pointer-events-auto animate-pop-in absolute -translate-x-1/2 -translate-y-1/2 w-20 h-22 rounded-xl bg-[#1A1208]/95 border-2 border-orange-400 shadow-[0_0_24px_rgba(251,146,60,0.45)] flex flex-col items-center justify-center gap-1 cursor-pointer hover:scale-105 active:scale-95 ${
              q.shake ? 'animate-shake-micro' : ''
            }`}
          >
            <span className="text-[9px] font-mono-num text-orange-300 leading-none">
              {q.isBoss ? 'ЩИТ' : 'НАЖМИ'}
            </span>
            <span className="font-display text-3xl text-orange-100 leading-none">{q.key}</span>
            <div className="w-12 h-1.5 bg-slate-800 rounded-full overflow-hidden mt-1">
              <div
                className="h-full bg-orange-400"
                style={{ width: `${pct * 100}%` }}
              />
            </div>
          </button>
        );
      })}

      {/* Blot Mud Splats & Interactive Rag (Клякса) */}
      {snap.blot && (
        <>
          {snap.blot.splats.map((s) => {
            const remain = Math.max(0, 1 - s.cleaned);
            return (
              <div
                key={s.id}
                style={{
                  left: `${s.xPct}%`,
                  top: `${s.yPct}%`,
                  width: `${s.size}px`,
                  height: `${s.size}px`,
                  opacity: Math.min(0.95, 0.25 + remain * 0.72),
                  transform: `translate(-50%, -50%) rotate(${s.rot}deg) scale(${0.55 + remain * 0.45})`,
                }}
                className="pointer-events-none absolute z-20 transition-[opacity,transform] duration-75"
              >
                <svg viewBox="0 0 120 120" className="w-full h-full drop-shadow-2xl">
                  <path
                    d="M60 12c16 0 21 15 35 17 15 2 20 16 13 29-6 11-1 20 2 29 4 12-7 25-21 22-12-3-19 6-30 6s-18-9-31-7c-13 2-22-12-17-24 4-10-2-17-4-27-3-17 10-30 25-31 12-1 13-14 28-14z"
                    fill="#3F2E1A"
                  />
                  <path
                    d="M57 22c11 0 15 10 25 12 10 1 14 11 9 20-4 7-1 13 1 19 3 8-5 17-14 15-8-2-13 4-20 4s-12-6-21-5c-9 1-15-8-11-16 2-7-2-11-3-18-2-11 7-20 17-21 8-1 9-10 17-10z"
                    fill="#2B1F11"
                  />
                  <ellipse cx="42" cy="40" rx="10" ry="6" fill="#65A30D" fillOpacity="0.45" />
                  <circle cx="78" cy="70" r="6" fill="#84CC16" fillOpacity="0.35" />
                </svg>
              </div>
            );
          })}

          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              setHoldingRag((prev) => !prev);
            }}
            style={{
              left: `${snap.blot.ragX}%`,
              top: `${snap.blot.ragY}%`,
            }}
            className={`pointer-events-auto z-30 absolute -translate-x-1/2 -translate-y-1/2 px-3 py-2 rounded-xl border-2 shadow-xl flex flex-col items-center gap-0.5 cursor-grab active:cursor-grabbing transition-transform ${
              holdingRag
                ? 'bg-sky-100/95 border-sky-400 scale-110 pointer-events-none'
                : 'bg-sky-200/95 border-white text-slate-900 hover:scale-105 animate-pop-in'
            }`}
            aria-label="Взять тряпку"
          >
            <svg viewBox="0 0 40 28" className="w-10 h-7">
              <rect x="2" y="3" width="36" height="22" rx="6" fill="#38BDF8" stroke="#0284C7" strokeWidth="2" />
              <path d="M8 10h24M8 16h18" stroke="#E0F2FE" strokeWidth="2.5" strokeLinecap="round" />
              <circle cx="30" cy="18" r="2.2" fill="#BAE6FD" />
            </svg>
            <span className="text-[10px] font-mono-num font-bold text-slate-900 leading-none">
              {holdingRag ? 'ПРОТИРАЙ!' : 'ТРЯПКА'}
            </span>
          </button>
        </>
      )}

      {/* Bottom Abilities Strip */}
      <div className="absolute bottom-3.5 left-4 md:left-6 flex items-end gap-2">
        {snap.abilities.map((ab) => {
          const def = ABILITIES[ab.id];
          const ready = ab.cooldownLeft <= 0;
          const pct = ab.maxCooldown > 0 ? Math.max(0, 1 - ab.cooldownLeft / ab.maxCooldown) : 1;
          return (
            <button
              key={ab.id}
              onClick={() => def.kind === 'active' && onTriggerAbility(ab.id)}
              disabled={def.kind === 'passive'}
              className={`pointer-events-auto relative overflow-hidden flex items-center gap-2 px-3 py-2 rounded-lg border backdrop-blur-sm transition-all ${
                def.kind === 'active' ? 'cursor-pointer hover:border-slate-400' : 'cursor-default'
              } ${
                ab.activeLeft > 0
                  ? 'bg-slate-800/95 border-amber-300 text-white'
                  : ready
                  ? 'bg-[#101319]/85 border-slate-600/80 text-slate-100'
                  : 'bg-[#101319]/75 border-slate-800 text-slate-500'
              }`}
              title={`${def.name}: ${def.shortDesc}`}
            >
              {def.kind === 'active' && !ready && (
                <div
                  className="absolute inset-0 bg-slate-700/35 origin-left"
                  style={{ transform: `scaleX(${pct})` }}
                />
              )}
              <AbilityGlyph id={ab.id} className="w-4 h-4 relative z-10" color={ready ? def.color : '#64748B'} />
              <div className="relative z-10 flex flex-col items-start leading-tight">
                <span className="text-xs font-semibold whitespace-nowrap">
                  {def.name}{ab.level > 1 ? ` ${ab.level}` : ''}
                </span>
                <span className="text-[10px] font-mono-num text-slate-400">
                  {def.kind === 'active'
                    ? ready
                      ? def.keyHint
                      : `${ab.cooldownLeft.toFixed(1)}с`
                    : 'Пассивка'}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Clock Timer Widget (Часы) */}
      {snap.clock && !snap.boss && (
        <div
          className={`absolute top-[74px] left-4 md:left-6 flex items-center gap-2.5 px-3.5 py-2 rounded-lg border backdrop-blur-sm ${
            snap.clock.unleashed
              ? 'bg-red-950/90 border-red-400/80 text-red-100'
              : snap.clock.timeLeft <= 3
              ? 'bg-red-950/88 border-red-400/85 text-red-100 animate-pulse'
              : snap.clock.timeLeft <= 5
              ? 'bg-amber-950/90 border-amber-400/80 text-amber-100'
              : 'bg-[#121114]/84 border-amber-600/50 text-amber-200'
          }`}
        >
          <EnemyGlyph
            id="clock"
            className="w-5 h-5"
            color={snap.clock.unleashed || snap.clock.timeLeft <= 3 ? '#F87171' : '#F59E0B'}
          />
          <div className="flex flex-col leading-none">
            <span className="font-mono-num text-sm font-bold">
              {snap.clock.unleashed
                ? snap.clock.stunned
                  ? 'ОГЛУШЕНА'
                  : 'ВЫРВАЛАСЬ!'
                : `${Math.max(0, snap.clock.timeLeft).toFixed(1)} / 30с`}
            </span>
            <span className="text-[10px] text-amber-200/75 mt-0.5">
              {snap.clock.unleashed ? 'Возьми шестерёнку!' : 'Собирай шестерёнки'}
            </span>
          </div>
        </div>
      )}

      {/* Large Legible Gifts Counter in Lower Area (above very bottom edge) */}
      {!snap.boss && (
        <div
          className={`absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center transition-opacity duration-150 ${
            snap.playerUnderGiftsHud ? 'opacity-20' : 'opacity-100'
          }`}
        >
          <div
            className={`px-6 py-2 rounded-xl border backdrop-blur-sm shadow-lg ${
              snap.exitActive
                ? 'bg-emerald-950/88 border-emerald-400/80 text-emerald-200'
                : 'bg-[#101319]/82 border-amber-400/50 text-amber-200'
            }`}
          >
            <span className="font-display text-2xl sm:text-3xl tracking-wide tabular-nums whitespace-nowrap">
              {snap.exitActive
                ? 'ВЫХОД ОТКРЫТ'
                : `ПОДАРКИ: ${snap.giftsCollected} / ${snap.giftsTotal}`}
            </span>
          </div>
        </div>
      )}

      {/* Bottom Right Combo counter (when >= 2) */}
      {snap.combo >= 2 && (
        <div className="absolute bottom-4 right-5 text-right">
          <div className="font-display text-2xl text-amber-300 leading-none">
            ×{snap.combo}
          </div>
          <div className="text-[11px] font-mono-num text-amber-200/80">СЕРИЯ</div>
        </div>
      )}
    </div>
  );
}
