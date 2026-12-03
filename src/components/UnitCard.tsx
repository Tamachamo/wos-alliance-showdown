import React, { useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Check, GripVertical, Pencil, Trash2, X } from 'lucide-react';
import {
  LANE_IDS,
  LANE_SHORT_LABELS,
  LaneId,
  Side,
  Unit,
} from '../types';
import { formatPower, sanitizeNumericInput } from '../utils/format';

interface UnitCardProps {
  unit: Unit;
  index: number;
  side: Side;
  laneId: LaneId;
  laneCounts: Record<LaneId, number>;
  maxUnitsPerLane: number;
  isDragOverlay?: boolean;
  onUpdate: (unitId: string, name: string, power: number) => void;
  onDelete: (unitId: string) => void;
  onMoveToLane: (unitId: string, targetLane: LaneId) => void;
}

export const UnitCard: React.FC<UnitCardProps> = ({
  unit,
  index,
  side,
  laneId,
  laneCounts,
  maxUnitsPerLane,
  isDragOverlay = false,
  onUpdate,
  onDelete,
  onMoveToLane,
}) => {
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(unit.name);
  const [editVal, setEditVal] = useState(() => String(Math.round(unit.powerM)));

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: unit.id,
    data: { laneId, side, unit },
    disabled: editing || isDragOverlay,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const startEdit = () => {
    setEditName(unit.name);
    setEditVal(String(Math.round(unit.powerM)));
    setEditing(true);
  };

  const editNum = editVal ? parseInt(editVal, 10) : 0;

  const saveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(editNum) || editNum <= 0) return;
    onUpdate(unit.id, editName.trim(), editNum);
    setEditing(false);
  };

  const borderAccent =
    side === 'enemy'
      ? 'border-rose-500/25 hover:border-rose-500/50'
      : 'border-sky-500/25 hover:border-sky-500/50';

  const powerColor = side === 'enemy' ? 'text-rose-300' : 'text-sky-300';

  if (editing) {
    return (
      <form
        onSubmit={saveEdit}
        className="rounded-lg border border-amber-500/60 bg-slate-900 p-2 space-y-1.5"
      >
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            placeholder="名前(任意)"
            className="w-2/5 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 focus:outline-none"
          />
          <div className="flex-1 flex items-center rounded border border-slate-700 bg-slate-950 overflow-hidden">
            <input
              type="text"
              inputMode="numeric"
              value={editVal}
              onChange={(e) => setEditVal(sanitizeNumericInput(e.target.value))}
              className="w-full min-w-0 bg-transparent px-2 py-1 text-xs font-mono text-slate-100 focus:outline-none"
              autoFocus
            />
            {editNum > 0 && (
              <span className="shrink-0 pr-1.5 text-[10px] font-mono font-bold text-amber-300">
                {formatPower(editNum)}
              </span>
            )}
          </div>
        </div>
        <div className="flex justify-end gap-1">
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="px-2 py-1 rounded bg-slate-800 text-[11px] text-slate-300 inline-flex items-center gap-0.5"
          >
            <X className="w-3 h-3" /> 取消
          </button>
          <button
            type="submit"
            disabled={editNum <= 0}
            className="px-2 py-1 rounded bg-emerald-600 text-[11px] font-semibold text-white inline-flex items-center gap-0.5 disabled:opacity-40"
          >
            <Check className="w-3 h-3" /> 決定
          </button>
        </div>
      </form>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group flex items-center gap-1.5 rounded-lg border bg-slate-900/90 px-2 py-1.5 transition ${borderAccent} ${
        isDragging ? 'opacity-30' : ''
      } ${isDragOverlay ? 'shadow-2xl ring-2 ring-sky-400/70 bg-slate-800' : ''}`}
    >
      {/* ドラッグハンドル */}
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="touch-none cursor-grab active:cursor-grabbing p-0.5 text-slate-500 hover:text-slate-300 shrink-0"
        aria-label="ドラッグして並び替え"
        title="ドラッグして並び替え・レーン移動"
      >
        <GripVertical className="w-4 h-4" />
      </button>

      {/* 連番 */}
      <span className="text-[10px] font-mono text-slate-500 w-4 text-right shrink-0">
        {index + 1}
      </span>

      {/* プレイヤー名 */}
      <div className="flex-1 min-w-0">
        <span
          className={`text-xs truncate block ${
            unit.name ? 'text-slate-200 font-medium' : 'text-slate-500 italic'
          }`}
        >
          {unit.name || `部隊 ${index + 1}`}
        </span>
      </div>

      {/* 総力 */}
      <span
        className={`text-xs font-mono font-bold shrink-0 ${powerColor}`}
        title={`実数: ${Math.round(unit.powerM).toLocaleString()}`}
      >
        {formatPower(unit.powerM)}
      </span>

      {/* クイックレーン移動（上限超過でも移動可能） */}
      {!isDragOverlay && (
        <div className="flex items-center gap-0.5 ml-1 shrink-0">
          {LANE_IDS.filter((id) => id !== laneId).map((target) => {
            const willExceed = laneCounts[target] >= maxUnitsPerLane;
            return (
              <button
                key={target}
                type="button"
                onClick={() => onMoveToLane(unit.id, target)}
                className="px-1.5 py-0.5 rounded bg-slate-800/90 hover:bg-slate-700 border border-slate-700/70 text-[10px] text-slate-300 transition"
                title={
                  willExceed
                    ? `${LANE_SHORT_LABELS[target]}レーンへ移動（上限20を超過します）`
                    : `${LANE_SHORT_LABELS[target]}レーンへ移動`
                }
              >
                {LANE_SHORT_LABELS[target]}
              </button>
            );
          })}
          <button
            type="button"
            onClick={startEdit}
            className="p-1 rounded text-slate-500 hover:bg-slate-800 hover:text-amber-300 transition"
            title="編集"
          >
            <Pencil className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(unit.id)}
            className="p-1 rounded text-slate-500 hover:bg-rose-500/15 hover:text-rose-400 transition"
            title="削除"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
};
