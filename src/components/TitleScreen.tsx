import { Volume2, VolumeX } from 'lucide-react';

interface TitleScreenProps {
  onStart: () => void;
  bestLevel: number;
  bestScore: number;
  bestTimeSec: number | null;
  muted: boolean;
  gamepadConnected: boolean;
  onToggleMute: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function TitleScreen({
  onStart,
  bestLevel,
  bestScore,
  bestTimeSec,
  muted,
  gamepadConnected,
  onToggleMute,
}: TitleScreenProps) {
  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between p-6 md:p-10 bg-gradient-to-b from-[#0E1117]/75 via-[#0E1117]/55 to-[#0E1117]/90">
      {/* Top quiet utility bar */}
      <div className="flex items-center justify-between">
        <div className="text-xs font-mono-num text-slate-400 tracking-wide">
          Рекорд: уровень {bestLevel}
          {bestScore > 0 ? ` · ${bestScore} очк.` : ''}
          {bestTimeSec !== null ? ` · победа ${formatTime(bestTimeSec)}` : ''}
        </div>
        <button
          onClick={onToggleMute}
          className="h-10 w-10 flex items-center justify-center rounded-lg border border-slate-700/70 bg-slate-900/70 text-slate-300 hover:text-white hover:border-slate-500 transition-colors cursor-pointer"
          title={muted ? 'Включить звук' : 'Выключить звук'}
          aria-label={muted ? 'Включить звук' : 'Выключить звук'}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Center focal anchor */}
      <div className="max-w-2xl mx-auto w-full text-center flex flex-col items-center gap-7">
        <div className="space-y-3">
          <p className="text-xs font-medium tracking-[0.22em] text-amber-400 uppercase">
            Платформер на внимание · 10 уровней
          </p>
          <h1 className="font-display text-5xl sm:text-6xl md:text-7xl tracking-tight text-slate-50 leading-none">
            SlopScape
          </h1>
          <p className="text-sm sm:text-base text-slate-300 max-w-xl mx-auto leading-relaxed">
            Собери все подарки и доберись до случайного выхода. В начале тебя ждут 2 врага, каждые 3 уровня добавляется усложнение, а способности открываются на уровнях 3, 6 и 9.
          </p>
        </div>

        <button
          onClick={onStart}
          className="px-10 py-3.5 rounded-lg bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-display text-lg tracking-wide transition-all cursor-pointer shadow-lg shadow-amber-500/20"
        >
          Начать игру
        </button>
      </div>

      {/* Bottom clean controls line */}
      <div className="flex flex-col items-center gap-1.5 text-xs text-slate-400">
        {gamepadConnected ? (
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-emerald-300/90">
            <span><strong className="font-mono-num text-white">Стик / D-pad</strong> движение</span>
            <span aria-hidden="true">·</span>
            <span><strong className="font-mono-num text-white">A</strong> прыжок (×2)</span>
            <span aria-hidden="true">·</span>
            <span><strong className="font-mono-num text-white">X/LB</strong> парир.</span>
            <span aria-hidden="true">·</span>
            <span><strong className="font-mono-num text-white">RB/RT/B</strong> рывок</span>
            <span aria-hidden="true">·</span>
            <span><strong className="font-mono-num text-white">Y</strong> вспышка</span>
            <span aria-hidden="true">·</span>
            <span><strong className="font-mono-num text-white">LT</strong> тормож.</span>
            <span aria-hidden="true">·</span>
            <span><strong className="font-mono-num text-white">↑ / R3</strong> Око/Надзор</span>
            <span aria-hidden="true">·</span>
            <span><strong className="font-mono-num text-white">Прав. стик</strong> тряпка</span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
            <span><strong className="font-mono-num text-slate-200">A / D</strong> движение</span>
            <span aria-hidden="true">·</span>
            <span><strong className="font-mono-num text-slate-200">Пробел / W</strong> прыжок (×2) и отскок от стен</span>
            <span aria-hidden="true">·</span>
            <span><strong className="font-mono-num text-slate-200">S</strong> спуститься</span>
            <span aria-hidden="true">·</span>
            <span><strong className="font-mono-num text-slate-200">F / Shift / C / V</strong> способности</span>
            <span aria-hidden="true">·</span>
            <span><strong className="font-mono-num text-slate-200">Мышь</strong> закрывать Око</span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-500">Поддерживается геймпад</span>
          </div>
        )}
      </div>
    </div>
  );
}
