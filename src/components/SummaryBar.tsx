import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  LANE_IDS,
  LANE_SHORT_LABELS,
  LaneId,
  MAX_UNITS_PER_LANE,
  OverallSimResult,
  SortMode,
} from '../types';
import { formatPower } from '../utils/format';

interface SummaryBarProps {
  opponentName: string;
  allyName: string;
  sim: OverallSimResult;
  enemyCounts: Record<LaneId, number>;
  allyCounts: Record<LaneId, number>;
  enemyMultiplier: number;
  sortMode: SortMode;
  activeMobileLane: LaneId;
  canUndoOptimize: boolean;
  onSelectMobileLane: (lane: LaneId) => void;
  onChangeMultiplier: (val: number) => void;
  onChangeSortMode: (mode: SortMode) => void;
  onOptimize: () => void;
  onUndoOptimize: () => void;
}

export const SummaryBar: React.FC<SummaryBarProps> = ({
  opponentName,
  allyName,
  sim,
  enemyCounts,
  allyCounts,
  enemyMultiplier,
  sortMode,
  activeMobileLane,
  canUndoOptimize,
  onSelectMobileLane,
  onChangeMultiplier,
  onChangeSortMode,
  onOptimize,
  onUndoOptimize,
}) => {
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);

  const verdict =
    sim.overallWinner === 'ally'
      ? {
          text: `${sim.allyWins}勝${sim.enemyWins}敗 勝利予測`,
          cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
        }
      : sim.overallWinner === 'enemy'
      ? {
          text: `${sim.allyWins}勝${sim.enemyWins}敗 敗北予測`,
          cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
        }
      : {
          text: `${sim.allyWins}勝${sim.enemyWins}敗${sim.draws > 0 ? `${sim.draws}分` : ''} 互角`,
          cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
        };

  const totalCombined = sim.enemyEffectiveGrandTotalM + sim.allyGrandTotalM;
  const allySharePct =
    totalCombined > 0 ? Math.round((sim.allyGrandTotalM / totalCombined) * 100) : 50;

  return (
    <div className="sticky top-0 z-30 border-b border-slate-800 bg-frost-950/95 backdrop-blur shadow-lg">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-4 py-2.5 space-y-2.5">
        {/* 上段：全体総力サマリー＋総合予測 */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 sm:gap-5 flex-1 min-w-0">
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] text-rose-300/90 truncate">
                {opponentName} 全総力 ({sim.enemyTotalUnits}部隊)
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-base sm:text-xl font-mono font-extrabold text-rose-400">
                  {formatPower(sim.enemyGrandTotalM)}
                </span>
                {Math.abs(enemyMultiplier - 1) > 0.001 && sim.enemyGrandTotalM > 0 && (
                  <span className="text-[10px] font-mono text-amber-300">
                    (補正 {formatPower(sim.enemyEffectiveGrandTotalM)})
                  </span>
                )}
              </div>
            </div>

            <div className="hidden md:flex flex-col flex-1 max-w-xs">
              <div className="h-2 rounded-full bg-rose-500/40 overflow-hidden flex">
                <div
                  className="bg-sky-400 h-full transition-all duration-300 ml-auto"
                  style={{ width: `${allySharePct}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-slate-400 mt-0.5 font-mono">
                <span>相手 {100 - allySharePct}%</span>
                <span>味方 {allySharePct}%</span>
              </div>
            </div>

            <div className="min-w-0 text-right sm:text-left">
              <div className="text-[10px] sm:text-[11px] text-sky-300/90 truncate">
                {allyName} 全総力 ({sim.allyTotalUnits}部隊)
              </div>
              <div className="text-base sm:text-xl font-mono font-extrabold text-sky-400">
                {formatPower(sim.allyGrandTotalM)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-bold ${verdict.cls}`}
            >
              <Trophy className="w-3.5 h-3.5" />
              {verdict.text}
            </span>

            {/* スマホ用設定トグル */}
            <button
              type="button"
              onClick={() => setMobileToolsOpen((v) => !v)}
              className="lg:hidden inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2 py-1 text-[11px] text-slate-200"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
              <span>設定</span>
              {mobileToolsOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* シミュレーター設定＆自動最適配置バー（PC常時表示 / スマホ折りたたみ） */}
        <div
          className={`${
            mobileToolsOpen ? 'flex' : 'hidden lg:flex'
          } flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-800/80 text-xs`}
        >
          <div className="flex flex-wrap items-center gap-3">
            {/* 安全マージンスライダー */}
            <div className="flex items-center gap-2 bg-slate-900/90 border border-slate-800 rounded-lg px-2.5 py-1.5">
              <span className="text-[11px] text-slate-400 whitespace-nowrap">
                相手戦力補正:
              </span>
              <input
                type="range"
                min={0.8}
                max={1.3}
                step={0.05}
                value={enemyMultiplier}
                onChange={(e) => onChangeMultiplier(parseFloat(e.target.value))}
                className="w-24 sm:w-28 accent-amber-400 cursor-pointer"
              />
              <button
                type="button"
                onClick={() => onChangeMultiplier(1.0)}
                className={`font-mono font-bold text-xs min-w-[44px] text-right ${
                  Math.abs(enemyMultiplier - 1) > 0.001
                    ? 'text-amber-300 underline decoration-dotted'
                    : 'text-slate-200'
                }`}
                title="クリックで 1.00x にリセット"
              >
                ×{enemyMultiplier.toFixed(2)}
              </button>
            </div>

            {/* 出撃順切替 */}
            <div className="flex items-center gap-1.5 bg-slate-900/90 border border-slate-800 rounded-lg p-1">
              <span className="text-[11px] text-slate-400 px-1">出撃順:</span>
              <button
                type="button"
                onClick={() => onChangeSortMode('asc')}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold transition ${
                  sortMode === 'asc'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                総力昇順(ゲーム準拠)
              </button>
              <button
                type="button"
                onClick={() => onChangeSortMode('manual')}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold transition ${
                  sortMode === 'manual'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                並び順通り
              </button>
            </div>
          </div>

          {/* 自動最適配置 */}
          <div className="flex items-center gap-2">
            {canUndoOptimize && (
              <button
                type="button"
                onClick={onUndoOptimize}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                配置を戻す
              </button>
            )}
            <button
              type="button"
              disabled={sim.allyTotalUnits === 0}
              onClick={onOptimize}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-500 hover:to-sky-500 px-3 py-1.5 text-xs font-bold text-white shadow-md transition disabled:opacity-40"
            >
              <Sparkles className="w-3.5 h-3.5" />
              味方を自動最適配置
            </button>
          </div>
        </div>

        {/* スマホ(案A)専用：3レーン常時サマリー兼タブ切替 */}
        <div className="grid grid-cols-3 gap-1.5 lg:hidden pt-1">
          {LANE_IDS.map((laneId) => {
            const r = sim.lanes[laneId];
            const active = laneId === activeMobileLane;
            const enemyOver = enemyCounts[laneId] > MAX_UNITS_PER_LANE;
            const allyOver = allyCounts[laneId] > MAX_UNITS_PER_LANE;
            const hasOver = enemyOver || allyOver;

            const statusDot =
              r.winner === 'ally'
                ? 'bg-emerald-400'
                : r.winner === 'enemy'
                ? 'bg-rose-400'
                : 'bg-slate-500';
            const statusLabel =
              r.winner === 'ally' ? '勝' : r.winner === 'enemy' ? '負' : '分';

            return (
              <button
                key={laneId}
                type="button"
                onClick={() => onSelectMobileLane(laneId)}
                className={`rounded-xl border px-2 py-1.5 text-left transition ${
                  hasOver
                    ? active
                      ? 'border-red-500 bg-red-950/35 ring-1 ring-red-500/50'
                      : 'border-red-500/70 bg-red-950/20'
                    : active
                    ? 'border-sky-400 bg-sky-500/15 shadow-sm'
                    : 'border-slate-800 bg-slate-900/80 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-bold ${
                      hasOver
                        ? 'text-red-400'
                        : active
                        ? 'text-sky-200'
                        : 'text-slate-300'
                    }`}
                  >
                    {LANE_SHORT_LABELS[laneId]}レーン
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-200">
                    <span className={`w-1.5 h-1.5 rounded-full ${statusDot}`} />
                    {statusLabel}
                  </span>
                </div>
                <div className="mt-1 space-y-0.5 font-mono text-[10px] leading-tight">
                  <div className="flex justify-between items-center text-rose-300">
                    <span className={enemyOver ? 'text-red-400 font-extrabold' : ''}>
                      敵{enemyOver ? ` ${enemyCounts[laneId]}/${MAX_UNITS_PER_LANE}` : ''}
                    </span>
                    <span>{formatPower(r.enemyTotalPowerM)}</span>
                  </div>
                  <div className="flex justify-between items-center text-sky-300">
                    <span className={allyOver ? 'text-red-400 font-extrabold' : ''}>
                      味{allyOver ? ` ${allyCounts[laneId]}/${MAX_UNITS_PER_LANE}` : ''}
                    </span>
                    <span>{formatPower(r.allyTotalPowerM)}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
