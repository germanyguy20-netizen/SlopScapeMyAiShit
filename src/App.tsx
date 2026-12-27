/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { DraftScreen } from './components/DraftScreen';
import { GameHud } from './components/GameHud';
import { TitleScreen } from './components/TitleScreen';
import { GameEngine } from './game/engine';
import { AbilityId, EnemyId, HudSnapshot } from './game/types';

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [snap, setSnap] = useState<HudSnapshot | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new GameEngine(canvas, (nextSnap) => {
      setSnap(nextSnap);
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const currentEnemyTiers = useMemo(() => {
    const map = new Map<EnemyId, number>();
    if (snap) {
      for (const e of snap.enemies) map.set(e.id, e.tier);
    }
    return map;
  }, [snap]);

  const currentAbilityLevels = useMemo(() => {
    const map = new Map<AbilityId, number>();
    if (snap) {
      for (const a of snap.abilities) map.set(a.id, a.level);
    }
    return map;
  }, [snap]);

  const handleStart = () => {
    engineRef.current?.startNewRun();
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#101217]">
      {/* Main full-viewport game canvas */}
      <canvas
        ref={canvasRef}
        className="block w-full h-full cursor-crosshair"
        aria-label="Игровое поле SlopScape"
      />

      {/* Title Screen */}
      {snap?.phase === 'TITLE' && (
        <TitleScreen
          onStart={handleStart}
          bestLevel={snap.bestLevel}
          bestScore={snap.bestScore}
          bestTimeSec={snap.bestTimeSec}
          muted={snap.muted}
          gamepadConnected={snap.gamepadConnected}
          onToggleMute={() => engineRef.current?.toggleMute()}
        />
      )}

      {/* Active Gameplay HUD */}
      {snap?.phase === 'PLAYING' && (
        <GameHud
          snap={snap}
          onClickEye={(id) => engineRef.current?.clickEye(id)}
          onClickQte={(id) => engineRef.current?.clickQte(id)}
          onWipeBlot={(xPct, yPct) => engineRef.current?.wipeBlot(xPct, yPct)}
          onTriggerAbility={(id) => engineRef.current?.triggerAbilityButton(id)}
          onTogglePause={() => engineRef.current?.togglePause()}
          onToggleMute={() => engineRef.current?.toggleMute()}
        />
      )}

      {/* Pause Overlay */}
      {snap?.phase === 'PAUSED' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0C0E13]/80 backdrop-blur-sm p-6">
          <div className="w-full max-w-sm bg-slate-900/95 border border-slate-700/80 rounded-xl p-7 text-center space-y-5">
            <h2 className="font-display text-3xl text-white">Пауза</h2>
            <p className="text-xs font-mono-num text-slate-400">
              Уровень {snap.level} · {snap.score} очк. · {formatTime(snap.elapsedSec)}
            </p>
            <div className="flex flex-col gap-2.5">
              <button
                onClick={() => engineRef.current?.togglePause()}
                className="w-full py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold transition-colors cursor-pointer"
              >
                Продолжить
              </button>
              <button
                onClick={() =>
                  snap.isTrainingBoss ? engineRef.current?.startBossTraining() : handleStart()
                }
                className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium transition-colors cursor-pointer"
              >
                {snap.isTrainingBoss ? 'Повторить босса' : 'Начать заново'}
              </button>
              <button
                onClick={() => engineRef.current?.returnToTitle()}
                className="w-full py-2.5 rounded-lg text-slate-400 hover:text-white text-sm transition-colors cursor-pointer"
              >
                В меню
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Draft Screen between Levels */}
      {snap?.phase === 'DRAFT' && (
        <DraftScreen
          clearedLevel={snap.level}
          nextLevel={snap.level + 1}
          draftEnemies={snap.draftEnemies}
          draftEnemyPicks={snap.draftEnemyPicks}
          draftAbilities={snap.draftAbilities}
          draftModifiers={snap.draftModifiers}
          abilityDraftsUsed={snap.abilityDraftsUsed}
          perfectClear={snap.lastLevelPerfect}
          currentEnemyTiers={currentEnemyTiers}
          currentAbilityLevels={currentAbilityLevels}
          onConfirm={(enemies, ability, modifier) =>
            engineRef.current?.confirmDraft(enemies, ability, modifier)
          }
        />
      )}

      {/* Game Over Overlay */}
      {snap?.phase === 'GAME_OVER' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#120A0D]/85 backdrop-blur-sm p-6">
          <div className="w-full max-w-md bg-slate-900/95 border border-rose-500/40 rounded-xl p-8 text-center space-y-6">
            <div className="space-y-1.5">
              <p className="text-xs font-mono-num text-rose-400">
                {snap.isTrainingBoss
                  ? `Тренировка босса · ${snap.lastDamageBy ? `Причина: ${snap.lastDamageBy}` : 'Здоровье закончилось'}`
                  : snap.lastDamageBy
                  ? `Причина: ${snap.lastDamageBy}`
                  : 'Здоровье закончилось'}
              </p>
              <h2 className="font-display text-4xl text-white">ПЕРЕГРУЖЕН</h2>
            </div>

            <div className="grid grid-cols-3 gap-3 border-y border-slate-800 py-4 text-center">
              <div>
                <div className="font-mono-num text-xl font-bold text-white">{snap.level}/{snap.maxLevels}</div>
                <div className="text-[11px] text-slate-400">Уровень</div>
              </div>
              <div>
                <div className="font-mono-num text-xl font-bold text-amber-300">{snap.score}</div>
                <div className="text-[11px] text-slate-400">Очки</div>
              </div>
              <div>
                <div className="font-mono-num text-xl font-bold text-yellow-300">{snap.parryCount}</div>
                <div className="text-[11px] text-slate-400">Парирований</div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                onClick={() =>
                  snap.isTrainingBoss ? engineRef.current?.startBossTraining() : handleStart()
                }
                className="w-full py-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-base tracking-wide transition-colors cursor-pointer"
              >
                {snap.isTrainingBoss ? 'Повторить босса' : 'Играть снова'}
              </button>
              <button
                onClick={() => engineRef.current?.returnToTitle()}
                className="w-full py-2 text-sm text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                В меню
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory Overlay */}
      {snap?.phase === 'VICTORY' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0C1210]/86 backdrop-blur-sm p-6">
          <div className="w-full max-w-md bg-slate-900/95 border border-emerald-400/50 rounded-xl p-8 text-center space-y-6">
            <div className="space-y-1.5">
              {snap.lastLevelPerfect && (
                <div className="font-display text-xl tracking-wider text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.4)]">
                  ИДЕАЛЬНО
                </div>
              )}
              <p className="text-xs font-mono-num text-emerald-400">
                {snap.isTrainingBoss
                  ? 'Тренировка босса пройдена · Абсолют повержен'
                  : 'Абсолют повержен · Все 10 уровней пройдены'}
              </p>
              <h2 className="font-display text-4xl text-white">ПОБЕДА</h2>
            </div>

            <div className="grid grid-cols-3 gap-3 border-y border-slate-800 py-4 text-center">
              <div>
                <div className="font-mono-num text-xl font-bold text-emerald-300">{formatTime(snap.elapsedSec)}</div>
                <div className="text-[11px] text-slate-400">Время</div>
              </div>
              <div>
                <div className="font-mono-num text-xl font-bold text-amber-300">{snap.score}</div>
                <div className="text-[11px] text-slate-400">Очки</div>
              </div>
              <div>
                <div className="font-mono-num text-xl font-bold text-yellow-300">{snap.parryCount}</div>
                <div className="text-[11px] text-slate-400">Парирований</div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                onClick={() =>
                  snap.isTrainingBoss ? engineRef.current?.startBossTraining() : handleStart()
                }
                className="w-full py-3 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display text-base tracking-wide transition-colors cursor-pointer"
              >
                {snap.isTrainingBoss ? 'Повторить босса' : 'Играть снова'}
              </button>
              <button
                onClick={() => engineRef.current?.returnToTitle()}
                className="w-full py-2 text-sm text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                В меню
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
