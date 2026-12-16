import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import {
  BoardData,
  LANE_LABELS,
  LaneId,
  LaneSimResult,
  RoomDetail,
  RoomSummary,
  Side,
  SideLanes,
  SortMode,
  Unit,
} from './types';
import {
  ApiError,
  createRoom,
  deleteRoom,
  fetchRoomDetail,
  fetchRooms,
  updateRoom,
} from './utils/api';
import { optimizeAllyDeployment, simulateBoard } from './utils/simulator';
import { PasscodeGate } from './components/PasscodeGate';
import { Header, SaveStatus } from './components/Header';
import { SummaryBar } from './components/SummaryBar';
import { SideBoard } from './components/SideBoard';
import { LaneVsStrip } from './components/LaneVsStrip';
import { RoomModal } from './components/RoomModal';
import { BulkImportModal } from './components/BulkImportModal';
import { ScreenshotImportModal } from './components/ScreenshotImportModal';
import { SimDetailModal } from './components/SimDetailModal';

const STORAGE_PASSCODE_KEY = 'wos_showdown_passcode';
const STORAGE_ROOM_KEY = 'wos_showdown_last_room';

function createEmptyBoard(): BoardData {
  return {
    enemy: { left: [], center: [], right: [] },
    ally: { left: [], center: [], right: [] },
    enemyMultiplier: 1.0,
    sortMode: 'asc',
  };
}

