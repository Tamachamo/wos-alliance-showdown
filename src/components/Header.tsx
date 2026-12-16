import React from 'react';
import {
  CheckCircle2,
  CloudOff,
  FolderKanban,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Snowflake,
} from 'lucide-react';import React from 'react';
import {
  Camera,
  CheckCircle2,
  CloudOff,
  FolderKanban,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Snowflake,
} from 'lucide-react';
import { RoomDetail, RoomSummary } from '../types';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'conflict';

interface HeaderProps {
  rooms: RoomSummary[];
  currentRoom: RoomDetail | null;
  saveStatus: SaveStatus;
  syncing: boolean;
  onSelectRoom: (id: string) => void;
  onOpenRoomModal: (mode: 'create' | 'manage') => void;
  onOpenScreenshotImport: () => void;
  onManualSync: () => void;
  onLogout: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  rooms,
  currentRoom,
  saveStatus,
  syncing,
  onSelectRoom,
  onOpenRoomModal,
  onOpenScreenshotImport,
  onManualSync,
  onLogout,
}) => {
  return (
    <header className="border-b border-slate-800 bg-slate-950/90 backdrop-blur">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        {/* 左：タイトル */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-400 shrink-0">
            <Snowflake className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-slate-100 truncate">
              同盟争覇戦シミュレーター
            </h1>
            {currentRoom && (
              <p className="text-[11px] text-slate-400 truncate hidden sm:block">
                {currentRoom.opponent_name} vs {currentRoom.ally_name}
              </p>
            )}
          </div>
        </div>

        {/* 中央〜右：ルーム選択＆アクション */}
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

          <button
            type="button"
            onClick={onLogout}
            className="p-1.5 rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-rose-950/60 hover:border-rose-700/70 text-slate-400 hover:text-rose-300 transition"
            title="ロック（パスコード画面へ戻る）"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
import { RoomDetail, RoomSummary } from '../types';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'conflict';

interface HeaderProps {
  rooms: RoomSummary[];
  currentRoom: RoomDetail | null;
  saveStatus: SaveStatus;
  syncing: boolean;
  onSelectRoom: (id: string) => void;
  onOpenRoomModal: (mode: 'create' | 'manage') => void;
  onManualSync: () => void;
  onLogout: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  rooms,
  currentRoom,
  saveStatus,
  syncing,
  onSelectRoom,
  onOpenRoomModal,
  onManualSync,
  onLogout,
}) => {
  return (
    <header className="border-b border-slate-800 bg-slate-950/90 backdrop-blur">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        {/* 左：タイトル */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-400 shrink-0">
            <Snowflake className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-slate-100 truncate">
              同盟争覇戦シミュレーター
            </h1>
            {currentRoom && (
              <p className="text-[11px] text-slate-400 truncate hidden sm:block">
                {currentRoom.opponent_name} vs {currentRoom.ally_name}
              </p>
            )}
          </div>
        </div>

        {/* 中央〜右：ルーム選択＆アクション */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end flex-1 sm:flex-initial">
          <select
            value={currentRoom?.id ?? ''}
            onChange={(e) => onSelectRoom(e.target.value)}
            className="max-w-[165px] sm:max-w-[230px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs sm:text-sm text-slate-100 focus:border-sky-500 focus:outline-none truncate"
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

          <button
            type="button"
            onClick={onLogout}
            className="p-1.5 rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-rose-950/60 hover:border-rose-700/70 text-slate-400 hover:text-rose-300 transition"
            title="ロック（パスコード画面へ戻る）"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
