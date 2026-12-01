import React, { useEffect, useRef, useState } from 'react';
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import { Shield, Swords } from 'lucide-react';
import {
  LANE_IDS,
  LaneId,
  MAX_UNITS_PER_LANE,
  PowerUnit,
  Side,
  SideLanes,
  Unit,
} from '../types';
import { createUnit, formatPower } from '../utils/format';
import { LaneColumn } from './LaneColumn';
import { UnitCard } from './UnitCard';

interface SideBoardProps {
  side: Side;
  allianceName: string;
  lanes: SideLanes;
  activeMobileLane: LaneId;
  enemyMultiplier: number;
  defaultUnit: PowerUnit;
  onUnitChange: (unit: PowerUnit) => void;
  onChangeLanes: (nextLanes: SideLanes) => void;
  onOpenBulkImport: (side: Side, laneId: LaneId) => void;
}

function findLaneOfUnit(lanes: SideLanes, id: string): LaneId | null {
  if (id === 'lane-left') return 'left';
  if (id === 'lane-center') return 'center';
  if (id === 'lane-right') return 'right';
  for (const laneId of LANE_IDS) {
    if (lanes[laneId].some((u) => u.id === id)) return laneId;
  }
  return null;
}

export const SideBoard: React.FC<SideBoardProps> = ({
  side,
  allianceName,
  lanes,
  activeMobileLane,
  enemyMultiplier,
  defaultUnit,
  onUnitChange,
  onChangeLanes,
  onOpenBulkImport,
}) => {
  const [localLanes, setLocalLanes] = useState<SideLanes>(lanes);
  const [activeDrag, setActiveDrag] = useState<{ unit: Unit; laneId: LaneId } | null>(null);
  const snapshotRef = useRef<SideLanes>(lanes);

  useEffect(() => {
    if (!activeDrag) {
      setLocalLanes(lanes);
    }
  }, [lanes, activeDrag]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 160, tolerance: 5 } })
  );

  const laneCounts: Record<LaneId, number> = {
    left: localLanes.left.length,
    center: localLanes.center.length,
    right: localLanes.right.length,
  };

  const totalUnits = laneCounts.left + laneCounts.center + laneCounts.right;
  const grandTotalM =
    localLanes.left.reduce((s, u) => s + u.powerM, 0) +
    localLanes.center.reduce((s, u) => s + u.powerM, 0) +
    localLanes.right.reduce((s, u) => s + u.powerM, 0);

  const handleDragStart = (event: DragStartEvent) => {
    const id = String(event.active.id);
    const laneId = findLaneOfUnit(localLanes, id);
    if (!laneId) return;
    const unit = localLanes[laneId].find((u) => u.id === id);
    if (!unit) return;
    snapshotRef.current = {
      left: [...localLanes.left],
      center: [...localLanes.center],
      right: [...localLanes.right],
    };
    setActiveDrag({ unit, laneId });
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);

    const activeLane = findLaneOfUnit(localLanes, activeId);
    const overLane = findLaneOfUnit(localLanes, overId);

    if (!activeLane || !overLane || activeLane === overLane) return;

    // 移動先レーンが上限20なら移動不可
    if (localLanes[overLane].length >= MAX_UNITS_PER_LANE) return;

    setLocalLanes((prev) => {
      const sourceItems = [...prev[activeLane]];
      const destItems = [...prev[overLane]];
      const activeIndex = sourceItems.findIndex((u) => u.id === activeId);
      if (activeIndex === -1) return prev;

      const [moved] = sourceItems.splice(activeIndex, 1);
      const overIndex = destItems.findIndex((u) => u.id === overId);
      const insertAt = overIndex >= 0 ? overIndex : destItems.length;
      destItems.splice(insertAt, 0, moved);

      return {
        ...prev,
        [activeLane]: sourceItems,
        [overLane]: destItems,
      };
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDrag(null);

    if (!over) {
      setLocalLanes(snapshotRef.current);
      return;
    }

    const activeId = String(active.id);
    const overId = String(over.id);
    const activeLane = findLaneOfUnit(localLanes, activeId);
    const overLane = findLaneOfUnit(localLanes, overId);

    if (!activeLane || !overLane) {
      onChangeLanes(localLanes);
      return;
    }

    if (activeLane === overLane) {
      const items = localLanes[activeLane];
      const oldIndex = items.findIndex((u) => u.id === activeId);
      const newIndex = items.findIndex((u) => u.id === overId);
      if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
        const next: SideLanes = {
          ...localLanes,
          [activeLane]: arrayMove(items, oldIndex, newIndex),
        };
        setLocalLanes(next);
        onChangeLanes(next);
        return;
      }
    }

    onChangeLanes(localLanes);
  };

  const handleDragCancel = () => {
    setActiveDrag(null);
    setLocalLanes(snapshotRef.current);
  };

  // CRUD handlers
  const handleAddUnit = (laneId: LaneId, name: string, powerM: number, unit: PowerUnit) => {
    if (lanes[laneId].length >= MAX_UNITS_PER_LANE) return;
    const next: SideLanes = {
      ...lanes,
      [laneId]: [...lanes[laneId], createUnit(name, powerM, unit)],
    };
    onChangeLanes(next);
  };

  const handleUpdateUnit = (
    laneId: LaneId,
    unitId: string,
    name: string,
    powerM: number,
    preferredUnit: PowerUnit
  ) => {
    const next: SideLanes = {
      ...lanes,
      [laneId]: lanes[laneId].map((u) =>
        u.id === unitId ? { ...u, name, powerM, preferredUnit } : u
      ),
    };
    onChangeLanes(next);
  };

  const handleDeleteUnit = (laneId: LaneId, unitId: string) => {
    const next: SideLanes = {
      ...lanes,
      [laneId]: lanes[laneId].filter((u) => u.id !== unitId),
    };
    onChangeLanes(next);
  };

  const handleMoveUnitToLane = (fromLane: LaneId, unitId: string, toLane: LaneId) => {
    if (fromLane === toLane) return;
    if (lanes[toLane].length >= MAX_UNITS_PER_LANE) return;
    const targetUnit = lanes[fromLane].find((u) => u.id === unitId);
    if (!targetUnit) return;

    const next: SideLanes = {
      ...lanes,
      [fromLane]: lanes[fromLane].filter((u) => u.id !== unitId),
      [toLane]: [...lanes[toLane], targetUnit],
    };
    onChangeLanes(next);
  };

  const handleSortLane = (laneId: LaneId, direction: 'asc' | 'desc') => {
    const sorted = [...lanes[laneId]].sort((a, b) =>
      direction === 'asc' ? a.powerM - b.powerM : b.powerM - a.powerM
    );
    onChangeLanes({ ...lanes, [laneId]: sorted });
  };

  const handleClearLane = (laneId: LaneId) => {
    onChangeLanes({ ...lanes, [laneId]: [] });
  };

  const isEnemy = side === 'enemy';

  return (
    <section className="space-y-2">
      {/* 陣営セクションヘッダー */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${
              isEnemy
                ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                : 'bg-sky-500/20 text-sky-400 border border-sky-500/30'
            }`}
          >
            {isEnemy ? <Swords className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
          </div>
          <h2 className="text-sm sm:text-base font-bold text-slate-100 truncate">
            {isEnemy ? '相手側：' : '味方側：'}
            {allianceName}
          </h2>
          <span className="text-xs font-mono text-slate-400 shrink-0">
            ({totalUnits}/60部隊)
          </span>
        </div>

        <div className="flex items-baseline gap-1.5 shrink-0">
          <span className="text-[11px] text-slate-400">全レーン合計</span>
          <span
            className={`text-base sm:text-lg font-mono font-extrabold ${
              isEnemy ? 'text-rose-400' : 'text-sky-400'
            }`}
          >
            {formatPower(grandTotalM)}
          </span>
        </div>
      </div>

      {/* DndContext (陣営ごとに独立させ相手⇔味方の誤ドロップを構造的に防止) */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {LANE_IDS.map((laneId) => {
            // スマホ(案A)はactiveMobileLaneのみ表示、PC(lg以上)は3レーン並列表示
            const visibilityClass =
              laneId === activeMobileLane ? 'block' : 'hidden lg:block';

            return (
              <div key={laneId} className={visibilityClass}>
                <LaneColumn
                  side={side}
                  laneId={laneId}
                  units={localLanes[laneId]}
                  laneCounts={laneCounts}
                  enemyMultiplier={enemyMultiplier}
                  defaultUnit={defaultUnit}
                  onUnitChange={onUnitChange}
                  onAddUnit={handleAddUnit}
                  onUpdateUnit={handleUpdateUnit}
                  onDeleteUnit={handleDeleteUnit}
                  onMoveUnitToLane={handleMoveUnitToLane}
                  onSortLane={handleSortLane}
                  onClearLane={handleClearLane}
                  onOpenBulkImport={onOpenBulkImport}
                />
              </div>
            );
          })}
        </div>

        <DragOverlay>
          {activeDrag ? (
            <UnitCard
              unit={activeDrag.unit}
              index={0}
              side={side}
              laneId={activeDrag.laneId}
              laneCounts={laneCounts}
              maxUnitsPerLane={MAX_UNITS_PER_LANE}
              isDragOverlay
              onUpdate={() => {}}
              onDelete={() => {}}
              onMoveToLane={() => {}}
            />
          ) : null}
        </DragOverlay>
      </DndContext>
    </section>
  );
};
