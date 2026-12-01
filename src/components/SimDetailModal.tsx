import React from 'react';
import { Flame, Shield, Swords, Trophy, X } from 'lucide-react';
import { LANE_LABELS, LaneSimResult } from '../types';
import { formatPower } from '../utils/format';

interface SimDetailModalProps {
  result: LaneSimResult | null;
  opponentName: string;
  allyName: string;
  enemyMultiplier: number;
  onClose: () => void;
}

export const SimDetailModal: React.FC<SimDetailModalProps> = ({
  result,
  opponentName,
  allyName,
  enemyMultiplier,
  onClose,
}) => {
  if (!result) return null;

  const badge =
    result.winner === 'ally'
      ? { text: '味方勝利予測', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' }
      : result.winner === 'enemy'
      ? { text: '相手優勢予測', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' }
      : { text: '引き分け / 互角', cls: 'bg-slate-700/60 text-slate-300 border-slate-600' };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold text-slate-100">
              {LANE_LABELS[result.laneId]} 戦闘シミュレーション詳細
            </h3>
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${badge.cls}`}>
              {badge.text}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* サマリー */}
        <div className="grid grid-cols-2 gap-2 px-4 py-3 border-b border-slate-800 bg-slate-950/50 text-xs">
          <div className="rounded-lg border border-rose-900/50 bg-rose-950/20 p-2.5">
            <div className="text-rose-300 font-semibold flex items-center gap-1">
              <Swords className="w-3.5 h-3.5" />
              {opponentName}
              {Math.abs(enemyMultiplier - 1) > 0.001 && (
                <span className="text-[10px] text-amber-300">
                  (×{enemyMultiplier.toFixed(2)})
                </span>
              )}
            </div>
            <div className="mt-1 font-mono text-slate-200">
              残存: <span className="font-bold text-rose-300">{result.enemyRemainingUnits}部隊</span> /{' '}
              {formatPower(result.enemyRemainingPowerM)}
            </div>
          </div>

          <div className="rounded-lg border border-sky-900/50 bg-sky-950/20 p-2.5">
            <div className="text-sky-300 font-semibold flex items-center gap-1">
              <Shield className="w-3.5 h-3.5" />
              {allyName}
            </div>
            <div className="mt-1 font-mono text-slate-200">
              残存: <span className="font-bold text-sky-300">{result.allyRemainingUnits}部隊</span> /{' '}
              {formatPower(result.allyRemainingPowerM)}
            </div>
          </div>
        </div>

        {/* ラウンド別ログ */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {result.logs.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500">
              両陣営の部隊を登録すると1戦ごとの経過が表示されます
            </div>
          ) : (
            result.logs.map((log) => (
              <div
                key={log.round}
                className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-xs"
              >
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
                  <span className="font-mono font-bold text-slate-300">第{log.round}戦</span>
                  <span
                    className={`font-bold ${
                      log.winner === 'ally'
                        ? 'text-emerald-400'
                        : log.winner === 'enemy'
                        ? 'text-rose-400'
                        : 'text-amber-300'
                    }`}
                  >
                    {log.winner === 'ally'
                      ? '味方勝利'
                      : log.winner === 'enemy'
                      ? '相手勝利'
                      : '相打ち'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {/* 相手 */}
                  <div
                    className={`rounded-lg px-2.5 py-1.5 border ${
                      log.winner === 'enemy'
                        ? 'border-rose-500/40 bg-rose-500/10'
                        : 'border-slate-800 bg-slate-900/50 opacity-70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-rose-200 truncate">
                        {log.enemyName}
                      </span>
                      <span className="font-mono text-rose-300 shrink-0">
                        {formatPower(log.enemyPowerBefore)} →{' '}
                        {log.winner === 'enemy' ? formatPower(log.enemyPowerAfter) : '撃破'}
                      </span>
                    </div>
                    {log.enemyRetiredByStreak && (
                      <div className="mt-1 text-[10px] text-amber-300 flex items-center gap-1">
                        <Flame className="w-3 h-3" /> 2連勝により疲労退場
                      </div>
                    )}
                  </div>

                  {/* 味方 */}
                  <div
                    className={`rounded-lg px-2.5 py-1.5 border ${
                      log.winner === 'ally'
                        ? 'border-sky-500/40 bg-sky-500/10'
                        : 'border-slate-800 bg-slate-900/50 opacity-70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sky-200 truncate">
                        {log.allyName}
                      </span>
                      <span className="font-mono text-sky-300 shrink-0">
                        {formatPower(log.allyPowerBefore)} →{' '}
                        {log.winner === 'ally' ? formatPower(log.allyPowerAfter) : '撃破'}
                      </span>
                    </div>
                    {log.allyRetiredByStreak && (
                      <div className="mt-1 text-[10px] text-amber-300 flex items-center gap-1">
                        <Flame className="w-3 h-3" /> 2連勝により疲労退場
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-slate-800 bg-slate-950/60 text-[11px] text-slate-400">
          ※ ルール前提：1部隊につき最大2連勝で退場／勝者の残存総力は戦力比に応じた減衰モデル（√(W²−L²)）で試算
        </div>
      </div>
    </div>
  );
};
