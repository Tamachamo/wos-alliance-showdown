import React, { useState } from 'react';
import {
  Check,
  KeyRound,
  Link2,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { AllianceSummary } from '../types';

interface AllianceModalProps {
  isOpen: boolean;
  alliances: AllianceSummary[];
  currentAllianceId: string;
  onClose: () => void;
  onSelectAlliance: (id: string) => void;
  onCreateAlliance: (payload: { name: string; passcode: string }) => Promise<void>;
  onUpdateAlliance: (
    id: string,
    payload: { name?: string; passcode?: string; regenerate_token?: boolean }
  ) => Promise<void>;
  onDeleteAlliance: (id: string) => Promise<void>;
  onCopyShareUrl: (alliance: AllianceSummary) => void;
}

export const AllianceModal: React.FC<AllianceModalProps> = ({
  isOpen,
  alliances,
  currentAllianceId,
  onClose,
  onSelectAlliance,
  onCreateAlliance,
  onUpdateAlliance,
  onDeleteAlliance,
  onCopyShareUrl,
}) => {
  const [newName, setNewName] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // インライン編集状態
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPasscode, setEditPasscode] = useState('');

  if (!isOpen) return null;

  const sanitizePass = (v: string) => v.replace(/[^0-9]/g, '').slice(0, 4);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    if (newPasscode && newPasscode.length !== 4) {
      setFormError('パスコードを設定する場合は4桁の数字にしてください（不要なら空欄）');
      return;
    }

    setBusy(true);
    setFormError(null);
    try {
      await onCreateAlliance({ name: trimmed, passcode: newPasscode });
      setNewName('');
      setNewPasscode('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : '作成に失敗しました');
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (al: AllianceSummary) => {
    setEditingId(al.id);
    setEditName(al.name);
    setEditPasscode(al.passcode || '');
    setFormError(null);
  };

  const handleSaveEdit = async (id: string) => {
    if (editPasscode && editPasscode.length !== 4) {
      setFormError('パスコードは4桁の数字（または空欄）にしてください');
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      await onUpdateAlliance(id, {
        name: editName.trim(),
        passcode: editPasscode,
      });
      setEditingId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : '更新に失敗しました');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* ヘッダー */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-400">
              <Package className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                同盟（箱）の管理・専用URL発行
              </h3>
              <p className="text-[11px] text-slate-400">
                箱ごとに完全独立したデータと専用共有URLを持てます
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
              {formError}
            </div>
          )}

          {/* 新規作成フォーム */}
          <form
            onSubmit={handleCreate}
            className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-3"
          >
            <div className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" />
              新しい同盟の箱を作成
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-400 mb-1">
                  同盟名 <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="例: [ABC] サブ同盟"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  専用パスコード（任意4桁）
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={newPasscode}
                  onChange={(e) => setNewPasscode(sanitizePass(e.target.value))}
                  placeholder="空欄＝URLのみで開く"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-mono text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-500">
                作成と同時にその同盟専用の共有URLが自動発行されます
              </span>
              <button
                type="submit"
                disabled={busy || !newName.trim()}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 hover:bg-sky-500 px-3.5 py-2 text-xs font-bold text-white transition disabled:opacity-40 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                箱を作成
              </button>
            </div>
          </form>

          {/* 作成済み一覧 */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-300">
              作成済みの箱一覧（{alliances.length}件）
            </div>

            <div className="space-y-2">
              {alliances.map((al) => {
                const isCurrent = al.id === currentAllianceId;
                const isEditing = editingId === al.id;
                const shareUrl = `${window.location.origin}/?share=${encodeURIComponent(
                  al.share_token
                )}`;

                return (
                  <div
                    key={al.id}
                    className={`rounded-xl border p-3 space-y-2 transition ${
                      isCurrent
                        ? 'border-sky-500/70 bg-sky-500/10'
                        : 'border-slate-800 bg-slate-950/60'
                    }`}
                  >
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            placeholder="同盟名"
                            className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                          />
                          <input
                            type="text"
                            inputMode="numeric"
                            value={editPasscode}
                            onChange={(e) => setEditPasscode(sanitizePass(e.target.value))}
                            placeholder="パスコード4桁(空欄可)"
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:border-sky-500 focus:outline-none"
                          />
                        </div>
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-2.5 py-1 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800"
                          >
                            キャンセル
                          </button>
                          <button
                            type="button"
                            disabled={busy || !editName.trim()}
                            onClick={() => handleSaveEdit(al.id)}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white disabled:opacity-40"
                          >
                            <Check className="w-3.5 h-3.5" />
                            保存
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold text-slate-100">
                                {al.name}
                              </span>
                              {isCurrent && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-semibold">
                                  表示中
                                </span>
                              )}
                              <span className="text-[11px] text-slate-400">
                                ルーム {al.room_count ?? 0}件
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border ${
                                  al.passcode
                                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                                    : 'bg-slate-800 text-slate-400 border-slate-700'
                                }`}
                              >
                                <KeyRound className="w-2.5 h-2.5" />
                                {al.passcode ? `パスコード: ${al.passcode}` : 'URLのみ公開'}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-slate-400 break-all mt-1">
                              {shareUrl}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800/70">
                          {!isCurrent && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectAlliance(al.id);
                                onClose();
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white transition"
                            >
                              この箱を開く
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onCopyShareUrl(al)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition"
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            専用URLコピー
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => startEdit(al)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-xs text-slate-200 transition"
                          >
                            <Pencil className="w-3 h-3" />
                            名前/パス変更
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              if (
                                !window.confirm(
                                  `「${al.name}」の専用URLを再発行しますか？\nこれまで配布した古い共有URLは使えなくなります。`
                                )
                              ) {
                                return;
                              }
                              setBusy(true);
                              try {
                                await onUpdateAlliance(al.id, { regenerate_token: true });
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-slate-700 text-xs text-slate-300 transition"
                            title="古いURLを無効化して新しい専用URLを発行"
                          >
                            <RefreshCw className="w-3 h-3" />
                            URL再発行
                          </button>

                          {alliances.length > 1 && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                if (
                                  !window.confirm(
                                    `「${al.name}」の箱を削除しますか？\nこの箱の中の対戦ルーム履歴もすべて削除されます。`
                                  )
                                ) {
                                  return;
                                }
                                setBusy(true);
                                try {
                                  await onDeleteAlliance(al.id);
                                } finally {
                                  setBusy(false);
                                }
                              }}
                              className="ml-auto inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-rose-800/60 bg-rose-950/40 hover:bg-rose-900/60 text-xs text-rose-300 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              削除
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
