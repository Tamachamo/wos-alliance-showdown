import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import {
  AlertTriangle,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  ClipboardPaste,
  Trash2,
} from 'lucide-react';
import {
  LANE_LABELS,
  LaneId,
  MAX_UNITS_PER_LANE,
  Side,
  Unit,
} from '../types';
import { formatPower } from '../utils/format';
import { UnitCard } from './UnitCard';
import { AddUnitForm } from './AddUnitForm';

interface LaneColumnProps {
  side: Side;
  laneId: LaneId;
  units: Unit[];
  laneCounts: Record<LaneId, number>;
  enemyMultiplier: number;
  onAddUnit: (laneId: LaneId, name: string, power: number) => void;
  onUpdateUnit: (
    laneId: LaneId,
    unitId: string,
    name: string,
    power: number
  ) => void;
  onDeleteUnit: (laneId: LaneId, unitId: string) => void;
  onMoveUnitToLane: (fromLane: LaneId, unitId: string, toLane: LaneId) => void;
  onSortLane: (laneId: LaneId, direction: 'asc' | 'desc') => void;
  onClearLane: (laneId: LaneId) => void;
  onOpenBulkImport: (side: Side, laneId: LaneId) => void;
}

export const LaneColumn: React.FC<LaneColumnProps> = ({
  side,
  laneId,
  units,
  laneCounts,
  enemyMultiplier,
  onAddUnit,
  onUpdateUnit,
  onDeleteUnit,
  onMoveUnitToLane,
  onSortLane,
  onClearLane,
  onOpenBulkImport,
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: `lane-${laneId}`,
    data: { laneId, side },
  });

  const totalPowerM = units.reduce((acc, u) => acc + u.powerM, 0);
  const effectivePowerM = side === 'enemy' ? totalPowerM * enemyMultiplier : totalPowerM;
  const isOverLimit = units.length > MAX_UNITS_PER_LANE;
  const isFull = units.length >= MAX_UNITS_PER_LANE;

  const isEnemy = side === 'enemy';
  const containerBorder = isOver
    ? isEnemy
      ? 'border-rose-400 bg-rose-950/20'
      : 'border-sky-400 bg-sky-950/20'
    : isOverLimit
    ? 'border-red-500 ring-1 ring-red-500/50 bg-red-950/15'
    : isEnemy
    ? 'border-rose-900/60 bg-slate-900/65'
    : 'border-sky-900/60 bg-slate-900/65';

  const headerBg = isOverLimit
    ? 'bg-gradient-to-r from-red-950/80 to-slate-900/85 border-b border-red-500/50'
    : isEnemy
    ? 'bg-gradient-to-r from-rose-950/70 to-slate-900/80 border-b border-rose-900/40'
    : 'bg-gradient-to-r from-sky-950/70 to-slate-900/80 border-b border-sky-900/40';

  const badgeClass = isEnemy
    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
    : 'bg-sky-500/15 text-sky-300 border-sky-500/30';

  return (
    <div
      className={`rounded-xl border transition flex flex-col overflow-hidden ${containerBorder}`}
    >
      {/* レーンヘッダー */}
      <div className={`px-3 py-2.5 ${headerBg}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-bold text-slate-100">
              {LANE_LABELS[laneId]}
            </span>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-mono px-1.5 py-0.5 rounded border ${
                isOverLimit
                  ? 'bg-red-500/25 text-red-400 border-red-500 font-extrabold shadow-sm shadow-red-500/20'
                  : isFull
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 font-bold'
                  : badgeClass
              }`}
              title={
                isOverLimit
                  ? `上限（${MAX_UNITS_PER_LANE}部隊）を${units.length - MAX_UNITS_PER_LANE}部隊オーバーしています`
                  : undefined
              }
            >
              {isOverLimit && <AlertTriangle className="w-3 h-3 shrink-0" />}
              {units.length}/{MAX_UNITS_PER_LANE}
            </span>
          </div>

          <div className="text-right">
            <div
              className={`text-sm sm:text-base font-mono font-extrabold leading-tight ${
                isEnemy ? 'text-rose-300' : 'text-sky-300'
              }`}
            >
              {formatPower(totalPowerM)}
            </div>
            {isEnemy && Math.abs(enemyMultiplier - 1) > 0.001 && totalPowerM > 0 && (
              <div className="text-[10px] font-mono text-amber-300">
                補正後 {formatPower(effectivePowerM)}
              </div>
            )}
          </div>
        </div>

        {/* ツールバー */}
        <div className="flex items-center justify-between gap-1 mt-2 pt-1.5 border-t border-slate-800/70">
          <button
            type="button"
            onClick={() => onOpenBulkImport(side, laneId)}
            className="inline-flex items-center gap-1 rounded-md bg-slate-800/90 hover:bg-slate-700 border border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-200 transition"
          >
            <ClipboardPaste className="w-3 h-3 text-sky-400" />
            一括貼付
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={units.length < 2}
              onClick={() => onSortLane(laneId, 'asc')}
              className="p-1 rounded bg-slate-800/80 hover:bg-slate-700 text-slate-300 disabled:opacity-30 transition"
              title="総力の低い順（出撃順）に並び替え"
            >
              <ArrowUpNarrowWide className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={units.length < 2}
              onClick={() => onSortLane(laneId, 'desc')}
              className="p-1 rounded bg-slate-800/80 hover:bg-slate-700 text-slate-300 disabled:opacity-30 transition"
              title="総力の高い順に並び替え"
            >
              <ArrowDownWideNarrow className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={units.length === 0}
              onClick={() => {
                if (window.confirm(`${LANE_LABELS[laneId]}（${isEnemy ? '相手' : '味方'}）の全${units.length}部隊を削除しますか？`)) {
                  onClearLane(laneId);
                }
              }}
              className="p-1 rounded bg-slate-800/80 hover:bg-rose-950/70 text-slate-400 hover:text-rose-300 disabled:opacity-30 transition"
              title="このレーンを全消去"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 部隊リスト (ドロップ可能エリア) */}
      <div
        ref={setNodeRef}
        className="flex-1 p-2 space-y-1.5 min-h-[120px] max-h-[380px] lg:max-h-[360px] overflow-y-auto"
      >
        <SortableContext
          items={units.map((u) => u.id)}
          strategy={verticalListSortingStrategy}
        >
          {units.length === 0 ? (
            <div className="h-24 rounded-lg border border-dashed border-slate-800 flex flex-col items-center justify-center text-[11px] text-slate-500 px-3 text-center">
              <span>部隊が登録されていません</span>
              <span className="text-[10px] text-slate-600 mt-0.5">
                下の入力欄・一括貼付・ドラッグで追加
              </span>
            </div>
          ) : (
            units.map((unit, idx) => (
              <UnitCard
                key={unit.id}
                unit={unit}
                index={idx}
                side={side}
                laneId={laneId}
                laneCounts={laneCounts}
                maxUnitsPerLane={MAX_UNITS_PER_LANE}
                onUpdate={(unitId, name, power) =>
                  onUpdateUnit(laneId, unitId, name, power)
                }
                onDelete={(unitId) => onDeleteUnit(laneId, unitId)}
                onMoveToLane={(unitId, target) =>
                  onMoveUnitToLane(laneId, unitId, target)
                }
              />
            ))
          )}
        </SortableContext>
      </div>

      {/* 追加フォーム / ステータス */}
      <div className="px-2 pb-2 bg-slate-950/40">
        {isOverLimit ? (
          <div className="pt-2 border-t border-red-500/40 text-center text-[11px] font-bold text-red-400 py-1 flex items-center justify-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              上限を {units.length - MAX_UNITS_PER_LANE} 部隊オーバー（{units.length}/{MAX_UNITS_PER_LANE}）
            </span>
          </div>
        ) : isFull ? (
          <div className="pt-2 border-t border-slate-800 text-center text-[11px] text-amber-400 py-1">
            このレーンは上限（{MAX_UNITS_PER_LANE}部隊）に達しています
          </div>
        ) : (
          <AddUnitForm
            side={side}
            disabled={isFull}
            onAdd={(name, power) => onAddUnit(laneId, name, power)}
          />
        )}
      </div>
    </div>
  );
};