export default function App() {
  const [passcode, setPasscode] = useState<string | null>(() =>
    localStorage.getItem(STORAGE_PASSCODE_KEY)
  );
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [currentRoom, setCurrentRoom] = useState<RoomDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [conflictRoom, setConflictRoom] = useState<RoomDetail | null>(null);

  // UI状態
  const [activeMobileLane, setActiveMobileLane] = useState<LaneId>('left');
  const [roomModal, setRoomModal] = useState<{ open: boolean; tab: 'create' | 'manage' }>({
    open: false,
    tab: 'create',
  });
  const [bulkModal, setBulkModal] = useState<{
    open: boolean;
    side: Side;
    laneId: LaneId;
  }>({ open: false, side: 'enemy', laneId: 'left' });
  const [screenshotModalOpen, setScreenshotModalOpen] = useState(false);
  const [simDetail, setSimDetail] = useState<LaneSimResult | null>(null);
  const [undoAllyBackup, setUndoAllyBackup] = useState<SideLanes | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const saveTimerRef = useRef<number | null>(null);
  const hasPendingSaveRef = useRef(false);
  const currentRoomRef = useRef<RoomDetail | null>(null);
  currentRoomRef.current = currentRoom;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const handleLogout = useCallback(() => {
    localStorage.removeItem(STORAGE_PASSCODE_KEY);
    setPasscode(null);
    setRooms([]);
    setCurrentRoom(null);
    setConflictRoom(null);
  }, []);

  // ルーム詳細を読み込む
  const loadRoom = useCallback(
    async (code: string, roomId: string) => {
      const detail = await fetchRoomDetail(code, roomId);
      setCurrentRoom(detail);
      setUndoAllyBackup(null);
      setConflictRoom(null);
      setSaveStatus('saved');
      localStorage.setItem(STORAGE_ROOM_KEY, detail.id);
    },
    []
  );

  // 初期ロード
  const initLoad = useCallback(
    async (code: string) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const list = await fetchRooms(code);
        if (list.length === 0) {
          const created = await createRoom(code, {
            title: `第1回 同盟争覇戦`,
            opponent_name: '相手同盟',
            ally_name: '味方同盟',
          });
          setRooms([created]);
          setCurrentRoom(created);
          localStorage.setItem(STORAGE_ROOM_KEY, created.id);
        } else {
          setRooms(list);
          const lastId = localStorage.getItem(STORAGE_ROOM_KEY);
          const targetId = list.some((r) => r.id === lastId) ? lastId! : list[0].id;
          await loadRoom(code, targetId);
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          handleLogout();
        } else {
          setErrorMsg(
            err instanceof Error ? err.message : 'データの読み込みに失敗しました'
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [handleLogout, loadRoom]
  );

  useEffect(() => {
    if (passcode) {
      void initLoad(passcode);
    }
  }, [passcode, initLoad]);

  // 複数人同時編集向けの定期バックグラウンド同期 (12秒ごと)
  useEffect(() => {
    if (!passcode || !currentRoom?.id) return;
    const roomId = currentRoom.id;

    const timer = window.setInterval(async () => {
      if (hasPendingSaveRef.current || conflictRoom) return;
      try {
        const latest = await fetchRoomDetail(passcode, roomId);
        const cur = currentRoomRef.current;
        if (cur && cur.id === latest.id && latest.version > cur.version) {
          setCurrentRoom(latest);
          showToast('他メンバーの更新を反映しました');
        }
      } catch {
        // ポーリング失敗時はサイレントに無視
      }
    }, 12000);

    return () => window.clearInterval(timer);
  }, [passcode, currentRoom?.id, conflictRoom, showToast]);

  // D1へデバウンス自動保存
  const scheduleSave = useCallback(
    (roomSnapshot: RoomDetail, force = false) => {
      if (!passcode) return;
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      hasPendingSaveRef.current = true;
      setSaveStatus('saving');

      saveTimerRef.current = window.setTimeout(async () => {
        try {
          const updated = await updateRoom(passcode, roomSnapshot.id, {
            data: roomSnapshot.data,
            expectedVersion: roomSnapshot.version,
            force,
          });
          hasPendingSaveRef.current = false;
          setConflictRoom(null);
          setSaveStatus('saved');
          setCurrentRoom((prev) =>
            prev && prev.id === updated.id
              ? { ...prev, version: updated.version, updated_at: updated.updated_at }
              : prev
          );
          setRooms((prev) =>
            prev.map((r) =>
              r.id === updated.id
                ? { ...r, version: updated.version, updated_at: updated.updated_at }
                : r
            )
          );
        } catch (err) {
          hasPendingSaveRef.current = false;
          if (err instanceof ApiError && err.conflict && err.latestRoom) {
            setSaveStatus('conflict');
            setConflictRoom(err.latestRoom);
          } else if (err instanceof ApiError && err.status === 401) {
            handleLogout();
          } else {
            setSaveStatus('error');
          }
        }
      }, 550);
    },
    [passcode, handleLogout]
  );

  // 盤面データ更新ヘルパー
  const updateBoard = useCallback(
    (updater: (prev: BoardData) => BoardData) => {
      setCurrentRoom((prev) => {
        if (!prev) return prev;
        const nextRoom: RoomDetail = {
          ...prev,
          data: updater(prev.data),
        };
        scheduleSave(nextRoom);
        return nextRoom;
      });
    },
    [scheduleSave]
  );

  const handleManualSync = async () => {
    if (!passcode || !currentRoom) return;
    setSyncing(true);
    try {
      const [list, latest] = await Promise.all([
        fetchRooms(passcode),
        fetchRoomDetail(passcode, currentRoom.id),
      ]);
      setRooms(list);
      setCurrentRoom(latest);
      setConflictRoom(null);
      setSaveStatus('saved');
      showToast('最新データに同期しました');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '同期に失敗しました');
    } finally {
      setSyncing(false);
    }
  };

  const handleSelectRoom = async (roomId: string) => {
    if (!passcode || roomId === currentRoom?.id) return;
    setSyncing(true);
    try {
      await loadRoom(passcode, roomId);
    } finally {
      setSyncing(false);
    }
  };

  const handleCreateRoom = async (payload: {
    title: string;
    opponent_name: string;
    ally_name: string;
    sourceRoomId?: string;
    copyMode: 'none' | 'ally_only' | 'all';
  }) => {
    if (!passcode) return;
    const created = await createRoom(passcode, payload);
    setRooms((prev) => [created, ...prev]);
    setCurrentRoom(created);
    setUndoAllyBackup(null);
    localStorage.setItem(STORAGE_ROOM_KEY, created.id);
    showToast(`ルーム「${created.title}」を作成しました`);
  };

  const handleUpdateRoomMeta = async (payload: {
    title: string;
    opponent_name: string;
    ally_name: string;
  }) => {
    if (!passcode || !currentRoom) return;
    const updated = await updateRoom(passcode, currentRoom.id, {
      ...payload,
      force: true,
    });
    setCurrentRoom(updated);
    setRooms((prev) =>
      prev.map((r) =>
        r.id === updated.id
          ? {
              ...r,
              title: updated.title,
              opponent_name: updated.opponent_name,
              ally_name: updated.ally_name,
              version: updated.version,
              updated_at: updated.updated_at,
            }
          : r
      )
    );
    showToast('ルーム情報を更新しました');
  };

  const handleDeleteRoom = async (id: string) => {
    if (!passcode) return;
    await deleteRoom(passcode, id);
    const remaining = rooms.filter((r) => r.id !== id);
    setRooms(remaining);
    if (currentRoom?.id === id && remaining.length > 0) {
      await loadRoom(passcode, remaining[0].id);
    }
    showToast('ルームを削除しました');
  };

  // 一括インポート反映
  const handleBulkImport = (units: Unit[], mode: 'append' | 'replace') => {
    const { side, laneId } = bulkModal;
    updateBoard((prev) => ({
      ...prev,
      [side]: {
        ...prev[side],
        [laneId]: mode === 'replace' ? units : [...prev[side][laneId], ...units],
      },
    }));
    showToast(`${units.length}部隊をインポートしました`);
  };

  // スクショ解析結果の一括反映
  const handleScreenshotApply = (payload: {
    laneId: LaneId;
    target: 'both' | 'ally' | 'enemy';
    mode: 'replace' | 'append';
    allyUnits: Unit[];
    enemyUnits: Unit[];
  }) => {
    const { laneId, target, mode, allyUnits, enemyUnits } = payload;
    updateBoard((prev) => {
      const nextEnemyLane =
        target === 'both' || target === 'enemy'
          ? mode === 'replace'
            ? enemyUnits
            : [...prev.enemy[laneId], ...enemyUnits]
          : prev.enemy[laneId];

      const nextAllyLane =
        target === 'both' || target === 'ally'
          ? mode === 'replace'
            ? allyUnits
            : [...prev.ally[laneId], ...allyUnits]
          : prev.ally[laneId];

      return {
        ...prev,
        enemy: { ...prev.enemy, [laneId]: nextEnemyLane },
        ally: { ...prev.ally, [laneId]: nextAllyLane },
      };
    });

    setActiveMobileLane(laneId);
    const parts: string[] = [];
    if (target === 'both' || target === 'ally') parts.push(`味方${allyUnits.length}部隊`);
    if (target === 'both' || target === 'enemy') parts.push(`相手${enemyUnits.length}部隊`);
    showToast(`${LANE_LABELS[laneId]}に ${parts.join('・')} を自動登録しました`);
  };

  // 自動最適配置
  const handleOptimize = () => {
    if (!currentRoom) return;
    const beforeSim = simulateBoard(currentRoom.data);
    const backup: SideLanes = {
      left: [...currentRoom.data.ally.left],
      center: [...currentRoom.data.ally.center],
      right: [...currentRoom.data.ally.right],
    };
    const optimizedAlly = optimizeAllyDeployment(currentRoom.data);
    const afterSim = simulateBoard({ ...currentRoom.data, ally: optimizedAlly });

    setUndoAllyBackup(backup);
    updateBoard((prev) => ({ ...prev, ally: optimizedAlly }));
    showToast(
      `自動最適配置完了: ${beforeSim.allyWins}勝${beforeSim.enemyWins}敗 → ${afterSim.allyWins}勝${afterSim.enemyWins}敗`
    );
  };

  const handleUndoOptimize = () => {
    if (!undoAllyBackup) return;
    const restore = undoAllyBackup;
    setUndoAllyBackup(null);
    updateBoard((prev) => ({ ...prev, ally: restore }));
    showToast('最適化前の配置に戻しました');
  };

  const board = currentRoom?.data ?? createEmptyBoard();
  const sim = useMemo(() => simulateBoard(board), [board]);
  const enemyCounts: Record<LaneId, number> = {
    left: board.enemy.left.length,
    center: board.enemy.center.length,
    right: board.enemy.right.length,
  };
  const allyCounts: Record<LaneId, number> = {
    left: board.ally.left.length,
    center: board.ally.center.length,
    right: board.ally.right.length,
  };

  if (!passcode) {
    return (
      <PasscodeGate
        onAuthenticated={(code) => {
          localStorage.setItem(STORAGE_PASSCODE_KEY, code);
          setPasscode(code);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-frost-950 text-slate-100">
      <Header
        rooms={rooms}
        currentRoom={currentRoom}
        saveStatus={saveStatus}
        syncing={syncing}
        onSelectRoom={handleSelectRoom}
        onOpenRoomModal={(tab) => setRoomModal({ open: true, tab })}
        onOpenScreenshotImport={() => setScreenshotModalOpen(true)}
        onManualSync={handleManualSync}
        onLogout={handleLogout}
      />

      {/* 競合バナー */}
      {conflictRoom && currentRoom && (
        <div className="bg-amber-500/15 border-b border-amber-500/40 px-4 py-2.5">
          <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                他の同盟メンバーが先にこのルームを更新しました。反映方法を選んでください。
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCurrentRoom(conflictRoom);
                  setConflictRoom(null);
                  setSaveStatus('saved');
                }}
                className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold"
              >
                相手の最新データを読み込む
              </button>
              <button
                type="button"
                onClick={() => scheduleSave(currentRoom, true)}
                className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold"
              >
                自分の画面で上書き保存
              </button>
            </div>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="bg-rose-500/15 border-b border-rose-500/40 px-4 py-2 text-xs text-rose-200 text-center">
          {errorMsg}
        </div>
      )}

      {loading || !currentRoom ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-2 text-slate-400">
          <Loader2 className="w-7 h-7 animate-spin text-sky-400" />
          <span className="text-xs">Cloudflare D1 からデータを読み込み中...</span>
        </div>
      ) : (
        <>
          <SummaryBar
            opponentName={currentRoom.opponent_name}
            allyName={currentRoom.ally_name}
            sim={sim}
            enemyCounts={enemyCounts}
            allyCounts={allyCounts}
            enemyMultiplier={board.enemyMultiplier}
            sortMode={board.sortMode}
            activeMobileLane={activeMobileLane}
            canUndoOptimize={Boolean(undoAllyBackup)}
            onSelectMobileLane={setActiveMobileLane}
            onChangeMultiplier={(val) =>
              updateBoard((prev) => ({ ...prev, enemyMultiplier: val }))
            }
            onChangeSortMode={(mode: SortMode) =>
              updateBoard((prev) => ({ ...prev, sortMode: mode }))
            }
            onOptimize={handleOptimize}
            onUndoOptimize={handleUndoOptimize}
          />

          <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-4 py-4 space-y-3">
            {/* 上部：相手側 */}
            <SideBoard
              side="enemy"
              allianceName={currentRoom.opponent_name}
              lanes={board.enemy}
              activeMobileLane={activeMobileLane}
              enemyMultiplier={board.enemyMultiplier}
              onChangeLanes={(next) =>
                updateBoard((prev) => ({ ...prev, enemy: next }))
              }
              onOpenBulkImport={(side, laneId) =>
                setBulkModal({ open: true, side, laneId })
              }
            />

            {/* 中央：レーン別 VS 勝敗予測帯 */}
            <LaneVsStrip
              lanes={sim.lanes}
              activeMobileLane={activeMobileLane}
              onOpenDetail={(result) => setSimDetail(result)}
            />

            {/* 下部：味方側 */}
            <SideBoard
              side="ally"
              allianceName={currentRoom.ally_name}
              lanes={board.ally}
              activeMobileLane={activeMobileLane}
              enemyMultiplier={board.enemyMultiplier}
              onChangeLanes={(next) =>
                updateBoard((prev) => ({ ...prev, ally: next }))
              }
              onOpenBulkImport={(side, laneId) =>
                setBulkModal({ open: true, side, laneId })
              }
            />
          </main>
        </>
      )}

      {/* モーダル群 */}
      <RoomModal
        isOpen={roomModal.open}
        initialTab={roomModal.tab}
        rooms={rooms}
        currentRoom={currentRoom}
        onClose={() => setRoomModal((p) => ({ ...p, open: false }))}
        onCreateRoom={handleCreateRoom}
        onUpdateRoomMeta={handleUpdateRoomMeta}
        onSelectRoom={handleSelectRoom}
        onDeleteRoom={handleDeleteRoom}
      />

      <BulkImportModal
        isOpen={bulkModal.open}
        side={bulkModal.side}
        laneId={bulkModal.laneId}
        existingCount={
          currentRoom
            ? currentRoom.data[bulkModal.side][bulkModal.laneId].length
            : 0
        }
        onClose={() => setBulkModal((p) => ({ ...p, open: false }))}
        onImport={handleBulkImport}
      />

      <ScreenshotImportModal
        isOpen={screenshotModalOpen}
        passcode={passcode}
        initialLane={activeMobileLane}
        opponentName={currentRoom?.opponent_name ?? '相手同盟'}
        allyName={currentRoom?.ally_name ?? '味方同盟'}
        onClose={() => setScreenshotModalOpen(false)}
        onApply={handleScreenshotApply}
      />

      <SimDetailModal
        result={simDetail}
        opponentName={currentRoom?.opponent_name ?? '相手同盟'}
        allyName={currentRoom?.ally_name ?? '味方同盟'}
        enemyMultiplier={board.enemyMultiplier}
        onClose={() => setSimDetail(null)}
      />

      {/* トースト通知 */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 rounded-xl border border-sky-500/40 bg-slate-900/95 px-4 py-2.5 text-xs font-semibold text-sky-200 shadow-2xl backdrop-blur">
          {toast}
        </div>
      )}
    </div>
  );
}
