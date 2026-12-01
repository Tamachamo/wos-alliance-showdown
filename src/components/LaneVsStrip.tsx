import React from 'react';
import { FileText } from 'lucide-react';
import { LANE_IDS, LANE_LABELS, LaneId, LaneSimResult } from '../types';
import { formatPower } from '../utils/format';

interface LaneVsStripProps {
  lanes: Record<LaneId, LaneSimResult>;
  activeMobileLane: LaneId;
  onOpenDetail: (result: LaneSimResult) => void;
}

export const LaneVsStrip: React.FC<LaneVsStripProps> = ({
  lanes,
  activeMobileLane,
  onOpenDetail,
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 my-1">
      {LANE_IDS.map((laneId) => {
        const r = lanes[laneId];
        const visibilityClass =
          laneId === activeMobileLane ? 'block' : 'hidden lg:block';

        const style =
          r.winner === 'ally'
            ? {
                border: 'border-emerald-500/40 bg-emerald-950/25',
                badge: 'bg-emerald-500/20 text-emerald-300',
                label: '味方勝利',
                remain: `味方残 ${r.allyRemainingUnits}部隊 (${formatPower(r.allyRemainingPowerM)})`,
              }
            : r.winner === 'enemy'
            ? {
                border: 'border-rose-500/40 bg-rose-950/25',
                badge: 'bg-rose-500/20 text-rose-300',
                label: '相手優勢',
                remain: `相手残 ${r.enemyRemainingUnits}部隊 (${formatPower(r.enemyRemainingPowerM)})`,
              }
            : {
                border: 'border-slate-700/70 bg-slate-900/70',
                badge: 'bg-slate-700/70 text-slate-300',
                label: '引き分け',
                remain: '部隊未登録または互角',
              };

        return (
          <div
            key={laneId}
            className={`${visibilityClass} rounded-xl border px-3 py-2 flex items-center justify-between gap-2 ${style.border}`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-slate-300">
                  VS ({LANE_LABELS[laneId]})
                </span>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${style.badge}`}>
                  {style.label}
                </span>
              </div>
              <div className="text-[11px] font-mono text-slate-300 mt-0.5 truncate">
                {style.remain}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenDetail(r)}
              className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/90 hover:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition"
            >
              <FileText className="w-3.5 h-3.5 text-amber-400" />
              戦闘ログ
            </button>
          </div>
        );
      })}
    </div>
  );
};
