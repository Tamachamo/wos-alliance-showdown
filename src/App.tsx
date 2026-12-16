import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Loader2, ShieldAlert } from 'lucide-react';
import {
  AllianceSummary,
  AuthCredentials,
  BoardData,
  LANE_LABELS,
  LaneId,
  LaneSimResult,
  RoomDetail,
  RoomSummary,
  ShareInfo,
  Side,
  SideLanes,
  SortMode,
  Unit,
} from './types';
import {
  ApiError,
  checkShareToken,
  createAlliance,
  createRoom,
  deleteAlliance,
  deleteRoom,
  fetchAlliances,
  fetchRoomDetail,
  fetchRooms,
  updateAlliance,
  updateRoom,
} from './utils/api';
import { optimizeAllyDeployment, simulateBoard } from './utils/simulator';
import { PasscodeGate } from './components/PasscodeGate';
import { Header, SaveStatus } from './components/Header';
import { SummaryBar } from './components/SummaryBar';
import { SideBoard } from './components/SideBoard';
import { LaneVsStrip } from './components/LaneVsStrip';
import { RoomModal } from './components/RoomModal';
import { AllianceModal } from './components/AllianceModal';
import { BulkImportModal } from './components/BulkImportModal';
import { ScreenshotImportModal } from './components/ScreenshotImportModal';
import { SimDetailModal } from './components/SimDetailModal';

const STORAGE_ADMIN_PASSCODE_KEY = 'wos_showdown_passcode';
const STORAGE_LAST_ALLIANCE_KEY = 'wos_showdown_last_alliance';

function getSharePasscodeKey(token: string): string {
  return `wos_showdown_share_pass_${token}`;
}

function getLastRoomKey(allianceId: string): string {
  return `wos_showdown_last_room_${allianceId}`;
}

function createEmptyBoard(): BoardData {
  return {
    enemy: { left: [], center: [], right: [] },
    ally: { left: [], center: [], right: [] },
    enemyMultiplier: 1.0,
    sortMode: 'asc',
  };
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback
  }
  try {
    const tmp = document.createElement('textarea');
    tmp.value = text;
    tmp.style.position = 'fixed';
    tmp.style.opacity = '0';
    document.body.appendChild(tmp);
    tmp.focus();
    tmp.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(tmp);
    return ok;
  } catch {
    return false;
  }
}

