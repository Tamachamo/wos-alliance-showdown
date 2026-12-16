import React from 'react';
import {
  Camera,
  CheckCircle2,
  CloudOff,
  FolderKanban,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Package,
  Plus,
  RefreshCw,
  Snowflake,
} from 'lucide-react';
import { AllianceSummary, RoomDetail, RoomSummary } from '../types';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'conflict';

interface HeaderProps {
  isShareMode: boolean;
  lockedAllianceName?: string;
  canLogout: boolean;
  alliances: AllianceSummary[];
  currentAllianceId: string;
  rooms: RoomSummary[];
  currentRoom: RoomDetail | null;
  saveStatus: SaveStatus;
  syncing: boolean;
  onSelectAlliance: (id: string) => void;
  onOpenAllianceModal: () => void;
  onCopyCurrentShareUrl: () => void;
  onSelectRoom: (id: string) => void;
  onOpenRoomModal: (mode: 'create' | 'manage') => void;
  onOpenScreenshotImport: () => void;
  onManualSync: () => void;
  onLogout: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  isShareMode,
  lockedAllianceName,
  canLogout,
  alliances,
  currentAllianceId,
  rooms,
  currentRoom,
  saveStatus,
  syncing,
  onSelectAlliance,
  onOpenAllianceModal,
  onCopyCurrentShareUrl,
  onSelectRoom,
  onOpenRoomModal,
  onOpenScreenshotImport,
  onManualSync,
  onLogout,
}) => {
  return (
    <header className="border-b border-slate-800 bg-slate-950/90 backdrop-blur">
      {/* 1段目：タイトル＋ルーム操作 */}
      <div className="max-w-[1440px] mx-auto px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        {/* 左：タイトル */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-400 shrink-0">
            <Snowflake className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-bold text-slate-100 truncate">
                同盟争覇戦シミュレーター
              </h1>
              {isShareMode && lockedAllianceName && (
                <span className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[11px] font-bold text-sky-300 shrink-0">
                  <Lock className="w-3 h-3" />
                  {lockedAllianceName}
                </span>
              )}
            </div>
            {currentRoom && (
              <p className="text-[11px] text-slate-400 truncate hidden sm:block">
                {currentRoom.opponent_name} vs {currentRoom.ally_name}
              </p>
            )}
          </div>
        </div>

        {/* 右：スクショ読込・ルーム選択＆アクション */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end flex-1 sm:flex-initial">
          <button
            type="button"
            disabled={!currentRoom}
            onClick={onOpenScreenshotImport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-500 hover:to-sky-500 px-2.5 py-1.5 text-xs font-bold text-white shadow-sm transition disabled:opacity-40"
            title="戦況スクリーンショットから部隊を自動読込"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>スクショ読込</span>
          </button>

          <select
            value={currentRoom?.id ?? ''}
            onChange={(e) => onSelectRoom(e.target.value)}
            className="max-w-[140px] sm:max-w-[210px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs sm:text-sm text-slate-100 focus:border-sky-500 focus:outline-none truncate"
            aria-label="対戦ルーム選択"
          >
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onOpenRoomModal('create')}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-600 hover:bg-sky-500 px-2.5 py-1.5 text-xs font-semibold text-white transition"
            title="新しい対戦ルームを作成"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">新規</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenRoomModal('manage')}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition"
            title="ルーム管理・設定・履歴"
          >
            <FolderKanban className="w-3.5 h-3.5" />
            <span className="hidden md:inline">履歴/設定</span>
          </button>

          {/* 保存状態 */}
          <div className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900/90 border border-slate-800 text-[11px]">
            {saveStatus === 'saving' && (
              <>
                <Loader2 className="w-3.5 h-3.5 text-sky-400 animate-spin" />
                <span className="text-sky-300">保存中...</span>
              </>
            )}
            {(saveStatus === 'saved' || saveStatus === 'idle') && (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-slate-400">D1同期済</span>
              </>
            )}
            {(saveStatus === 'error' || saveStatus === 'conflict') && (
              <>
                <CloudOff className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-amber-300">
                  {saveStatus === 'conflict' ? '更新競合' : '保存失敗'}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onManualSync}
            disabled={syncing}
            className="p-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-300 transition disabled:opacity-50"
            title="最新データをD1から取得"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin text-sky-400' : ''}`} />
          </button>

          {canLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="p-1.5 rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-rose-950/60 hover:border-rose-700/70 text-slate-400 hover:text-rose-300 transition"
              title="ロック（パスコード画面へ戻る）"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 2段目：同盟（箱）管理バー（管理者モードのみ表示） */}
      {!isShareMode && alliances.length > 0 && (
        <div className="border-t border-slate-800/80 bg-slate-900/70">
          <div className="max-w-[1440px] mx-auto px-3 sm:px-4 py-1.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 shrink-0">
                <Package className="w-3.5 h-3.5 text-sky-400" />
                同盟の箱:
              </span>
              <select
                value={currentAllianceId}
                onChange={(e) => onSelectAlliance(e.target.value)}
                className="max-w-[180px] sm:max-w-[240px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-bold text-sky-200 focus:border-sky-500 focus:outline-none truncate"
                aria-label="同盟（箱）を切り替え"
              >
                {alliances.map((al) => (
                  <option key={al.id} value={al.id}>
                    {al.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onCopyCurrentShareUrl}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600/90 hover:bg-indigo-500 px-2.5 py-1 text-[11px] font-bold text-white transition"
                title="現在選択中の同盟だけが開く専用URLをコピー"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>専用URLコピー</span>
              </button>
              <button
                type="button"
                onClick={onOpenAllianceModal}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>箱を管理</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
