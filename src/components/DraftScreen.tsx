import { useEffect, useState } from 'react';
import { ABILITIES, ENEMIES, MODIFIERS } from '../game/catalog';
import { AbilityId, EnemyId, ModifierId } from '../game/types';
import { AbilityGlyph, EnemyGlyph } from './EnemyIcon';

interface DraftScreenProps {
  clearedLevel: number;
  nextLevel: number;
  draftEnemies: EnemyId[];
  draftEnemyPicks: number;
  draftAbilities: AbilityId[];
  draftModifiers: ModifierId[];
  abilityDraftsUsed: number;
  currentEnemyTiers: Map<EnemyId, number>;
  currentAbilityLevels: Map<AbilityId, number>;
  onConfirm: (
    selectedEnemies: EnemyId[],
    selectedAbility: AbilityId | null,
    selectedModifier: ModifierId | null,
  ) => void;
}

export function DraftScreen({
  clearedLevel,
  nextLevel,
  draftEnemies,
  draftEnemyPicks,
  draftAbilities,
  draftModifiers,
  abilityDraftsUsed,
  currentEnemyTiers,
  currentAbilityLevels,
  onConfirm,
}: DraftScreenProps) {
  const requiredEnemyPicks = Math.min(draftEnemyPicks, draftEnemies.length);
  const isModifierRound = draftModifiers.length > 0 && requiredEnemyPicks === 0;

  const [selectedEnemies, setSelectedEnemies] = useState<EnemyId[]>(
    !isModifierRound && requiredEnemyPicks === 1 && draftEnemies[0] ? [draftEnemies[0]] : [],
  );
  const [selectedModifier, setSelectedModifier] = useState<ModifierId | null>(
    draftModifiers[0] ?? null,
  );
  const [selectedAbility, setSelectedAbility] = useState<AbilityId | null>(
    draftAbilities[0] ?? null,
  );
  const [activeRow, setActiveRow] = useState<0 | 1>(0);

  const toggleEnemy = (id: EnemyId) => {
    if (requiredEnemyPicks === 1) {
      setSelectedEnemies([id]);
      return;
    }
    setSelectedEnemies((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= requiredEnemyPicks) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const canConfirm =
    (requiredEnemyPicks === 0 || selectedEnemies.length === requiredEnemyPicks) &&
    (draftModifiers.length === 0 || selectedModifier !== null) &&
    (draftAbilities.length === 0 || selectedAbility !== null);

  useEffect(() => {
    const onGpNav = (ev: Event) => {
      const action = (ev as CustomEvent<{ action: 'left' | 'right' | 'up' | 'down' | 'confirm' }>).detail?.action;
      if (!action) return;

      if (action === 'up') {
        setActiveRow(0);
        return;
      }
      if (action === 'down') {
        if (draftAbilities.length > 0) setActiveRow(1);
        return;
      }
      if (action === 'confirm') {
        if (canConfirm) {
          onConfirm(selectedEnemies, selectedAbility, selectedModifier);
        }
        return;
      }

      const delta = action === 'right' ? 1 : -1;
      if (activeRow === 1 && draftAbilities.length > 0) {
        const curIdx = selectedAbility ? draftAbilities.indexOf(selectedAbility) : 0;
        const nextIdx = (curIdx + delta + draftAbilities.length) % draftAbilities.length;
        setSelectedAbility(draftAbilities[nextIdx]);
      } else if (isModifierRound && draftModifiers.length > 0) {
        const curIdx = selectedModifier ? draftModifiers.indexOf(selectedModifier) : 0;
        const nextIdx = (curIdx + delta + draftModifiers.length) % draftModifiers.length;
        setSelectedModifier(draftModifiers[nextIdx]);
      } else if (!isModifierRound && draftEnemies.length > 0) {
        const curId = selectedEnemies[0];
        const curIdx = curId ? draftEnemies.indexOf(curId) : 0;
        const nextIdx = (curIdx + delta + draftEnemies.length) % draftEnemies.length;
        setSelectedEnemies([draftEnemies[nextIdx]]);
      }
    };

    window.addEventListener('slopscape-gp-nav', onGpNav);
    return () => window.removeEventListener('slopscape-gp-nav', onGpNav);
  }, [
    activeRow,
    canConfirm,
    draftAbilities,
    draftEnemies,
    draftModifiers,
    isModifierRound,
    onConfirm,
    selectedAbility,
    selectedEnemies,
    selectedModifier,
  ]);

  const headerTitle = isModifierRound
    ? draftAbilities.length > 0
      ? 'Выбери усложнение и навык'
      : 'Выбери усложнение'
    : draftAbilities.length > 0
    ? 'Добавь врага и выбери навык'
    : 'Выбери нового врага';

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center p-4 md:p-8 bg-[#0C0E13]/88 backdrop-blur-md overflow-y-auto">
      <div className="w-full max-w-4xl my-auto flex flex-col gap-6">
        {/* Header */}
        <div className="text-center space-y-1.5">
          <p className="text-xs font-mono-num text-emerald-400">
            Уровень {clearedLevel} пройден
            {isModifierRound ? ' · Усложнение' : ''} · Далее:{' '}
            {nextLevel >= 10 ? 'Финальный босс (Уровень 10)' : `Уровень ${nextLevel}`}
            {draftAbilities.length > 0
              ? ` · Навык ${abilityDraftsUsed}/3`
              : nextLevel < 3
              ? ' · Навык на ур. 3'
              : nextLevel < 6
              ? ' · Навык на ур. 6'
              : nextLevel < 9
              ? ' · Навык на ур. 9'
              : ''}
          </p>
          <h2 className="font-display text-3xl sm:text-4xl text-white">
            {headerTitle}
          </h2>
        </div>

        {/* Step 1: Escalation Modifier Round OR Enemy Pick */}
        {isModifierRound ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-slate-100">
                {draftAbilities.length > 0 ? '1. ' : ''}Выбери 1 усложнение до конца забега
              </span>
              <span className={`font-mono-num text-xs ${selectedModifier ? 'text-amber-300' : 'text-slate-400'}`}>
                {selectedModifier ? MODIFIERS[selectedModifier].name : 'Не выбрано'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {draftModifiers.map((id) => {
                const def = MODIFIERS[id];
                const picked = selectedModifier === id;
                return (
                  <button
                    key={id}
                    onClick={() => {
                      setActiveRow(0);
                      setSelectedModifier(id);
                    }}
                    className={`flex flex-col text-left gap-2.5 p-5 rounded-xl border transition-all cursor-pointer ${
                      picked
                        ? 'bg-slate-800/95 shadow-lg'
                        : 'bg-slate-900/75 border-slate-700/70 hover:border-slate-500 hover:bg-slate-800/65'
                    }`}
                    style={picked ? { borderColor: def.color } : undefined}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className="text-[11px] font-mono-num font-bold uppercase tracking-wider"
                        style={{ color: def.color }}
                      >
                        Усложнение
                      </span>
                      <span className="text-[11px] font-mono-num text-slate-400">
                        {picked ? 'Выбрано' : 'Стекируется'}
                      </span>
                    </div>

                    <div>
                      <div className="font-display text-xl text-white leading-tight">{def.name}</div>
                      <p className="text-xs text-slate-300 mt-1.5 leading-snug">{def.description}</p>
                    </div>

                    <div className="mt-auto pt-2.5 border-t border-slate-800 text-xs font-mono-num" style={{ color: def.color }}>
                      {def.effectHint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-slate-100">
                {draftAbilities.length > 0 ? '1. ' : ''}Выбери 1 нового врага
              </span>
              <span className={`font-mono-num text-xs ${selectedEnemies.length === requiredEnemyPicks ? 'text-emerald-400' : 'text-amber-300'}`}>
                {selectedEnemies.length === 1
                  ? ENEMIES[selectedEnemies[0]].name
                  : 'Не выбран'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {draftEnemies.map((id) => {
                const def = ENEMIES[id];
                const picked = selectedEnemies.includes(id);
                const existingTier = currentEnemyTiers.get(id) ?? 0;
                return (
                  <button
                    key={id}
                    onClick={() => {
                      setActiveRow(0);
                      toggleEnemy(id);
                    }}
                    className={`flex flex-col text-left gap-2.5 p-4 rounded-xl border transition-all cursor-pointer ${
                      picked
                        ? 'bg-slate-800/95 border-rose-400 shadow-lg shadow-rose-500/15'
                        : 'bg-slate-900/75 border-slate-700/70 hover:border-slate-500 hover:bg-slate-800/65'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <div
                        className="w-10 h-10 rounded-lg flex items-center justify-center"
                        style={{ backgroundColor: def.accentBg }}
                      >
                        <EnemyGlyph id={id} className="w-5 h-5" color={def.color} />
                      </div>
                      <span className="text-[11px] font-mono-num text-slate-400">
                        {picked ? 'Выбран' : existingTier > 0 ? `Усиление ${existingTier + 1}` : def.channel}
                      </span>
                    </div>

                    <div>
                      <div className="font-display text-lg text-white leading-tight">{def.name}</div>
                      <p className="text-xs text-slate-400 mt-1 leading-snug">{def.description}</p>
                    </div>

                    <div className="mt-auto pt-2 border-t border-slate-800 text-[11px] text-slate-300">
                      Защита: <span className="text-white font-medium">{def.shortRule}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 2: Pick 1 Ability / Upgrade */}
        {draftAbilities.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-slate-100">
                2. Выбери способность или улучшение
              </span>
              <span className="font-mono-num text-xs text-slate-400">
                {selectedAbility ? ABILITIES[selectedAbility].name : 'Не выбрано'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {draftAbilities.map((id) => {
                const def = ABILITIES[id];
                const curLv = currentAbilityLevels.get(id) ?? 0;
                const picked = selectedAbility === id;
                return (
                  <button
                    key={id}
                    onClick={() => {
                      setActiveRow(1);
                      setSelectedAbility(id);
                    }}
                    className={`flex flex-col text-left gap-2 p-4 rounded-xl border transition-all cursor-pointer ${
                      picked
                        ? 'bg-slate-800/95 border-amber-400 shadow-lg shadow-amber-500/15'
                        : 'bg-slate-900/75 border-slate-700/70 hover:border-slate-500 hover:bg-slate-800/65'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <AbilityGlyph id={id} className="w-5 h-5" color={def.color} />
                      <span className="text-[11px] font-mono-num text-slate-400">
                        {curLv > 0 ? `Уровень ${curLv} → ${curLv + 1}` : def.keyHint}
                      </span>
                    </div>
                    <div className="font-semibold text-base text-white">{def.name}</div>
                    <p className="text-xs text-slate-300 leading-snug">
                      {curLv > 0 ? def.upgradeDesc : def.shortDesc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Confirm CTA */}
        <div className="flex justify-center pt-1">
          <button
            disabled={!canConfirm}
            onClick={() => onConfirm(selectedEnemies, selectedAbility, selectedModifier)}
            className={`px-9 py-3 rounded-lg font-display text-base tracking-wide transition-all ${
              canConfirm
                ? nextLevel >= 10
                  ? 'bg-rose-500 hover:bg-rose-400 text-white cursor-pointer shadow-lg shadow-rose-500/25'
                  : 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer shadow-lg shadow-amber-500/20'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            {nextLevel >= 10 ? 'На бой с боссом' : `На уровень ${nextLevel}`}
          </button>
        </div>
      </div>
    </div>
  );
}
