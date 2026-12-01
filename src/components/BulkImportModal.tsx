import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardPaste, X } from 'lucide-react';
import {
  LANE_LABELS,
  LaneId,
  MAX_UNITS_PER_LANE,
  PowerUnit,
  Side,
  Unit,
} from '../types';
import { createUnit, formatPower, parseBulkUnitsText } from '../utils/format';

interface BulkImportModalProps {
  isOpen: boolean;
  side: Side;
  laneId: LaneId;
  existingCount: number;
  initialDefaultUnit: PowerUnit;
  onClose: () => void;
  onImport: (units: Unit[], mode: 'append' | 'replace') => void;
}

export const BulkImportModal: React.FC<BulkImportModalProps> = ({
  isOpen,
  side,
  laneId,
  existingCount,
  initialDefaultUnit,
  onClose,
  onImport,
}) => {
  const [text, setText] = useState('');
  const [defaultUnit, setDefaultUnit] = useState<PowerUnit>(initialDefaultUnit);
  const [mode, setMode] = useState<'append' | 'replace'>('append');

  useEffect(() => {
    if (isOpen) {
      setDefaultUnit(initialDefaultUnit);
    }
  }, [isOpen, initialDefaultUnit]);

  const parsed = useMemo(
    () => parseBulkUnitsText(text, defaultUnit),
    [text, defaultUnit]
  );

  if (!isOpen) return null;

  const validLines = parsed.filter((p) => p.valid);
  const invalidCount = parsed.length - validLines.length;
  const availableSlots =
    mode === 'replace' ? MAX_UNITS_PER_LANE : Math.max(0, MAX_UNITS_PER_LANE - existingCount);
  const willImportCount = Math.min(validLines.length, availableSlots);
  const overflowCount = Math.max(0, validLines.length - availableSlots);

  const handleConfirm = () => {
    if (willImportCount === 0) return;
    const unitsToCreate = validLines
      .slice(0, availableSlots)
      .map((item) => createUnit(item.name, item.powerM, item.preferredUnit));
    onImport(unitsToCreate, mode);
    setText('');
    onClose();
  };

  const isEnemy = side === 'enemy';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <ClipboardPaste className="w-4 h-4 text-sky-400" />
            <h3 className="text-sm font-bold text-slate-100">
              一括インポート（
              <span className={isEnemy ? 'text-rose-400' : 'text-sky-400'}>
                {isEnemy ? '相手' : '味方'}・{LANE_LABELS[laneId]}
              </span>
              ）
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3.5">
          {/* 設定バー */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">単位省略時の既定:</span>
              <div className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5">
                {(['M', 'B'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setDefaultUnit(u)}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${
                      defaultUnit === u
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">反映方法:</span>
              <div className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5">
                <button
                  type="button"
                  onClick={() => setMode('append')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                    mode === 'append'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  末尾に追加
                </button>
                <button
                  type="button"
                  onClick={() => setMode('replace')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                    mode === 'replace'
                      ? 'bg-amber-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  レーンを上書き
                </button>
              </div>
            </div>
          </div>

          {/* テキストエリア */}
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              1行につき1部隊を入力または貼り付け（名前は省略可・M/B自動判定）
            </label>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={7}
              placeholder={`例:
たろう 120M
じろう 1.5B
85.5M
210`}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs font-mono text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
            />
          </div>

          {/* プレビュー */}
          {parsed.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-emerald-400 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  読み込み可能: {willImportCount}部隊（残枠 {availableSlots}）
                </span>
                {invalidCount > 0 && (
                  <span className="text-rose-400">形式エラー: {invalidCount}行</span>
                )}
              </div>

              {overflowCount > 0 && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    上限20部隊を超えるため、先頭 {willImportCount} 部隊のみ登録されます（超過 {overflowCount} 部隊はスキップ）
                  </span>
                </div>
              )}

              <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/70 divide-y divide-slate-800/70">
                {parsed.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between px-3 py-1.5 text-xs"
                  >
                    {item.valid ? (
                      <>
                        <span className="text-slate-200 truncate">
                          {item.name || <span className="text-slate-500 italic">(名前なし)</span>}
                        </span>
                        <span className="font-mono font-bold text-sky-300 shrink-0 ml-2">
                          {formatPower(item.powerM)}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-rose-400 truncate">{item.raw}</span>
                        <span className="text-[11px] text-rose-400 shrink-0 ml-2">
                          {item.error}
                        </span>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-800 px-4 py-3 bg-slate-950/50">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800"
          >
            キャンセル
          </button>
          <button
            type="button"
            disabled={willImportCount === 0}
            onClick={handleConfirm}
            className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white disabled:opacity-40 transition"
          >
            {willImportCount}部隊を登録する
          </button>
        </div>
      </div>
    </div>
  );
};
