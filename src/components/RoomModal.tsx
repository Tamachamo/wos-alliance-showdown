import React, { useEffect, useState } from 'react';
import { Copy, Edit3, Plus, Trash2, X } from 'lucide-react';
import { RoomDetail, RoomSummary } from '../types';
import { formatRelativeTime } from '../utils/format';

interface RoomModalProps {
  isOpen: boolean;
  initialTab: 'create' | 'manage';
  rooms: RoomSummary[];
  currentRoom: RoomDetail | null;
  onClose: () => void;
  onCreateRoom: (payload: {
    title: string;
    opponent_name: string;
    ally_name: string;
    sourceRoomId?: string;
    copyMode: 'none' | 'ally_only' | 'all';
  }) => Promise<void>;
  onUpdateRoomMeta: (payload: {
    title: string;
    opponent_name: string;
    ally_name: string;
  }) => Promise<void>;
  onSelectRoom: (id: string) => void;
  onDeleteRoom: (id: string) => Promise<void>;
}

export const RoomModal: React.FC<RoomModalProps> = ({
  isOpen,
  initialTab,
  rooms,
  currentRoom,
  onClose,
  onCreateRoom,
  onUpdateRoomMeta,
  onSelectRoom,
  onDeleteRoom,
}) => {
  const [tab, setTab] = useState<'create' | 'manage'>(initialTab);
  const [busy, setBusy] = useState(false);

  // 新規作成フォーム
  const [newTitle, setNewTitle] = useState('');
  const [newOpponent, setNewOpponent] = useState('相手同盟');
  const [newAlly, setNewAlly] = useState('味方同盟');
  const [copyMode, setCopyMode] = useState<'none' | 'ally_only' | 'all'>('ally_only');

  // 現在のルーム設定編集
  const [editTitle, setEditTitle] = useState('');
  const [editOpponent, setEditOpponent] = useState('');
  const [editAlly, setEditAlly] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setTab(initialTab);
    const today = new Date().toLocaleDateString('ja-JP', {
      month: 'numeric',
      day: 'numeric',
    });
    setNewTitle(`${today} 同盟争覇戦`);
    setNewOpponent('相手同盟');
    setNewAlly(currentRoom?.ally_name || '味方同盟');
    setCopyMode(currentRoom ? 'ally_only' : 'none');

    if (currentRoom) {
      setEditTitle(currentRoom.title);
      setEditOpponent(currentRoom.opponent_name);
      setEditAlly(currentRoom.ally_name);
    }
  }, [isOpen, initialTab, currentRoom]);

  if (!isOpen) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onCreateRoom({
        title: newTitle.trim() || '新規同盟争覇戦',
        opponent_name: newOpponent.trim() || '相手同盟',
        ally_name: newAlly.trim() || '味方同盟',
        sourceRoomId: currentRoom?.id,
        copyMode: currentRoom ? copyMode : 'none',
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onUpdateRoomMeta({
        title: editTitle.trim() || '同盟争覇戦',
        opponent_name: editOpponent.trim() || '相手同盟',
        ally_name: editAlly.trim() || '味方同盟',
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab('create')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                tab === 'create'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              新規ルーム作成
            </button>
            <button
              type="button"
              onClick={() => setTab('manage')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                tab === 'manage'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              履歴・ルーム設定 ({rooms.length})
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {tab === 'create' ? (
            <form onSubmit={handleCreate} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  ルーム名（対戦回・日付など）
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="例: 第12回 準決勝 vs ABC"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-rose-300 mb-1">
                    相手同盟名
                  </label>
                  <input
                    type="text"
                    value={newOpponent}
                    onChange={(e) => setNewOpponent(e.target.value)}
                    placeholder="相手同盟"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-sky-300 mb-1">
                    味方同盟名
                  </label>
                  <input
                    type="text"
                    value={newAlly}
                    onChange={(e) => setNewAlly(e.target.value)}
                    placeholder="味方同盟"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              {currentRoom && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    データ引き継ぎ（現在のルーム: {currentRoom.title}）
                  </label>
                  <div className="grid grid-cols-1 gap-1.5">
                    {[
                      {
                        value: 'ally_only' as const,
                        label: '味方部隊のみ引き継ぐ（おすすめ）',
                        desc: '味方編成を残したまま新しい相手と対戦準備',
                      },
                      {
                        value: 'none' as const,
                        label: '空の盤面で新規作成',
                        desc: '相手・味方ともに0部隊からスタート',
                      },
                      {
                        value: 'all' as const,
                        label: '相手・味方すべて複製',
                        desc: '別パターンの配置検証用コピー',
                      },
                    ].map((opt) => (
                      <label
                        key={opt.value}
                        className={`flex items-start gap-2.5 rounded-lg border p-2.5 cursor-pointer transition ${
                          copyMode === opt.value
                            ? 'border-sky-500 bg-sky-500/10'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                        }`}
                      >
                        <input
                          type="radio"
                          name="copyMode"
                          checked={copyMode === opt.value}
                          onChange={() => setCopyMode(opt.value)}
                          className="mt-0.5 accent-sky-500"
                        />
                        <div>
                          <div className="text-xs font-semibold text-slate-100 flex items-center gap-1">
                            <Copy className="w-3 h-3 text-sky-400" />
                            {opt.label}
                          </div>
                          <div className="text-[11px] text-slate-400">{opt.desc}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  {busy ? '作成中...' : 'ルーム作成'}
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* 現在のルーム編集 */}
              {currentRoom && (
                <form
                  onSubmit={handleSaveMeta}
                  className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-3"
                >
                  <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <Edit3 className="w-3.5 h-3.5 text-sky-400" />
                    現在のルーム名を編集
                  </div>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={editOpponent}
                      onChange={(e) => setEditOpponent(e.target.value)}
                      placeholder="相手同盟名"
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-rose-200 focus:border-rose-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={editAlly}
                      onChange={(e) => setEditAlly(e.target.value)}
                      placeholder="味方同盟名"
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-sky-200 focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      名称を保存
                    </button>
                  </div>
                </form>
              )}

              {/* ルーム履歴一覧 */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-300">保存済みルーム一覧</div>
                <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                  {rooms.map((room) => {
                    const active = room.id === currentRoom?.id;
                    return (
                      <div
                        key={room.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                          active
                            ? 'border-sky-500/70 bg-sky-500/10'
                            : 'border-slate-800 bg-slate-950/50 hover:border-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectRoom(room.id);
                            onClose();
                          }}
                          className="flex-1 text-left min-w-0"
                        >
                          <div className="text-xs font-semibold text-slate-100 truncate">
                            {room.title}
                            {active && (
                              <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300">
                                表示中
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {room.opponent_name} vs {room.ally_name} ・ 更新{' '}
                            {formatRelativeTime(room.updated_at)}
                          </div>
                        </button>
                        {rooms.length > 1 && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              if (!window.confirm(`「${room.title}」を削除しますか？`)) return;
                              setBusy(true);
                              try {
                                await onDeleteRoom(room.id);
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-500/15 hover:text-rose-400 transition"
                            title="ルームを削除"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