export default function App() {
  // URLの ?share=xxx を初回のみ判定
  const [shareToken] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('share') ?? '').trim();
  });
  const isShareMode = Boolean(shareToken);

  // 共有モード事前チェック状態
  const [shareChecking, setShareChecking] = useState(isShareMode);
  const [shareInfo, setShareInfo] = useState<ShareInfo | null>(null);
  const [shareFatalError, setShareFatalError] = useState<string | null>(null);

  // パスコード状態（管理モード／共有モード個別パスコード）
  const [passcode, setPasscode] = useState<string | null>(() => {
    if (shareToken) {
      return localStorage.getItem(getSharePasscodeKey(shareToken));
    }
    return localStorage.getItem(STORAGE_ADMIN_PASSCODE_KEY);
  });

  // 同盟（箱）＆ルーム状態
  const [alliances, setAlliances] = useState<AllianceSummary[]>([]);
  const [currentAllianceId, setCurrentAllianceId] = useState<string>('default');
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
  const [allianceModalOpen, setAllianceModalOpen] = useState(false);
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

  // 共有モードの事前検証
  useEffect(() => {
    if (!isShareMode) return;
    let cancelled = false;

    (async () => {
      setShareChecking(true);
      try {
        const res = await checkShareToken(shareToken);
        if (cancelled) return;
        if (!res.valid || !res.alliance) {
          setShareFatalError(res.error || '無効な共有URLです');
          return;
        }
        setShareInfo(res.alliance);
        setCurrentAllianceId(res.alliance.id);
        document.title = `${res.alliance.name}｜同盟争覇戦シミュレーター`;
      } catch {
        if (!cancelled) {
          setShareFatalError('サーバーに接続できませんでした');
        }
      } finally {
        if (!cancelled) setShareChecking(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isShareMode, shareToken]);

  const isAuthenticated = isShareMode
    ? Boolean(shareInfo && (!shareInfo.requiresPasscode || passcode))
    : Boolean(passcode);

  const auth: AuthCredentials = useMemo(
    () => ({
      passcode: passcode ?? '',
      shareToken: isShareMode ? shareToken : undefined,
    }),
    [passcode, isShareMode, shareToken]
  );

  const handleLogout = useCallback(() => {
    if (isShareMode) {
      localStorage.removeItem(getSharePasscodeKey(shareToken));
    } else {
      localStorage.removeItem(STORAGE_ADMIN_PASSCODE_KEY);
    }
    setPasscode(null);
    setRooms([]);
    setCurrentRoom(null);
    setConflictRoom(null);
  }, [isShareMode, shareToken]);

  const loadRoom = useCallback(
    async (creds: AuthCredentials, roomId: string, allianceId: string) => {
      const detail = await fetchRoomDetail(creds, roomId);
      setCurrentRoom(detail);
      setUndoAllyBackup(null);
      setConflictRoom(null);
      setSaveStatus('saved');
      localStorage.setItem(getLastRoomKey(allianceId), detail.id);
    },
    []
  );

  // 指定した箱（同盟）のルーム一覧をロード（空なら初期ルームを自動作成）
  const loadAllianceRooms = useCallback(
    async (creds: AuthCredentials, allianceId: string, allianceName: string) => {
      const list = await fetchRooms(creds, allianceId);
      if (list.length === 0) {
        const created = await createRoom(creds, {
          alliance_id: allianceId,
          title: '第1回 同盟争覇戦',
          opponent_name: '相手同盟',
          ally_name: allianceName || '味方同盟',
        });
        setRooms([created]);
        setCurrentRoom(created);
        setUndoAllyBackup(null);
        setConflictRoom(null);
        setSaveStatus('saved');
        localStorage.setItem(getLastRoomKey(allianceId), created.id);
      } else {
        setRooms(list);
        const lastId = localStorage.getItem(getLastRoomKey(allianceId));
        const targetId = list.some((r) => r.id === lastId) ? lastId! : list[0].id;
        await loadRoom(creds, targetId, allianceId);
      }
    },
    [loadRoom]
  );

  // 認証完了後の初期ロード
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;

    (async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        if (isShareMode && shareInfo) {
          await loadAllianceRooms(auth, shareInfo.id, shareInfo.name);
          return;
        }

        const list = await fetchAlliances(auth);
        if (cancelled) return;
        setAlliances(list);

        const params = new URLSearchParams(window.location.search);
        const urlAllianceId = params.get('alliance');
        const savedAllianceId = localStorage.getItem(STORAGE_LAST_ALLIANCE_KEY);

        const target =
          list.find((a) => a.id === urlAllianceId) ||
          list.find((a) => a.id === savedAllianceId) ||
          list[0];

        if (target) {
          setCurrentAllianceId(target.id);
          localStorage.setItem(STORAGE_LAST_ALLIANCE_KEY, target.id);
          await loadAllianceRooms(auth, target.id, target.name);
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.invalidShare) {
          setShareFatalError(err.message);
        } else if (err instanceof ApiError && err.status === 401) {
          handleLogout();
        } else {
          setErrorMsg(
            err instanceof Error ? err.message : 'データの読み込みに失敗しました'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, isShareMode, shareInfo, auth, loadAllianceRooms, handleLogout]);

  // 複数人同時編集向けの定期バックグラウンド同期 (12秒ごと)
  useEffect(() => {
    if (!isAuthenticated || !currentRoom?.id) return;
    const roomId = currentRoom.id;

    const timer = window.setInterval(async () => {
      if (hasPendingSaveRef.current || conflictRoom) return;
      try {
        const latest = await fetchRoomDetail(auth, roomId);
        const cur = currentRoomRef.current;
        if (cur && cur.id === latest.id && latest.version > cur.version) {
          setCurrentRoom(latest);
          showToast('他メンバーの更新を反映しました');
        }
      } catch {
        // ポーリング失敗時は無視
      }
    }, 12000);

    return () => window.clearInterval(timer);
  }, [isAuthenticated, auth, currentRoom?.id, conflictRoom, showToast]);

  // D1へデバウンス自動保存
  const scheduleSave = useCallback(
    (roomSnapshot: RoomDetail, force = false) => {
      if (!isAuthenticated) return;
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      hasPendingSaveRef.current = true;
      setSaveStatus('saving');

      saveTimerRef.current = window.setTimeout(async () => {
        try {
          const updated = await updateRoom(auth, roomSnapshot.id, {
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
          } else if (err instanceof ApiError && err.invalidShare) {
            setShareFatalError(err.message);
          } else if (err instanceof ApiError && err.status === 401) {
            handleLogout();
          } else {
            setSaveStatus('error');
          }
        }
      }, 550);
    },
    [isAuthenticated, auth, handleLogout]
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

  // 同盟（箱）の切り替え（管理者モードのみ）
  const handleSelectAlliance = async (allianceId: string) => {
    if (isShareMode || allianceId === currentAllianceId) return;
    const target = alliances.find((a) => a.id === allianceId);
    if (!target) return;

    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      hasPendingSaveRef.current = false;
    }

    setSyncing(true);
    setCurrentAllianceId(target.id);
    localStorage.setItem(STORAGE_LAST_ALLIANCE_KEY, target.id);
    try {
      await loadAllianceRooms(auth, target.id, target.name);
      showToast(`「${target.name}」の箱に切り替えました`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '箱の切り替えに失敗しました');
    } finally {
      setSyncing(false);
    }
  };

  const handleCopyShareUrl = async (alliance: AllianceSummary) => {
    const url = `${window.location.origin}/?share=${encodeURIComponent(alliance.share_token)}`;
    const ok = await copyText(url);
    if (ok) {
      showToast(`「${alliance.name}」の専用URLをコピーしました`);
    } else {
      window.prompt('専用URLをコピーしてください', url);
    }
  };

  const handleCopyCurrentShareUrl = () => {
    const current = alliances.find((a) => a.id === currentAllianceId);
    if (current) void handleCopyShareUrl(current);
  };

  const handleCreateAlliance = async (payload: { name: string; passcode: string }) => {
    const created = await createAlliance(auth, payload);
    const updatedList = await fetchAlliances(auth);
    setAlliances(updatedList);
    setCurrentAllianceId(created.id);
    localStorage.setItem(STORAGE_LAST_ALLIANCE_KEY, created.id);
    await loadAllianceRooms(auth, created.id, created.name);
    showToast(`「${created.name}」の箱を作成しました`);
  };

  const handleUpdateAlliance = async (
    id: string,
    payload: { name?: string; passcode?: string; regenerate_token?: boolean }
  ) => {
    const updated = await updateAlliance(auth, id, payload);
    setAlliances((prev) => prev.map((a) => (a.id === id ? updated : a)));
    if (payload.regenerate_token) {
      await handleCopyShareUrl(updated);
    } else {
      showToast(`「${updated.name}」の設定を更新しました`);
    }
  };

  const handleDeleteAlliance = async (id: string) => {
    await deleteAlliance(auth, id);
    const remaining = alliances.filter((a) => a.id !== id);
    setAlliances(remaining);
    if (currentAllianceId === id && remaining.length > 0) {
      const next = remaining[0];
      setCurrentAllianceId(next.id);
      localStorage.setItem(STORAGE_LAST_ALLIANCE_KEY, next.id);
      await loadAllianceRooms(auth, next.id, next.name);
    }
    showToast('箱を削除しました');
  };

  const handleManualSync = async () => {
    if (!isAuthenticated || !currentRoom) return;
    setSyncing(true);
    try {
      const [list, latest] = await Promise.all([
        fetchRooms(auth, currentAllianceId),
        fetchRoomDetail(auth, currentRoom.id),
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
    if (!isAuthenticated || roomId === currentRoom?.id) return;
    setSyncing(true);
    try {
      await loadRoom(auth, roomId, currentAllianceId);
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
    if (!isAuthenticated) return;
    const created = await createRoom(auth, {
      ...payload,
      alliance_id: currentAllianceId,
    });
    setRooms((prev) => [created, ...prev]);
    setCurrentRoom(created);
    setUndoAllyBackup(null);
    localStorage.setItem(getLastRoomKey(currentAllianceId), created.id);
    if (!isShareMode) {
      setAlliances((prev) =>
        prev.map((a) =>
          a.id === currentAllianceId
            ? { ...a, room_count: (a.room_count ?? 0) + 1 }
            : a
        )
      );
    }
    showToast(`ルーム「${created.title}」を作成しました`);
  };

  const handleUpdateRoomMeta = async (payload: {
    title: string;
    opponent_name: string;
    ally_name: string;
  }) => {
    if (!isAuthenticated || !currentRoom) return;
    const updated = await updateRoom(auth, currentRoom.id, {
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
    if (!isAuthenticated) return;
    await deleteRoom(auth, id);
    const remaining = rooms.filter((r) => r.id !== id);
    setRooms(remaining);
    if (!isShareMode) {
      setAlliances((prev) =>
        prev.map((a) =>
          a.id === currentAllianceId
            ? { ...a, room_count: Math.max(0, (a.room_count ?? 1) - 1) }
            : a
        )
      );
    }
    if (currentRoom?.id === id && remaining.length > 0) {
      await loadRoom(auth, remaining[0].id, currentAllianceId);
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

  // 共有URLチェック中
  if (shareChecking) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-2 bg-frost-950 text-slate-400">
        <Loader2 className="w-7 h-7 animate-spin text-sky-400" />
        <span className="text-xs">専用URLを確認中...</span>
      </div>
    );
  }

  // 無効な共有URLエラー画面
  if (shareFatalError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-frost-950">
        <div className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-slate-900 p-6 text-center space-y-3 shadow-2xl">
          <div className="w-12 h-12 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-base font-bold text-slate-100">アクセスできません</h1>
          <p className="text-xs text-slate-300 leading-relaxed">{shareFatalError}</p>
        </div>
      </div>
    );
  }

  // パスコード認証が必要な場合（管理モード、または個別パスコード付きの共有箱）
  if (!isAuthenticated) {
    return (
      <PasscodeGate
        shareToken={isShareMode ? shareToken : undefined}
        allianceName={isShareMode ? shareInfo?.name : undefined}
        onAuthenticated={(code) => {
          if (isShareMode) {
            localStorage.setItem(getSharePasscodeKey(shareToken), code);
          } else {
            localStorage.setItem(STORAGE_ADMIN_PASSCODE_KEY, code);
          }
          setPasscode(code);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-frost-950 text-slate-100">
      <Header
        isShareMode={isShareMode}
        lockedAllianceName={shareInfo?.name}
        canLogout={!isShareMode || Boolean(shareInfo?.requiresPasscode)}
        alliances={alliances}
        currentAllianceId={currentAllianceId}
        rooms={rooms}
        currentRoom={currentRoom}
        saveStatus={saveStatus}
        syncing={syncing}
        onSelectAlliance={handleSelectAlliance}
        onOpenAllianceModal={() => setAllianceModalOpen(true)}
        onCopyCurrentShareUrl={handleCopyCurrentShareUrl}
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

      {!isShareMode && (
        <AllianceModal
          isOpen={allianceModalOpen}
          alliances={alliances}
          currentAllianceId={currentAllianceId}
          onClose={() => setAllianceModalOpen(false)}
          onSelectAlliance={handleSelectAlliance}
          onCreateAlliance={handleCreateAlliance}
          onUpdateAlliance={handleUpdateAlliance}
          onDeleteAlliance={handleDeleteAlliance}
          onCopyShareUrl={handleCopyShareUrl}
        />
      )}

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
        auth={auth}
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
